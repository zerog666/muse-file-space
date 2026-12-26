#!/usr/bin/env python3
"""Muse 文件系统 · 独立参考实现（Python 3 标准库，零依赖；图片缩略图可选 Pillow）。

一套私人文件系统：搜索、我的文件/最近使用/已加星标/回收站/存储空间、
排序、列表/网格、文件夹文件数、右下角纯「+」悬浮按钮（右边缘与顶部「设置」对齐、向中心收，菜单向上展开，上传文件/上传整个文件夹/
新建文件夹/新建文本文件，谷歌云盘式合并一个按钮）、拖拽/点击/粘贴上传、分片断点续传、去重自动跳过、预览、下载、
多文件/文件夹 ZIP 打包下载（下载进度弹窗可暂停/继续/取消）、重命名、移动/复制、星标、批量操作、完整性检查、
外链分享（随机 token 链接，可设有效期、提取密码与下载次数限制，带二维码，可撤销，打开免登录），
图片缩略图（网格大图/列表小图，服务端生成缓存小图、前端懒加载，失败回退图标）、
视频/音频在线播放（Range 拖进度）、预览加载进度/取消/重试、压缩包在线预览与解压、右键菜单与快捷键、
文本在线编辑（分页读全文、超限拒绝防截断）、
拼音首字母搜索与大小/时间筛选、文件备注/标签、删除/移动撤销、PWA，
多用户子账号（独立根文件夹隔离，管理员看全部）与操作日志，
自托管版无协作者权限，只认部署者口令（协作者权限仅 Space 版有），
以及给助手分页读文本的 /api/files/<id>/text 接口（UTF-8/GB18030）。

用法：
    FILE_SPACE_TOKEN=你的口令 python3 server.py [--host 127.0.0.1] [--port 8765] [--data ./data]

- 部署者口令只从环境变量 FILE_SPACE_TOKEN 读；没设则随机生成并在启动时打印一次。
  它只是初始管理员密码：管理员改密后，该口令的登录与 Bearer API 凭据同时失效，
  API 调用改用 POST /api/login 换取的会话令牌（7 天过期，只走 Authorization 头）。
- 自托管版无协作者权限：只认部署者口令，旧版协作者设置与字段忽略不报错。
- 默认只绑 127.0.0.1。要对外提供服务，请放在带 HTTPS 的反向代理后面，
  不要把明文 HTTP 直接暴露到公网。
- 数据全部在 --data 目录：meta.json 存元数据，blobs/ 存文件本体，
  uploads/ 存未完成的分片。备份就是拷贝整个目录。
"""
import argparse
import hashlib
import io
import json
import mimetypes
import os
import re
import secrets
import shutil
import sys
import tempfile
import traceback
import threading
import time
import uuid
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlparse

MAX_TEXT_PAGE = 20000          # getFileText 单次最多返回字符数
CHUNK_HINT = 8 * 1024 * 1024   # 建议分片大小（8 MiB）
# 安全上限（可用环境变量调整）：防内存/磁盘被无限制请求打爆
MAX_JSON_BYTES = int(os.environ.get("FILE_SPACE_MAX_JSON_BYTES", 16 * 1024 * 1024))
MAX_DIRECT_BYTES = int(os.environ.get("FILE_SPACE_MAX_DIRECT_BYTES", 64 * 1024 * 1024))
MAX_CHUNK_BYTES = int(os.environ.get("FILE_SPACE_MAX_CHUNK_BYTES", 16 * 1024 * 1024))
MAX_FILE_BYTES = int(os.environ.get("FILE_SPACE_MAX_FILE_BYTES", 2 * 1024 ** 3))
QUOTA_BYTES = int(os.environ.get("FILE_SPACE_QUOTA_BYTES", 0))  # 0=不限总量
SESSION_TTL = 7 * 86400        # 登录会话 7 天过期
TICKET_TTL = 600               # 媒体预览短期票据 10 分钟


class BodyTooLarge(Exception):
    pass


def total_used_bytes():
    return sum(r["size"] for r in META["files"].values())


def quota_ok(extra):
    return not QUOTA_BYTES or total_used_bytes() + extra <= QUOTA_BYTES

DATA_DIR = None
TOKEN = None
LOCK = threading.Lock()
META = None  # {"files": {id: {...}}, "folders": [...], "settings": {...}}
SESSIONS = {}  # 登录会话令牌 -> (用户名, 过期时间)，重启失效需重新登录
MEDIA_TICKETS = {}  # 短期媒体票据 -> (用户名, 文件id, 过期时间)
SHARE_TICKETS = {}  # 分享媒体票据 -> (分享token, 过期时间)
AUTH_FAILURES = {}  # (IP, 账号/分享token) -> [失败次数, 锁定截止时间]


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000)
    return salt, digest.hex()


def account():
    """账号：settings.auth {username,salt,hash}；未设时默认 admin + 部署口令。"""
    auth = META["settings"].get("auth") or {}
    return auth


def admin_name():
    return account().get("username", "admin")


def user_root(username):
    """子账号独立根文件夹；管理员为 ''（看全部）。"""
    if username == admin_name():
        return ""
    u = META["settings"].get("users", {}).get(username) or {}
    return u.get("root", "")


def check_login(username, password):
    auth = account()
    if username == admin_name():
        if auth.get("hash"):
            _, digest = hash_password(password, auth["salt"])
            return secrets.compare_digest(digest, auth["hash"])
        return bool(TOKEN) and secrets.compare_digest(password, TOKEN)
    u = META["settings"].get("users", {}).get(username)
    if not u or not u.get("hash"):
        return False
    _, digest = hash_password(password, u["salt"])
    return secrets.compare_digest(digest, u["hash"])


def auth_locked(key):
    """返回还需等待的秒数（0=未锁定）。"""
    rec = AUTH_FAILURES.get(key)
    if not rec:
        return 0
    wait = rec[1] - time.time()
    return max(0, int(wait + 0.999)) if wait > 0 else 0


def auth_failed(key):
    rec = AUTH_FAILURES.setdefault(key, [0, 0])
    rec[0] += 1
    if rec[0] >= 5:  # 5 次失败起临时锁定，之后指数递增，上限 5 分钟
        rec[1] = time.time() + min(300, 5 * 2 ** (rec[0] - 5))
    if len(AUTH_FAILURES) > 10000:  # 防字典本身被刷爆
        AUTH_FAILURES.clear()


def auth_succeeded(key):
    AUTH_FAILURES.pop(key, None)


def log_op(user, action, detail=""):
    """操作日志：谁、何时、什么；不记录密码，最多保留 2000 条。"""
    logs = META.setdefault("logs", [])
    logs.append({"ts": int(time.time()), "user": user or "",
                 "action": action, "detail": str(detail)[:300]})
    del logs[:-2000]


# ---------- 存储层 ----------

def meta_path():
    return os.path.join(DATA_DIR, "meta.json")


def blob_path(file_id):
    return os.path.join(DATA_DIR, "blobs", file_id)


# 图片缩略图：服务端用 Pillow（可选依赖）生成并缓存小图，大图不整张下发；
# 没装 Pillow 时小图（<=512 KiB）原样下发由前端 CSS 缩放，大图返回 415 前端回退图标。
# SVG 永不做缩略图（防存储型 XSS）；HEIC 等 Pillow 解不了的格式同样回退图标。
THUMB_EXTS = (".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp",
              ".tif", ".tiff", ".avif", ".ico", ".heic")
THUMB_MAX = 320          # 缩略图最长边像素
THUMB_ORIGINAL_MAX = 512 * 1024  # 无 Pillow 时可原样下发的上限


def thumb_cache_path(rec):
    key = (rec.get("sha256") or "")[:16] or "%s-%s" % (
        rec.get("size", 0), rec.get("updated_at") or rec.get("created_at", 0))
    return os.path.join(DATA_DIR, "thumbs", "%s-%s.jpg" % (rec["id"], key))


def make_thumbnail(rec):
    """生成/取缓存缩略图，返回 (jpeg_bytes, None) 或 (None, 错误信息)。
    调用方已做权限校验（与预览一致）；本函数只管解码缩放。"""
    cache = thumb_cache_path(rec)
    if os.path.exists(cache):
        with open(cache, "rb") as f:
            return f.read(), None
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return None, "no-pillow"
    try:
        Image.MAX_IMAGE_PIXELS = 60_000_000  # 防解压炸弹图打爆内存
        with Image.open(blob_path(rec["id"])) as im:
            im.seek(0)  # 动图取第一帧
            im = ImageOps.exif_transpose(im)
            if im.mode in ("RGBA", "LA", "P"):
                im = im.convert("RGBA")
                bg = Image.new("RGB", im.size, (255, 255, 255))
                bg.paste(im, mask=im.split()[-1])
                im = bg
            else:
                im = im.convert("RGB")
            im.thumbnail((THUMB_MAX, THUMB_MAX))
            buf = io.BytesIO()
            im.save(buf, "JPEG", quality=80)
            data = buf.getvalue()
    except Exception:
        return None, "decode-failed"
    try:
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        tmp = cache + ".tmp"
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, cache)
    except OSError:
        pass  # 缓存写失败不影响本次返回
    return data, None


def upload_path(upload_id):
    return os.path.join(DATA_DIR, "uploads", upload_id + ".part")


def upload_meta_path(upload_id):
    return os.path.join(DATA_DIR, "uploads", upload_id + ".json")


def load_meta():
    global META
    if os.path.exists(meta_path()):
        with open(meta_path(), "r", encoding="utf-8") as f:
            META = json.load(f)
    else:
        META = {"files": {}, "folders": []}
    META.setdefault("files", {})
    META.setdefault("folders", [])
    META.setdefault("settings", {})
    META.setdefault("shares", {})  # 外链分享 {token: {...}}
    META["settings"].setdefault("users", {})  # 子账号 {username: {salt,hash,root}}
    META["settings"].setdefault("folder_shares", [])  # [{folder,username,mode,owner}]
    META.setdefault("logs", [])  # 操作日志 [{ts,user,action,detail}]
    # 旧版协作者设置（collaborator_access/folder_access/collab_mode）保留在数据里忽略
    for rec in META["files"].values():
        rec.setdefault("starred", False)
        rec.setdefault("last_opened_at", None)
        rec.setdefault("trashed_at", None)
        rec.setdefault("updated_at", rec.get("created_at"))
        rec.setdefault("note", "")
        rec.setdefault("tags", [])


def save_meta():
    tmp = meta_path() + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(META, f, ensure_ascii=False, indent=1)
    os.replace(tmp, meta_path())


def norm_folder(folder):
    """文件夹路径规范化：'' 为根目录，'a/b' 形式，无首尾斜杠，无 .."""
    folder = (folder or "").strip().strip("/")
    parts = [p for p in folder.split("/") if p and p not in (".", "..")]
    return "/".join(parts)


def ext_of(name):
    return os.path.splitext(name)[1].lower()


def find_duplicate(name, folder, size):
    """同文件夹内同名+同扩展名+同大小（未进回收站）视为重复。"""
    for rec in META["files"].values():
        if (not rec["trashed"] and rec["folder"] == folder
                and rec["name"] == name and rec["size"] == size
                and ext_of(rec["name"]) == ext_of(name)):
            return rec
    return None


def public_rec(rec):
    return {
        "id": rec["id"], "name": rec["name"], "folder": rec["folder"],
        "size": rec["size"], "sha256": rec["sha256"],
        "trashed": rec["trashed"], "created_at": rec["created_at"],
        "updated_at": rec.get("updated_at") or rec["created_at"],
        "starred": bool(rec.get("starred")),
        "last_opened_at": rec.get("last_opened_at"),
        "trashed_at": rec.get("trashed_at"),
        "ext": ext_of(rec["name"]),
        "note": rec.get("note", ""), "tags": rec.get("tags", []),
    }



def sort_files(files, sort):
    """排序：名称/大小/日期/类型，各升序降序。"""
    if sort in ("time", "date_desc"):
        files.sort(key=lambda r: (-(r.get("updated_at") or r["created_at"]),
                                  r["name"].lower()))
    elif sort in ("time_asc", "date_asc"):
        files.sort(key=lambda r: ((r.get("updated_at") or r["created_at"]),
                                  r["name"].lower()))
    elif sort in ("size", "size_desc"):
        files.sort(key=lambda r: (-r["size"], r["name"].lower()))
    elif sort == "size_asc":
        files.sort(key=lambda r: (r["size"], r["name"].lower()))
    elif sort == "name_desc":
        files.sort(key=lambda r: r["name"].lower(), reverse=True)
    elif sort in ("type", "type_asc"):
        files.sort(key=lambda r: (ext_of(r["name"]), r["name"].lower()))
    elif sort == "type_desc":
        files.sort(key=lambda r: (ext_of(r["name"]), r["name"].lower()),
                   reverse=True)
    else:
        files.sort(key=lambda r: r["name"].lower())
    return files


def folder_stats(path):
    """递归统计文件夹内文件数与大小（不含回收站）。"""
    count = size = 0
    for rec in META["files"].values():
        if rec["trashed"]:
            continue
        if rec["folder"] == path or rec["folder"].startswith(path + "/"):
            count += 1
            size += rec["size"]
    return count, size


def name_conflict(name, folder, exclude_id=None):
    for rec in META["files"].values():
        if (not rec["trashed"] and rec["folder"] == folder
                and rec["name"] == name and rec["id"] != exclude_id):
            return rec
    return None


def restored_name(name, folder):
    """回收站恢复同名冲突：自动改名「主名 (已恢复).扩展名」，仍冲突加序号。"""
    if not name_conflict(name, folder):
        return name
    stem, ext = os.path.splitext(name)
    cand = "%s (已恢复)%s" % (stem, ext)
    n = 2
    while name_conflict(cand, folder):
        cand = "%s (已恢复 %d)%s" % (stem, n, ext)
        n += 1
    return cand


VIDEO_EXTS = (".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v", ".wmv",
              ".flv", ".mpg", ".mpeg", ".3gp", ".rmvb")
AUDIO_EXTS = (".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac", ".wma")
CODE_EXTS = (".py", ".js", ".ts", ".html", ".css", ".json", ".sh",
             ".java", ".c", ".cpp", ".go", ".rs")


def type_of(name):
    ext = ext_of(name)
    mime = mimetypes.guess_type(name)[0] or ""
    if ext in VIDEO_EXTS or mime.startswith("video/"):
        return "视频"
    if ext in AUDIO_EXTS or mime.startswith("audio/"):
        return "音乐"
    if ext in (".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg",
               ".heic"):
        return "图片"
    if ext in (".zip", ".rar", ".7z", ".tar", ".gz", ".xz"):
        return "压缩包"
    if ext in CODE_EXTS:
        return "代码"
    if ext in (".txt", ".md", ".pdf", ".doc", ".docx", ".xls", ".xlsx",
               ".csv", ".ppt", ".pptx", ".epub", ".rtf", ".odt",
               ".ods", ".odp"):
        return "文档"
    return "其他"


# 类型筛选键 -> type_of 中文名；代码等未单列的归入「其他」，与前端 typeOf 一致
FILTER_TYPES = {"doc": "文档", "image": "图片", "video": "视频",
                "music": "音乐", "zip": "压缩包"}


def filter_type(name):
    t = type_of(name)
    for k, v in FILTER_TYPES.items():
        if t == v:
            return k
    return "other"


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def decode_text(raw):
    for enc in ("utf-8-sig", "utf-8", "gb18030"):
        try:
            return raw.decode(enc), enc
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace"), "utf-8-replace"


# 拼音首字母：GB2312 一级汉字按拼音排序，用区位边界取首字母（常用字够用）
_PINYIN_BOUNDS = [
    (0xB0A1, "a"), (0xB0C5, "b"), (0xB2C1, "c"), (0xB4EE, "d"),
    (0xB6EA, "e"), (0xB7A2, "f"), (0xB8C1, "g"), (0xB9FE, "h"),
    (0xBBF7, "j"), (0xBFA6, "k"), (0xC0AC, "l"), (0xC2E8, "m"),
    (0xC4C3, "n"), (0xC5B6, "o"), (0xC5BE, "p"), (0xC6DA, "q"),
    (0xC8BB, "r"), (0xC8F6, "s"), (0xCBFA, "t"), (0xCDDA, "w"),
    (0xCEF4, "x"), (0xD1B9, "y"), (0xD4D1, "z")]


def pinyin_initials(text):
    out = []
    for ch in text:
        if ch.isascii() and ch.isalnum():
            out.append(ch.lower())
            continue
        try:
            raw = ch.encode("gb2312")
        except UnicodeEncodeError:
            continue
        if len(raw) != 2:
            continue
        code = raw[0] * 256 + raw[1]
        letter = ""
        for bound, init in _PINYIN_BOUNDS:
            if code >= bound:
                letter = init
        if letter:
            out.append(letter)
    return "".join(out)


# ---------- 外链分享 ----------

def share_target(share):
    """分享目标当前是否有效：文件存在且未进回收站 / 文件夹仍存在。"""
    if share.get("kind") == "file":
        rec = META["files"].get(share.get("file_id", ""))
        return rec if rec and not rec["trashed"] else None
    folder = norm_folder(share.get("folder", ""))
    if not folder:
        return None
    if folder in META["folders"]:
        return folder
    for rec in META["files"].values():
        if not rec["trashed"] and (rec["folder"] == folder
                                   or rec["folder"].startswith(folder + "/")):
            return folder
    return None


def share_state(token):
    """返回 (share, 错误信息)；撤销/过期/目标删除后链接失效。"""
    share = META.get("shares", {}).get(token)
    if not share:
        return None, "分享链接不存在或已被撤销"
    exp = share.get("expires_at") or 0
    if exp and int(time.time()) > exp:
        return None, "分享链接已过期"
    limit = share.get("max_downloads") or 0
    if limit and (share.get("downloads") or 0) >= limit:
        return None, "分享链接已达到下载次数限制"
    if share_target(share) is None:
        return None, "分享的文件或文件夹已被删除"
    return share, None


def share_password_ok(share, given):
    if not share.get("pwd_hash"):
        return True
    if not given:
        return False
    _, digest = hash_password(given, share["pwd_salt"])
    return secrets.compare_digest(digest, share["pwd_hash"])


def share_public(token, share):
    target = share_target(share)
    if share.get("kind") == "file":
        name, size = target["name"], target["size"]
    else:
        name = target.split("/")[-1]
        _, size = folder_stats(target)
    return {"token": token, "kind": share["kind"], "name": name,
            "size": size, "created_at": share.get("created_at"),
            "expires_at": share.get("expires_at") or 0,
            "has_password": bool(share.get("pwd_hash")),
            "max_downloads": share.get("max_downloads") or 0,
            "downloads": share.get("downloads") or 0,
            "path": "/s/" + token}


def in_share_folder(share, folder):
    """folder 是否在被分享文件夹子树内（含自身）。"""
    root = norm_folder(share.get("folder", ""))
    folder = norm_folder(folder)
    return folder == root or folder.startswith(root + "/")


# ---------- HTTP 层 ----------

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "HTTPServer"
    sys_version = ""

    def version_string(self):
        return "HTTPServer"

    def security_headers(self, html=False, inline_file=False):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        if inline_file:
            self.send_header("Content-Security-Policy", "sandbox")
        elif html:
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self' 'unsafe-inline'; "
                "style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; "
                "media-src 'self' blob:; connect-src 'self'; "
                "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")

    def client_ip(self):
        if os.environ.get("FILE_SPACE_TRUST_PROXY") == "1":
            xff = self.headers.get("X-Forwarded-For", "")
            if xff:
                return xff.split(",")[0].strip()
        return self.client_address[0]

    def log_message(self, fmt, *args):  # 只打一行简短日志，不打口令
        sys_stderr = __import__("sys").stderr
        sys_stderr.write("%s %s\n" % (self.command, self.path.split("?")[0]))

    # --- 工具 ---
    def role(self, query, path=""):
        """只认 Authorization 头里的登录会话；部署口令仅在管理员
        尚未改密（无 auth 哈希）时可作初始 Bearer 凭据，改密后失效。
        不接受 ?token= 查询参数（易进历史/日志）；媒体预览走短期票据。"""
        ticket = query.get("ticket", [None])[0]
        if ticket and path.startswith("/api/files/") and path.endswith("/preview"):
            rec = MEDIA_TICKETS.get(ticket)
            if rec and rec[2] > time.time() \
                    and path == "/api/files/%s/preview" % rec[1]:
                return rec[0]
            return None
        auth = self.headers.get("Authorization", "")
        given = auth[7:] if auth.startswith("Bearer ") else None
        if given is None:
            return None
        sess = SESSIONS.get(given)
        if sess:
            if sess[1] > time.time():
                return sess[0]
            del SESSIONS[given]
            return None
        if TOKEN and not account().get("hash") \
                and secrets.compare_digest(given, TOKEN):
            return admin_name()
        return None

    @property
    def is_admin(self):
        return getattr(self, "_user", None) == admin_name()

    def root(self):
        return "" if self.is_admin else user_root(self._user)

    def shares_for_me(self):
        if self.is_admin:
            return []
        return [x for x in META["settings"].get("folder_shares", [])
                if x.get("username") == self._user]

    def folder_ok(self, folder):
        """可读范围：自己的根子树 + 被共享给自己的文件夹子树。"""
        root = self.root()
        folder = norm_folder(folder)
        if not root:
            return True
        if folder == root or folder.startswith(root + "/"):
            return True
        return any(folder == x["folder"]
                   or folder.startswith(x["folder"] + "/")
                   for x in self.shares_for_me())

    def folder_write_ok(self, folder):
        """可写范围：自己的根子树 + 被共享为可读写的文件夹子树。"""
        root = self.root()
        folder = norm_folder(folder)
        if not root:
            return True
        if folder == root or folder.startswith(root + "/"):
            return True
        return any(x.get("mode") == "write"
                   and (folder == x["folder"]
                        or folder.startswith(x["folder"] + "/"))
                   for x in self.shares_for_me())

    def own_folder_ok(self, folder):
        """自己拥有的范围（共享给别人时只能共享自己的文件夹）。"""
        root = self.root()
        folder = norm_folder(folder)
        return not root or folder == root or folder.startswith(root + "/")

    def rec_ok(self, rec):
        return bool(rec) and self.folder_ok(rec["folder"])

    def rec_write_ok(self, rec):
        return bool(rec) and self.folder_write_ok(rec["folder"])

    def visible_files(self):
        return [r for r in META["files"].values() if self.rec_ok(r)]

    def log(self, action, detail=""):
        log_op(getattr(self, "_user", ""), action, detail)

    def send_file(self, rec, inline=False):
        """流式发送文件，支持 Range（音视频拖进度、断点续传）。"""
        path = blob_path(rec["id"])
        size = os.path.getsize(path)
        ctype = mimetypes.guess_type(rec["name"])[0] or "application/octet-stream"
        if ext_of(rec["name"]) == ".mkv":
            ctype = "video/x-matroska"
        if ctype.startswith("text/") and inline:
            with open(path, "rb") as f:
                raw = f.read(2 * 1024 * 1024 + 1)  # 文本预览限 2 MiB
            truncated = len(raw) > 2 * 1024 * 1024
            text, _ = decode_text(raw[:2 * 1024 * 1024])
            if truncated:
                text += "\n\n[预览已截断，完整内容请下载]"
            return self.send_bytes(text.encode("utf-8"),
                                   "text/plain; charset=utf-8",
                                   filename=rec["name"], inline=True)
        start, end, status = 0, size - 1, 200
        rng = self.headers.get("Range", "")
        m = re.match(r"bytes=(\d*)-(\d*)$", rng.strip())
        if m and size:
            if m.group(1):
                start = int(m.group(1))
                end = int(m.group(2)) if m.group(2) else size - 1
            elif m.group(2):
                start = max(0, size - int(m.group(2)))
            end = min(end, size - 1)
            if start > end or start >= size:
                self.send_response(416)
                self.security_headers(inline_file=True)
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Range", "bytes */%d" % size)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            status = 206
        length = max(0, end - start + 1)
        # SVG/HTML 等可执行脚本的类型永不内联打开，防存储型 XSS 偷令牌
        dangerous = ext_of(rec["name"]) in (
            ".svg", ".html", ".htm", ".xhtml", ".xml", ".js", ".mjs")
        if dangerous:
            inline = False
        self.send_response(status)
        self.security_headers(inline_file=True)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", ctype if inline else "application/octet-stream")
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        if status == 206:
            self.send_header("Content-Range",
                             "bytes %d-%d/%d" % (start, end, size))
        disp = "inline" if inline else "attachment"
        self.send_header("Content-Disposition",
                         "%s; filename*=UTF-8''%s" % (disp, quote(rec["name"])))
        self.end_headers()
        with open(path, "rb") as f:
            f.seek(start)
            left = length
            while left > 0:
                block = f.read(min(256 * 1024, left))
                if not block:
                    break
                self.wfile.write(block)
                left -= len(block)

    def send_zip(self, recs, folder, zip_name):
        """打包到临时文件再流式发送，不把整包读进内存。"""
        fd, tmp = tempfile.mkstemp(dir=DATA_DIR, suffix=".zip.tmp")
        os.close(fd)
        try:
            with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
                if folder:
                    for f in META["folders"]:
                        if f == folder or f.startswith(folder + "/"):
                            z.writestr(f + "/", "")
                for rec in recs:
                    if os.path.exists(blob_path(rec["id"])):
                        arc_folder = norm_folder(rec["folder"])
                        arc = (arc_folder + "/" if arc_folder else "") + \
                            os.path.basename(rec["name"])
                        z.write(blob_path(rec["id"]), arc)
            size = os.path.getsize(tmp)
            self.send_response(200)
            self.security_headers(inline_file=True)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Length", str(size))
            self.send_header("Content-Disposition",
                             "attachment; filename*=UTF-8''%s" % quote(zip_name))
            self.end_headers()
            with open(tmp, "rb") as f:
                shutil.copyfileobj(f, self.wfile, 256 * 1024)
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)

    def send_json(self, obj, status=200, extra_headers=None):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.security_headers()
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra_headers or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_bytes(self, body, content_type, filename=None, inline=False):
        self.send_response(200)
        is_html = content_type.startswith("text/html")
        self.security_headers(html=is_html,
                              inline_file=bool(filename))
        self.send_header("Cache-Control",
                         "no-cache" if is_html else "no-store")
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if filename:
            disp = "inline" if inline else "attachment"
            self.send_header(
                "Content-Disposition",
                "%s; filename*=UTF-8''%s" % (disp, quote(filename)))
        self.end_headers()
        self.wfile.write(body)

    def content_length(self):
        try:
            return max(0, int(self.headers.get("Content-Length") or 0))
        except ValueError:
            raise BodyTooLarge("bad content-length")

    def read_body(self, limit=None):
        limit = MAX_JSON_BYTES if limit is None else limit
        length = self.content_length()
        self._body_read = True
        if length > limit:
            # 流式丢弃已在路上的请求体（不进内存），让客户端收到 413；
            # 超过 256 MiB 直接断开，避免被拖住
            if length <= 256 * 1024 * 1024:
                left = length
                while left > 0:
                    block = self.rfile.read(min(256 * 1024, left))
                    if not block:
                        break
                    left -= len(block)
            else:
                self.close_connection = True
            raise BodyTooLarge("请求体超过上限")
        return self.rfile.read(length) if length else b""

    def read_json(self):
        raw = self.read_body(MAX_JSON_BYTES)
        return json.loads(raw.decode("utf-8")) if raw else {}

    # --- 路由 ---
    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def do_PUT(self):
        self.route("PUT")

    def do_DELETE(self):
        self.route("DELETE")

    def route(self, method):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        query = parse_qs(parsed.query)
        try:
            if path == "/" and method == "GET":
                return self.send_bytes(UI_HTML.encode("utf-8"),
                                       "text/html; charset=utf-8")
            if path == "/manifest.webmanifest" and method == "GET":
                return self.send_bytes(json.dumps({
                    "name": "Muse 文件系统", "short_name": "文件系统",
                    "start_url": "/", "scope": "/", "display": "standalone",
                    "background_color": "#eef2f7", "theme_color": "#2563eb",
                    "icons": [{"src": "/icon.svg", "sizes": "any",
                               "type": "image/svg+xml", "purpose": "any"}]},
                    ensure_ascii=False).encode("utf-8"),
                    "application/manifest+json; charset=utf-8")
            if path == "/icon.svg" and method == "GET":
                return self.send_bytes(ICON_SVG.encode("utf-8"),
                                       "image/svg+xml")
            if path == "/sw.js" and method == "GET":
                return self.send_bytes(SW_JS.encode("utf-8"),
                                       "text/javascript; charset=utf-8")
            if path.startswith("/s/") and method == "GET":
                # 外链分享页：无需登录，页面 JS 再调 /api/share/<token>
                return self.send_bytes(SHARE_HTML.encode("utf-8"),
                                       "text/html; charset=utf-8")
            if path.startswith("/api/share/"):
                with LOCK:
                    return self.share_api(method, path, query)
            if not path.startswith("/api/"):
                return self.send_json({"error": "not found"}, 404)
            if path == "/api/login" and method == "POST":
                body = self.read_json()
                username = str(body.get("username", ""))
                key = (self.client_ip(), "login:" + username)
                wait = auth_locked(key)
                if wait:
                    return self.send_json(
                        {"error": "失败次数过多，请 %d 秒后再试" % wait},
                        429, {"Retry-After": str(wait)})
                with LOCK:
                    ok = check_login(username,
                                     str(body.get("password", "")))
                if not ok:
                    auth_failed(key)
                    with LOCK:
                        log_op(username, "登录失败", "")
                        save_meta()
                    return self.send_json({"error": "unauthorized：用户名或密码不对"}, 401)
                auth_succeeded(key)
                session = secrets.token_urlsafe(32)
                SESSIONS[session] = (username, time.time() + SESSION_TTL)
                with LOCK:
                    log_op(username, "登录", "")
                    save_meta()
                return self.send_json({"ok": True, "token": session,
                                       "username": str(body.get("username", ""))})
            role = self.role(query, path)
            if role is None:
                return self.send_json({"error": "unauthorized：口令不对"}, 401)
            with LOCK:
                self._role = role
                self._user = role
                return self.api(method, path, query)
        except BrokenPipeError:
            pass
        except BodyTooLarge:
            try:
                self.send_json({"error": "请求体超过上限"}, 413)
            except Exception:
                pass
        except (ValueError, UnicodeDecodeError):
            try:
                self.send_json({"error": "请求格式不对"}, 400)
            except Exception:
                pass
        except Exception:
            traceback.print_exc(file=sys.stderr)  # 细节只进服务端日志
            try:
                self.send_json({"error": "服务器内部错误"}, 500)
            except Exception:
                pass

    def drain_body(self):
        # 拒绝前读掉请求体，避免 HTTP/1.1 长连接把残留 body 当下一请求
        if getattr(self, "_body_read", False):
            return
        self._body_read = True
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if 0 < length <= 16 * 1024 * 1024:
                self.rfile.read(length)
        except Exception:
            pass

    def share_api(self, method, path, query):
        """外链分享公开接口：无需登录，只凭随机 token + 可选提取密码，
        且只能访问被分享的文件/文件夹子树，不能越界。"""
        q = lambda k, d="": query.get(k, [d])[0]
        m = re.match(r"^/api/share/([A-Za-z0-9_-]+)(?:/(\w+))?$", path)
        if not m:
            return self.send_json({"error": "not found"}, 404)
        token, action = m.group(1), m.group(2)
        share, err = share_state(token)
        if err:
            return self.send_json({"error": err}, 410)
        given = self.headers.get("X-Share-Password")
        key = (self.client_ip(), "share:" + token)
        ticket = q("ticket")
        ticket_ok = bool(ticket) and SHARE_TICKETS.get(ticket, (None, 0))[0] == token \
            and SHARE_TICKETS[ticket][1] > time.time()
        if action == "verify" and method == "POST":
            wait = auth_locked(key)
            if wait:
                return self.send_json(
                    {"error": "失败次数过多，请 %d 秒后再试" % wait},
                    429, {"Retry-After": str(wait)})
            given = str(self.read_json().get("password", ""))
            if not share_password_ok(share, given):
                auth_failed(key)
                return self.send_json({"error": "提取密码不对",
                                       "need_password": True}, 401)
            auth_succeeded(key)
            t = secrets.token_urlsafe(24)
            SHARE_TICKETS[t] = (token, time.time() + TICKET_TTL)
            return self.send_json({"ok": True, "ticket": t})
        if not ticket_ok and not share_password_ok(share, given):
            if given:  # 带了错密码才计失败；没带只是提示需要密码
                wait = auth_locked(key)
                if wait:
                    return self.send_json(
                        {"error": "失败次数过多，请 %d 秒后再试" % wait},
                        429, {"Retry-After": str(wait)})
                auth_failed(key)
            return self.send_json({"error": "需要提取密码",
                                   "need_password": True}, 401)
        info = share_public(token, share)
        t = secrets.token_urlsafe(24)
        SHARE_TICKETS[t] = (token, time.time() + TICKET_TTL)
        info["ticket"] = t

        def target_file():
            if share["kind"] == "file":
                return META["files"].get(share["file_id"])
            rec = META["files"].get(q("file_id"))
            if rec and not rec["trashed"] and in_share_folder(share, rec["folder"]):
                return rec
            return None

        if action is None and method == "GET":
            if share["kind"] == "file":
                rec = META["files"][share["file_id"]]
                info["file"] = public_rec(rec)
            return self.send_json(info)
        if action == "list" and method == "GET":
            if share["kind"] != "folder":
                return self.send_json({"error": "不是文件夹分享"}, 400)
            root = norm_folder(share["folder"])
            folder = norm_folder(q("folder")) or root
            if not in_share_folder(share, folder):
                return self.send_json({"error": "超出分享范围"}, 403)
            subfolders = set()
            for f in META["folders"]:
                if f.startswith(folder + "/") and "/" not in f[len(folder) + 1:]:
                    subfolders.add(f)
            for rec in META["files"].values():
                if rec["trashed"]:
                    continue
                rf = rec["folder"]
                if rf.startswith(folder + "/"):
                    subfolders.add(folder + "/" + rf[len(folder) + 1:].split("/")[0])
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and r["folder"] == folder]
            sort_files(files, "name")
            details = []
            for f in sorted(subfolders):
                count, size = folder_stats(f)
                details.append({"path": f, "name": f.split("/")[-1],
                                "file_count": count, "size": size})
            return self.send_json({"root": root, "folder": folder,
                                   "folder_details": details, "files": files})
        if action in ("download", "preview") and method == "GET":
            rec = target_file()
            if not rec or rec["trashed"]:
                return self.send_json({"error": "文件不存在或超出分享范围"}, 404)
            # 预览与下载都计入次数限制，防预览绕过限次
            share["downloads"] = (share.get("downloads") or 0) + 1
            log_op("分享访客", "分享下载" if action == "download" else "分享预览",
                   rec["name"])
            save_meta()
            return self.send_file(rec, inline=(action == "preview"))
        if action == "zip" and method == "GET":
            if share["kind"] != "folder":
                return self.send_json({"error": "不是文件夹分享"}, 400)
            root = norm_folder(share["folder"])
            folder = norm_folder(q("folder")) or root
            if not in_share_folder(share, folder):
                return self.send_json({"error": "超出分享范围"}, 403)
            recs = [r for r in META["files"].values()
                    if not r["trashed"]
                    and (r["folder"] == folder
                         or r["folder"].startswith(folder + "/"))]
            if sum(r["size"] for r in recs) > 512 * 1024 * 1024:
                return self.send_json(
                    {"error": "文件夹超过 512 MB，请分子文件夹打包下载"}, 413)
            share["downloads"] = (share.get("downloads") or 0) + 1
            log_op("分享访客", "分享下载", folder + ".zip")
            save_meta()
            return self.send_zip(recs, folder,
                                 folder.split("/")[-1] + ".zip")
        return self.send_json({"error": "not found"}, 404)

    def api(self, method, path, query):
        q = lambda k, d="": query.get(k, [d])[0]

        if path == "/api/logout" and method == "POST":
            auth = self.headers.get("Authorization", "")
            given = auth[7:] if auth.startswith("Bearer ") else None
            SESSIONS.pop(given, None)  # 当前会话失效，需重新登录
            self.log("退出登录", "")
            save_meta()
            return self.send_json({"ok": True})

        if path == "/api/account" and method == "GET":
            return self.send_json({"username": self._user,
                                   "is_admin": self.is_admin,
                                   "root": self.root()})

        if path == "/api/logs" and method == "GET":
            if not self.is_admin:
                return self.send_json({"error": "只有管理员可查看操作日志"}, 403)
            kind = q("type")
            logs = [x for x in reversed(META.get("logs", []))
                    if not kind or kind in x["action"]]
            return self.send_json({"logs": logs[:500]})

        if path == "/api/users" and method == "GET":
            if not self.is_admin:
                return self.send_json({"error": "只有管理员可管理子账号"}, 403)
            users = [{"username": name, "root": u.get("root", ""),
                      "created_at": u.get("created_at")}
                     for name, u in META["settings"].get("users", {}).items()]
            return self.send_json({"users": users})

        if path == "/api/users" and method == "POST":
            if not self.is_admin:
                return self.send_json({"error": "只有管理员可管理子账号"}, 403)
            body = self.read_json()
            name = str(body.get("username", "")).strip()
            password = str(body.get("password", ""))
            if not re.fullmatch(r"[A-Za-z0-9_\-\u4e00-\u9fff]{1,32}", name):
                return self.send_json({"error": "用户名须为 1-32 位字母数字下划线或中文"}, 400)
            if name == admin_name() or name in META["settings"].get("users", {}):
                return self.send_json({"error": "用户名已存在"}, 409)
            if len(password) < 6:
                return self.send_json({"error": "密码至少 6 位"}, 400)
            salt, digest = hash_password(password)
            root = norm_folder("users/" + name)
            META["settings"].setdefault("users", {})[name] = {
                "salt": salt, "hash": digest, "root": root,
                "created_at": int(time.time())}
            for p in ("users", root):
                if p not in META["folders"]:
                    META["folders"].append(p)
            self.log("创建子账号", name)
            save_meta()
            return self.send_json({"ok": True, "username": name, "root": root})

        m = re.match(r"^/api/users/([^/]+)(?:/(\w+))?$", path)
        if m and (method == "DELETE" or (method == "POST" and m.group(2) == "reset")):
            if not self.is_admin:
                return self.send_json({"error": "只有管理员可管理子账号"}, 403)
            name = m.group(1)
            users = META["settings"].get("users", {})
            if name not in users:
                return self.send_json({"error": "子账号不存在"}, 404)
            if method == "DELETE":
                del users[name]  # 只删账号，其文件保留在原文件夹
                for tok in [t for t, u in SESSIONS.items() if u[0] == name]:
                    del SESSIONS[tok]
                self.log("删除子账号", name)
                save_meta()
                return self.send_json({"ok": True})
            password = str(self.read_json().get("password", ""))
            if len(password) < 6:
                return self.send_json({"error": "密码至少 6 位"}, 400)
            salt, digest = hash_password(password)
            users[name]["salt"], users[name]["hash"] = salt, digest
            for tok in [t for t, u in SESSIONS.items() if u[0] == name]:
                del SESSIONS[tok]
            self.log("重置子账号密码", name)
            save_meta()
            return self.send_json({"ok": True})

        if path == "/api/account" and method == "POST":
            body = self.read_json()
            current = str(body.get("current_password", ""))
            username = str(body.get("username", "")).strip()
            new_password = str(body.get("new_password", ""))
            if not check_login(self._user, current):
                return self.send_json({"error": "当前密码不对"}, 403)
            if len(new_password) < 6:
                return self.send_json({"error": "新密码至少 6 位"}, 400)
            if self.is_admin:
                if not username:
                    return self.send_json({"error": "用户名必填"}, 400)
                if username in META["settings"].get("users", {}):
                    return self.send_json({"error": "用户名与子账号冲突"}, 409)
                salt, digest = hash_password(new_password)
                META["settings"]["auth"] = {"username": username,
                                            "salt": salt, "hash": digest}
                new_name = username
            else:
                # 子账号只能改密码，用户名与根文件夹不变（隔离不被破坏）
                salt, digest = hash_password(new_password)
                u = META["settings"]["users"][self._user]
                u["salt"], u["hash"] = salt, digest
                new_name = self._user
            self.log("账号变更", new_name)
            save_meta()  # 只存哈希，密码不回显、不明文落盘
            for tok in [t for t, u in SESSIONS.items() if u[0] == self._user]:
                del SESSIONS[tok]
            session = secrets.token_urlsafe(32)
            SESSIONS[session] = (new_name, time.time() + SESSION_TTL)
            return self.send_json({"ok": True, "username": new_name,
                                   "token": session})

        if path == "/api/folder-shares" and method == "GET":
            items = META["settings"].get("folder_shares", [])
            if not self.is_admin:
                items = [x for x in items if x.get("username") == self._user
                         or x.get("owner") == self._user]
            return self.send_json({"shares": items,
                                   "users": list(META["settings"].get("users", {}))})

        if path == "/api/folder-shares" and method == "POST":
            body = self.read_json()
            folder = norm_folder(body.get("folder", ""))
            username = str(body.get("username", "")).strip()
            mode = body.get("mode", "read")
            if mode not in ("read", "write"):
                return self.send_json({"error": "mode 须为 read/write"}, 400)
            if username not in META["settings"].get("users", {}):
                return self.send_json({"error": "子账号不存在"}, 404)
            if not folder or not self.own_folder_ok(folder):
                return self.send_json(
                    {"error": "只能共享自己拥有的文件夹"}, 403)
            if folder == self.root():
                return self.send_json(
                    {"error": "不能共享自己的根文件夹，请共享其子文件夹"}, 400)
            shares = META["settings"].setdefault("folder_shares", [])
            shares[:] = [x for x in shares if not (
                x["folder"] == folder and x["username"] == username)]
            shares.append({"folder": folder, "username": username,
                           "mode": mode, "owner": self._user,
                           "created_at": int(time.time())})
            self.log("共享文件夹", "%s -> %s (%s)" % (folder, username, mode))
            save_meta()
            return self.send_json({"ok": True})

        if path == "/api/folder-shares" and method == "DELETE":
            body = self.read_json()
            folder = norm_folder(body.get("folder", ""))
            username = str(body.get("username", "")).strip()
            shares = META["settings"].get("folder_shares", [])
            kept = [x for x in shares if not (
                x["folder"] == folder and x["username"] == username
                and (self.is_admin or x.get("owner") == self._user))]
            if len(kept) == len(shares):
                return self.send_json({"error": "共享不存在或无权取消"}, 404)
            META["settings"]["folder_shares"] = kept
            self.log("取消共享文件夹", "%s -> %s" % (folder, username))
            save_meta()
            return self.send_json({"ok": True})

        if path == "/api/shares" and method == "GET":
            items = []
            for token, share in META.get("shares", {}).items():
                if not self.is_admin and share.get("owner") != self._user:
                    continue
                _, err = share_state(token)
                item = share_public(token, share) if not err else {
                    "token": token, "kind": share.get("kind"),
                    "name": share.get("name", ""), "size": 0,
                    "created_at": share.get("created_at"),
                    "expires_at": share.get("expires_at") or 0,
                    "has_password": bool(share.get("pwd_hash")),
                    "max_downloads": share.get("max_downloads") or 0,
                    "downloads": share.get("downloads") or 0,
                    "path": "/s/" + token}
                item["valid"] = err is None
                item["invalid_reason"] = err
                items.append(item)
            items.sort(key=lambda x: -(x["created_at"] or 0))
            return self.send_json({"shares": items})

        if path == "/api/shares" and method == "POST":
            body = self.read_json()
            kind = body.get("kind")
            days = body.get("days", 0)
            if days not in (0, 1, 7, 30):
                return self.send_json(
                    {"error": "有效期须为永久/1天/7天/30天"}, 400)
            max_dl = body.get("max_downloads", 0)
            if not isinstance(max_dl, int) or max_dl < 0 or max_dl > 100000:
                return self.send_json(
                    {"error": "下载次数限制须为 0（不限）到 100000 的整数"}, 400)
            share = {"kind": kind, "created_at": int(time.time()),
                     "owner": self._user, "max_downloads": max_dl,
                     "downloads": 0,
                     "expires_at": int(time.time()) + days * 86400 if days else 0}
            if kind == "file":
                rec = META["files"].get(str(body.get("file_id", "")))
                if not rec or rec["trashed"] or not self.rec_ok(rec):
                    return self.send_json({"error": "文件不存在"}, 404)
                if not self.own_folder_ok(rec["folder"]):
                    return self.send_json(
                        {"error": "只能分享自己拥有的文件，共享给你的不能转分享"}, 403)
                share["file_id"] = rec["id"]
                share["name"] = rec["name"]
            elif kind == "folder":
                folder = norm_folder(body.get("folder", ""))
                probe = {"kind": "folder", "folder": folder}
                if not folder or not self.folder_ok(folder) \
                        or share_target(probe) is None:
                    return self.send_json({"error": "文件夹不存在"}, 404)
                if not self.own_folder_ok(folder):
                    return self.send_json(
                        {"error": "只能分享自己拥有的文件夹，共享给你的不能转分享"}, 403)
                share["folder"] = folder
                share["name"] = folder.split("/")[-1]
            else:
                return self.send_json({"error": "kind 须为 file/folder"}, 400)
            password = str(body.get("password", ""))
            if password:
                salt, digest = hash_password(password)
                share["pwd_salt"], share["pwd_hash"] = salt, digest
            token = secrets.token_urlsafe(24)  # 随机不可猜
            META.setdefault("shares", {})[token] = share
            self.log("创建分享", share.get("name", ""))
            save_meta()
            return self.send_json({"ok": True,
                                   "share": share_public(token, share)})

        m = re.match(r"^/api/shares/([A-Za-z0-9_-]+)$", path)
        if m and method == "DELETE":  # 撤销分享，链接立即失效
            token = m.group(1)
            share = META.get("shares", {}).get(token)
            if not share or (not self.is_admin
                             and share.get("owner") != self._user):
                return self.send_json({"error": "分享不存在"}, 404)
            del META["shares"][token]
            self.log("撤销分享", share.get("name", ""))
            save_meta()
            return self.send_json({"ok": True})

        if path == "/api/list" and method == "GET":
            folder = norm_folder(q("folder")) or self.root()
            if not self.folder_ok(folder):
                return self.send_json({"error": "超出可访问范围"}, 403)
            subfolders = set()
            for f in META["folders"]:
                if folder == "" and "/" not in f:
                    subfolders.add(f)
                elif f.startswith(folder + "/"):
                    rest = f[len(folder) + 1:]
                    if "/" not in rest:
                        subfolders.add(f)
            for rec in META["files"].values():
                if rec["trashed"]:
                    continue
                rf = rec["folder"]
                if folder == "" and rf:
                    subfolders.add(rf.split("/")[0])
                elif rf.startswith(folder + "/"):
                    subfolders.add(folder + "/" + rf[len(folder) + 1:].split("/")[0])
            files = [public_rec(r) for r in self.visible_files()
                     if not r["trashed"] and r["folder"] == folder
                    ]
            sort_files(files, q("sort", "name"))
            if folder == self.root() and not self.is_admin:
                for x in self.shares_for_me():  # 被共享的文件夹出现在自己根目录
                    subfolders.add(x["folder"])
            subfolders = {f for f in subfolders if self.folder_ok(f)}
            details = []
            for f in sorted(subfolders):  # 文件夹永远排在文件前面
                count, size = folder_stats(f)
                details.append({"path": f, "name": f.split("/")[-1],
                                "file_count": count, "size": size})
            return self.send_json({"folder": folder,
                                   "folders": [d["path"] for d in details],
                                   "folder_details": details,
                                   "files": files})

        if path == "/api/folders/tree" and method == "GET":
            # 树形目录选择器：返回可写范围内的全部文件夹路径
            paths = set()
            for f in META["folders"]:
                paths.add(norm_folder(f))
            for rec in META["files"].values():
                if not rec["trashed"] and rec["folder"]:
                    paths.add(norm_folder(rec["folder"]))
            for x in self.shares_for_me():
                paths.add(norm_folder(x["folder"]))
            out = set()
            for f in paths:
                parts = f.split("/") if f else []
                for i in range(1, len(parts) + 1):
                    out.add("/".join(parts[:i]))
            folders = sorted(f for f in out if f and self.folder_write_ok(f))
            return self.send_json({"root": self.root(), "folders": folders})

        if path == "/api/search" and method == "GET":
            # 文件名 / 拼音首字母 / 备注 / 标签搜索，可按大小与时间范围筛选
            needle = q("q").strip().lower()
            def num(k):
                try:
                    return int(q(k)) if q(k) else None
                except ValueError:
                    return None
            min_size, max_size = num("min_size"), num("max_size")
            after, before = num("after"), num("before")
            def hit(r):
                if r["trashed"]:
                    return False
                if min_size is not None and r["size"] < min_size:
                    return False
                if max_size is not None and r["size"] > max_size:
                    return False
                ts = r.get("updated_at") or r["created_at"]
                if after is not None and ts < after:
                    return False
                if before is not None and ts > before:
                    return False
                if not needle:
                    return True
                hay = (r["name"] + " " + r.get("note", "") + " "
                       + " ".join(r.get("tags", []))).lower()
                return needle in hay or needle in pinyin_initials(r["name"])
            files = [public_rec(r) for r in self.visible_files() if hit(r)]
            sort_files(files, q("sort", "name"))
            return self.send_json({"files": files})

        if path == "/api/by-type" and method == "GET":
            # 类型筛选：列出当前账号可见范围内（含全部子文件夹、被共享
            # 文件夹）该类型的全部文件，不只当前目录；回收站不混入，
            # visible_files 已按子账号/共享权限收口，不越界
            want = q("type")
            if want not in ("doc", "image", "video", "music", "zip", "other"):
                return self.send_json({"error": "类型不对"}, 400)
            files = [public_rec(r) for r in self.visible_files()
                     if not r["trashed"] and filter_type(r["name"]) == want]
            sort_files(files, q("sort", "name"))
            return self.send_json({"type": want, "files": files})

        if path == "/api/recent" and method == "GET":
            files = [public_rec(r) for r in self.visible_files()
                     if not r["trashed"] and r.get("last_opened_at")
                    ]
            files.sort(key=lambda r: -r["last_opened_at"])
            return self.send_json({"files": files[:100]})

        if path == "/api/starred" and method == "GET":
            files = [public_rec(r) for r in self.visible_files()
                     if not r["trashed"] and r.get("starred")
                    ]
            sort_files(files, q("sort", "name"))
            return self.send_json({"files": files})

        if path == "/api/trash" and method == "GET":
            files = [public_rec(r) for r in self.visible_files()
                     if r["trashed"]]
            files.sort(key=lambda r: -(r.get("trashed_at") or 0))
            return self.send_json({"files": files})

        if path == "/api/trash/purge-old" and method == "POST":
            # 一键清理回收站里超过 30 天的；不自动删，必须手动触发
            cutoff = int(time.time()) - 30 * 86400
            purged = []
            for fid, rec in list(META["files"].items()):
                if rec["trashed"] and self.rec_write_ok(rec) \
                        and (rec.get("trashed_at") or 0) < cutoff:
                    if os.path.exists(blob_path(fid)):
                        os.remove(blob_path(fid))
                    purged.append(public_rec(rec))
                    del META["files"][fid]
            save_meta()
            return self.send_json({"ok": True, "purged": purged,
                                   "count": len(purged),
                                   "bytes": sum(p["size"] for p in purged)})

        if path == "/api/trash/empty" and method == "POST":
            purged = []
            for fid, rec in list(META["files"].items()):
                if rec["trashed"] and self.rec_write_ok(rec):
                    if os.path.exists(blob_path(fid)):
                        os.remove(blob_path(fid))
                    purged.append(public_rec(rec))
                    del META["files"][fid]
            self.log("清空回收站", "%d 个文件" % len(purged))
            save_meta()
            return self.send_json({"ok": True, "purged": purged,
                                   "count": len(purged),
                                   "bytes": sum(p["size"] for p in purged)})

        if path == "/api/folders/rename" and method == "POST":
            body = self.read_json()
            src = norm_folder(body.get("from", ""))
            name = os.path.basename(body.get("name", "")).strip()
            if not src or not name:
                return self.send_json({"error": "from/name required"}, 400)
            if not self.folder_write_ok(src) or src == self.root():
                return self.send_json({"error": "超出可写范围"}, 403)
            parent = src.rsplit("/", 1)[0] if "/" in src else ""
            dst = (parent + "/" if parent else "") + name
            if dst != src and dst in META["folders"]:
                return self.send_json(
                    {"error": "目标已存在同名文件夹：%s" % dst}, 409)
            META["folders"] = [
                dst + f[len(src):] if f == src or f.startswith(src + "/") else f
                for f in META["folders"]]
            for rec in META["files"].values():
                if rec["folder"] == src or rec["folder"].startswith(src + "/"):
                    rec["folder"] = dst + rec["folder"][len(src):]
            for x in META["settings"].get("folder_shares", []):
                if x["folder"] == src or x["folder"].startswith(src + "/"):
                    x["folder"] = dst + x["folder"][len(src):]
            self.log("重命名文件夹", "%s -> %s" % (src, dst))
            save_meta()
            return self.send_json({"ok": True, "from": src, "to": dst})

        if path == "/api/folders" and method == "POST":
            folder = norm_folder(self.read_json().get("path", ""))
            if not folder:
                return self.send_json({"error": "path required"}, 400)
            if not self.folder_write_ok(folder):
                return self.send_json({"error": "超出可写范围"}, 403)
            # 连同父级一起登记
            parts = folder.split("/")
            for i in range(1, len(parts) + 1):
                p = "/".join(parts[:i])
                if p not in META["folders"]:
                    META["folders"].append(p)
            save_meta()
            return self.send_json({"ok": True, "folder": folder})

        if path == "/api/folders/delete" and method == "POST":
            body = self.read_json()
            src = norm_folder(body.get("path", ""))
            if not src:
                return self.send_json({"error": "path required"}, 400)
            if not self.folder_write_ok(src) or src == self.root():
                return self.send_json({"error": "超出可写范围"}, 403)
            # 文件夹删除：其中文件进回收站（可恢复），文件夹登记移除
            trashed_ids = []
            for rec in META["files"].values():
                if (not rec["trashed"]
                        and (rec["folder"] == src
                             or rec["folder"].startswith(src + "/"))):
                    rec["trashed"] = True
                    rec["trashed_at"] = int(time.time())
                    trashed_ids.append(rec["id"])
            META["folders"] = [
                f for f in META["folders"]
                if f != src and not f.startswith(src + "/")]
            self.log("删除文件夹", src)
            save_meta()
            return self.send_json({"ok": True, "path": src,
                                   "trashed_files": len(trashed_ids),
                                   "trashed_ids": trashed_ids})

        if path == "/api/folders/move" and method == "POST":
            body = self.read_json()
            src = norm_folder(body.get("from", ""))
            dst_parent = norm_folder(body.get("to", ""))
            if not src:
                return self.send_json({"error": "from required"}, 400)
            if not self.folder_write_ok(src) or src == self.root() \
                    or not self.folder_write_ok(dst_parent):
                return self.send_json({"error": "超出可写范围"}, 403)
            dst = (dst_parent + "/" if dst_parent else "") + src.split("/")[-1]
            # 环路检查：文件夹不能移进自己或自己的子文件夹
            if dst == src or dst.startswith(src + "/"):
                return self.send_json(
                    {"error": "不能把文件夹移进自己或自己的子文件夹"}, 400)
            if dst in META["folders"]:
                return self.send_json(
                    {"error": "目标已存在同名文件夹：%s" % dst}, 409)
            META["folders"] = [
                dst + f[len(src):] if f == src or f.startswith(src + "/") else f
                for f in META["folders"]]
            if dst not in META["folders"]:
                META["folders"].append(dst)
            moved = 0
            for rec in META["files"].values():
                if rec["folder"] == src or rec["folder"].startswith(src + "/"):
                    rec["folder"] = dst + rec["folder"][len(src):]
                    moved += 1
            for x in META["settings"].get("folder_shares", []):
                if x["folder"] == src or x["folder"].startswith(src + "/"):
                    x["folder"] = dst + x["folder"][len(src):]
            self.log("移动文件夹", "%s -> %s" % (src, dst))
            save_meta()
            return self.send_json({"ok": True, "from": src, "to": dst,
                                   "moved_files": moved})

        if path == "/api/folders/copy" and method == "POST":
            body = self.read_json()
            src = norm_folder(body.get("from", ""))
            dst_parent = norm_folder(body.get("to", ""))
            if not src:
                return self.send_json({"error": "from required"}, 400)
            if not self.folder_write_ok(src) or src == self.root() \
                    or not self.folder_write_ok(dst_parent):
                return self.send_json({"error": "超出可写范围"}, 403)
            if dst_parent == src or dst_parent.startswith(src + "/"):
                return self.send_json(
                    {"error": "不能把文件夹复制进自己或自己的子文件夹"}, 400)
            base = src.split("/")[-1]
            dst = (dst_parent + "/" if dst_parent else "") + base
            if dst in META["folders"]:
                n = 2
                while True:
                    cand = "%s (%d)" % (dst, n)
                    if cand not in META["folders"]:
                        dst = cand
                        break
                    n += 1
            src_files = [r for r in list(META["files"].values())
                         if not r["trashed"] and (r["folder"] == src
                         or r["folder"].startswith(src + "/"))]
            if not quota_ok(sum(r["size"] for r in src_files)):
                return self.send_json({"error": "超过总配额"}, 413)
            for f in list(META["folders"]):
                if f == src or f.startswith(src + "/"):
                    nf = dst + f[len(src):]
                    if nf not in META["folders"]:
                        META["folders"].append(nf)
            if dst not in META["folders"]:
                META["folders"].append(dst)
            copied = skipped = 0
            for rec in src_files:
                nf = dst + rec["folder"][len(src):]
                if find_duplicate(rec["name"], nf, rec["size"]):
                    skipped += 1
                    continue
                new_id = uuid.uuid4().hex
                shutil.copyfile(blob_path(rec["id"]), blob_path(new_id))
                META["files"][new_id] = dict(
                    rec, id=new_id, folder=nf, trashed=False,
                    created_at=int(time.time()),
                    updated_at=int(time.time()),
                    last_opened_at=None, trashed_at=None)
                copied += 1
            self.log("复制文件夹", "%s -> %s" % (src, dst))
            save_meta()
            return self.send_json({"ok": True, "from": src, "to": dst,
                                   "copied_files": copied,
                                   "skipped": skipped})

        if path == "/api/capacity" and method == "GET":
            mine = self.visible_files()
            used = sum(r["size"] for r in mine)
            # 按类型占用与类型筛选同一套分类（文档/图片/视频/音乐/压缩包/其他，
            # 代码等未单列的归入「其他」）；没有文件的类型不出现
            counts = {}
            for rec in mine:
                if rec["trashed"]:
                    continue
                t = FILTER_TYPES.get(filter_type(rec["name"]), "其他")
                counts.setdefault(t, {"bytes": 0, "count": 0})
                counts[t]["bytes"] += rec["size"]
                counts[t]["count"] += 1
            by_type = {t: counts[t] for t in
                       ("文档", "图片", "视频", "音乐", "压缩包", "其他")
                       if counts.get(t, {}).get("count")}
            largest = sorted(
                (public_rec(r) for r in mine if not r["trashed"]),
                key=lambda r: -r["size"])[:10]
            # 重复组：同名+同扩展名+同大小（跨文件夹也算，供清理参考）
            groups = {}
            for rec in mine:
                if rec["trashed"]:
                    continue
                key = (rec["name"], rec["size"])
                groups.setdefault(key, []).append(public_rec(rec))
            duplicates = [{"name": k[0], "size": k[1], "files": v}
                          for k, v in groups.items() if len(v) > 1]
            return self.send_json({
                "used_bytes": used,
                "file_count": len(mine),
                "trashed_count": sum(1 for r in mine if r["trashed"]),
                "by_type": by_type,
                "largest": largest,
                "duplicates": duplicates,
                "quota_bytes": QUOTA_BYTES or None,
            })

        if path == "/api/duplicates/cleanup" and method == "POST":
            # 批量清理重复：keep=newest 删旧留新 / keep=oldest 删新留旧，
            # 删除都进回收站，不直接永久删
            keep = self.read_json().get("keep", "newest")
            if keep not in ("newest", "oldest"):
                return self.send_json({"error": "keep 须为 newest/oldest"}, 400)
            groups = {}
            for rec in self.visible_files():
                if not rec["trashed"] and self.rec_write_ok(rec):
                    groups.setdefault((rec["name"], rec["size"]), []).append(rec)
            trashed = []
            for recs in groups.values():
                if len(recs) < 2:
                    continue
                recs.sort(key=lambda r: r["created_at"])
                victims = recs[:-1] if keep == "newest" else recs[1:]
                for rec in victims:
                    rec["trashed"] = True
                    rec["trashed_at"] = int(time.time())
                    trashed.append(public_rec(rec))
            save_meta()
            return self.send_json({"ok": True, "trashed": trashed,
                                   "count": len(trashed)})

        if path == "/api/integrity" and method == "GET":
            bad = []
            for rec in self.visible_files():
                p = blob_path(rec["id"])
                if not os.path.exists(p) or sha256_of(p) != rec["sha256"]:
                    bad.append(rec["id"])
            total = len(self.visible_files())
            return self.send_json({"checked": total,
                                   "intact": total - len(bad),
                                   "bad": bad})

        if path == "/api/upload/init" and method == "POST":
            body = self.read_json()
            name = os.path.basename(body.get("name", "")).strip()
            folder = norm_folder(body.get("folder", ""))
            size = int(body.get("size", -1))
            if not name or size < 0:
                return self.send_json({"error": "name/size required"}, 400)
            if size > MAX_FILE_BYTES:
                return self.send_json({"error": "文件超过单文件上限"}, 413)
            if not quota_ok(size):
                return self.send_json({"error": "超过总配额"}, 413)
            if not self.folder_write_ok(folder):
                return self.send_json({"error": "超出可写范围"}, 403)
            dup = find_duplicate(name, folder, size)
            if dup:
                return self.send_json({"status": "skipped",
                                       "reason": "duplicate",
                                       "file": public_rec(dup)})
            # 断点续传：同名同大小同文件夹的未完成上传直接续
            up_dir = os.path.join(DATA_DIR, "uploads")
            for fn in os.listdir(up_dir):
                if fn.endswith(".json"):
                    with open(os.path.join(up_dir, fn), encoding="utf-8") as f:
                        m = json.load(f)
                    if (m["name"] == name and m["folder"] == folder
                            and m["size"] == size
                            and m.get("owner", self._user) == self._user):
                        offset = os.path.getsize(upload_path(m["upload_id"]))
                        return self.send_json({"status": "resumed",
                                               "upload_id": m["upload_id"],
                                               "offset": offset,
                                               "chunk_hint": CHUNK_HINT})
            upload_id = uuid.uuid4().hex
            with open(upload_meta_path(upload_id), "w", encoding="utf-8") as f:
                json.dump({"upload_id": upload_id, "name": name,
                           "folder": folder, "size": size,
                           "owner": self._user}, f)
            open(upload_path(upload_id), "wb").close()
            return self.send_json({"status": "created",
                                   "upload_id": upload_id, "offset": 0,
                                   "chunk_hint": CHUNK_HINT})

        m = re.match(r"^/api/upload/([0-9a-f]+)$", path)
        if m and method == "PUT":
            upload_id = m.group(1)
            if not os.path.exists(upload_meta_path(upload_id)):
                return self.send_json({"error": "unknown upload"}, 404)
            with open(upload_meta_path(upload_id), encoding="utf-8") as f:
                mta = json.load(f)
            if mta.get("owner", self._user) != self._user \
                    and not self.is_admin:
                return self.send_json({"error": "unknown upload"}, 404)
            offset = int(q("offset", "0"))
            current = os.path.getsize(upload_path(upload_id))
            length = self.content_length()
            if length > MAX_CHUNK_BYTES:
                self.read_body(0)
                return self.send_json({"error": "分片超过上限"}, 413)
            if current + length > mta["size"]:
                self.read_body(0)
                return self.send_json(
                    {"error": "分片累计超过声明大小", "offset": current}, 413)
            if offset != current:
                self.read_body(MAX_CHUNK_BYTES)
                return self.send_json({"error": "offset mismatch",
                                       "offset": current}, 409)
            self._body_read = True
            left = length
            with open(upload_path(upload_id), "ab") as f:
                while left > 0:
                    block = self.rfile.read(min(256 * 1024, left))
                    if not block:
                        break
                    f.write(block)
                    left -= len(block)
            return self.send_json({"offset": current + length - left})

        m = re.match(r"^/api/upload/([0-9a-f]+)/complete$", path)
        if m and method == "POST":
            upload_id = m.group(1)
            if not os.path.exists(upload_meta_path(upload_id)):
                return self.send_json({"error": "unknown upload"}, 404)
            with open(upload_meta_path(upload_id), encoding="utf-8") as f:
                mta = json.load(f)
            if mta.get("owner", self._user) != self._user \
                    and not self.is_admin:
                return self.send_json({"error": "unknown upload"}, 404)
            if not self.folder_write_ok(mta["folder"]):
                return self.send_json({"error": "超出可写范围"}, 403)
            actual = os.path.getsize(upload_path(upload_id))
            if actual != mta["size"]:
                return self.send_json({"error": "size mismatch",
                                       "expected": mta["size"],
                                       "actual": actual}, 400)
            dup = find_duplicate(mta["name"], mta["folder"], mta["size"])
            if dup:  # 上传期间出现了重复，丢弃本次
                os.remove(upload_path(upload_id))
                os.remove(upload_meta_path(upload_id))
                return self.send_json({"status": "skipped",
                                       "reason": "duplicate",
                                       "file": public_rec(dup)})
            file_id = uuid.uuid4().hex
            os.replace(upload_path(upload_id), blob_path(file_id))
            os.remove(upload_meta_path(upload_id))
            rec = {"id": file_id, "name": mta["name"], "folder": mta["folder"],
                   "size": mta["size"], "sha256": sha256_of(blob_path(file_id)),
                   "trashed": False, "created_at": int(time.time()),
                   "updated_at": int(time.time()), "starred": False,
                   "last_opened_at": None, "trashed_at": None}
            META["files"][file_id] = rec
            self.log("上传", rec["name"])
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})

        m = re.match(r"^/api/upload/([0-9a-f]+)$", path)
        if m and method == "DELETE":  # 丢弃未完成上传
            upload_id = m.group(1)
            if os.path.exists(upload_meta_path(upload_id)):
                with open(upload_meta_path(upload_id), encoding="utf-8") as f:
                    mta = json.load(f)
                if mta.get("owner", self._user) != self._user \
                        and not self.is_admin:
                    return self.send_json({"error": "unknown upload"}, 404)
            for p in (upload_path(upload_id), upload_meta_path(upload_id)):
                if os.path.exists(p):
                    os.remove(p)
            return self.send_json({"ok": True})

        if path == "/api/files" and method == "POST":  # 小文件直传（raw body）
            name = os.path.basename(q("name")).strip()
            folder = norm_folder(q("folder"))
            length = self.content_length()
            if length > MAX_DIRECT_BYTES or length > MAX_FILE_BYTES:
                self.read_body(0)
                return self.send_json(
                    {"error": "直传超过上限，请用分片上传"}, 413)
            if not name:
                self.read_body(MAX_DIRECT_BYTES)
                return self.send_json({"error": "name required"}, 400)
            if not self.folder_write_ok(folder):
                self.read_body(MAX_DIRECT_BYTES)
                return self.send_json({"error": "超出可写范围"}, 403)
            if not quota_ok(length):
                self.read_body(MAX_DIRECT_BYTES)
                return self.send_json({"error": "超过总配额"}, 413)
            dup = find_duplicate(name, folder, length)
            if dup:
                self.read_body(MAX_DIRECT_BYTES)
                return self.send_json({"status": "skipped",
                                       "reason": "duplicate",
                                       "file": public_rec(dup)})
            file_id = uuid.uuid4().hex
            digest = hashlib.sha256()
            self._body_read = True
            left = length
            with open(blob_path(file_id), "wb") as f:
                while left > 0:
                    block = self.rfile.read(min(256 * 1024, left))
                    if not block:
                        break
                    f.write(block)
                    digest.update(block)
                    left -= len(block)
            rec = {"id": file_id, "name": name, "folder": folder,
                   "size": length - left,
                   "sha256": digest.hexdigest(),
                   "trashed": False, "created_at": int(time.time()),
                   "updated_at": int(time.time()), "starred": False,
                   "last_opened_at": None, "trashed_at": None}
            META["files"][file_id] = rec
            self.log("上传", rec["name"])
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})

        if path == "/api/text-files" and method == "POST":  # 新建文本文件
            body = self.read_json()
            name = os.path.basename(body.get("name", "")).strip()
            folder = norm_folder(body.get("folder", ""))
            content = body.get("content", "")
            if not name:
                return self.send_json({"error": "name required"}, 400)
            if not self.folder_write_ok(folder):
                return self.send_json({"error": "超出可写范围"}, 403)
            if name_conflict(name, folder):
                return self.send_json(
                    {"error": "同名文件已存在：%s，不静默覆盖" % name}, 409)
            data = content.encode("utf-8")
            if len(data) > MAX_FILE_BYTES or not quota_ok(len(data)):
                return self.send_json({"error": "超过大小上限或总配额"}, 413)
            file_id = uuid.uuid4().hex
            with open(blob_path(file_id), "wb") as f:
                f.write(data)
            now = int(time.time())
            rec = {"id": file_id, "name": name, "folder": folder,
                   "size": len(data),
                   "sha256": hashlib.sha256(data).hexdigest(),
                   "trashed": False, "created_at": now, "updated_at": now,
                   "starred": False, "last_opened_at": None,
                   "trashed_at": None}
            META["files"][file_id] = rec
            self.log("新建文本", rec["name"])
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})


        if path == "/api/files/batch-rename" and method == "POST":
            # 批量重命名：dry_run 只校验预览（重名标出），正式执行逐个报告。
            # 先全批校验再统一落名，序号平移（如 001->002、002->003）不互相挡；
            # 校验不过的逐个报告失败，其余照常改，不整批回滚。
            body = self.read_json()
            items = body.get("items") or []
            dry = bool(body.get("dry_run"))
            if not isinstance(items, list) or not items or len(items) > 1000:
                return self.send_json({"error": "items 需为 1-1000 项"}, 400)
            ids = [str(it.get("id", "")) for it in items
                   if isinstance(it, dict)]
            if len(ids) != len(items) or len(set(ids)) != len(ids):
                return self.send_json({"error": "items 含重复或无效 id"}, 400)
            batch_ids = set(ids)
            targets = {}
            for it in items:
                rec = META["files"].get(str(it.get("id", "")))
                if rec and not rec["trashed"]:
                    key = (rec["folder"],
                           os.path.basename(str(it.get("name", ""))).strip())
                    targets.setdefault(key, []).append(rec["id"])
            results, plan = [], []
            for it in items:
                fid = str(it.get("id", ""))
                new_name = os.path.basename(str(it.get("name", ""))).strip()
                rec = META["files"].get(fid)
                old_name = rec["name"] if rec else ""
                err = None
                if not rec or not self.rec_ok(rec):
                    err = "文件不存在或无权访问"
                elif rec["trashed"]:
                    err = "文件在回收站，不能重命名"
                elif not self.rec_write_ok(rec):
                    err = "该文件夹为只读共享，不能修改"
                elif not new_name or new_name in (".", ".."):
                    err = "新文件名为空"
                elif len(targets.get((rec["folder"], new_name), [])) > 1:
                    err = "预览内重名：%s" % new_name
                else:
                    # 与批外已有文件重名才算冲突；批内文件改走后腾出的名字可用
                    for other in META["files"].values():
                        if (not other["trashed"]
                                and other["folder"] == rec["folder"]
                                and other["name"] == new_name
                                and other["id"] not in batch_ids):
                            err = "同名文件已存在：%s" % new_name
                            break
                results.append({"id": fid, "old_name": old_name,
                                "new_name": new_name, "ok": err is None,
                                "error": err})
                if err is None:
                    plan.append((rec, new_name))
            if not dry and plan:
                now = int(time.time())
                for rec, new_name in plan:
                    rec["name"] = new_name
                    rec["updated_at"] = now
                self.log("批量重命名", "成功 %d，失败 %d"
                         % (len(plan), len(results) - len(plan)))
                save_meta()
            return self.send_json({
                "ok": all(r["ok"] for r in results), "dry_run": dry,
                "succeeded": sum(1 for r in results if r["ok"]),
                "failed": sum(1 for r in results if not r["ok"]),
                "results": results})

        if path == "/api/zip" and method == "POST":
            body = self.read_json()
            ids = body.get("ids", [])
            folders = [norm_folder(x) for x in (body.get("folders") or [])]
            folder = norm_folder(body.get("folder", ""))
            recs = []
            if folder:
                if not self.folder_ok(folder):
                    return self.send_json({"error": "超出可访问范围"}, 403)
                recs = [r for r in self.visible_files()
                        if not r["trashed"]
                        and (r["folder"] == folder
                             or r["folder"].startswith(folder + "/"))]
                zip_name = folder.split("/")[-1] + ".zip"
            else:
                for fp in folders:
                    if not self.folder_ok(fp):
                        return self.send_json({"error": "超出可访问范围"}, 403)
                picked = {}
                for i in ids:
                    if i in META["files"] and self.rec_ok(META["files"][i]):
                        picked[i] = META["files"][i]
                for r in self.visible_files():
                    if not r["trashed"] and any(
                            r["folder"] == fp or r["folder"].startswith(fp + "/")
                            for fp in folders):
                        picked[r["id"]] = r
                recs = list(picked.values())
                zip_name = "files.zip"
            self.log("打包下载", zip_name)
            save_meta()
            total = sum(r["size"] for r in recs)
            if total > 512 * 1024 * 1024:
                return self.send_json(
                    {"error": "文件夹超过 512 MB，请分子文件夹打包下载"}, 413)
            return self.send_zip(recs, folder, zip_name)

        m = re.match(r"^/api/files/([0-9a-f]+)(?:/(\w+))?$", path)
        if m:
            file_id, action = m.group(1), m.group(2)
            rec = META["files"].get(file_id)
            if not rec or not self.rec_ok(rec):
                return self.send_json({"error": "no such file"}, 404)
            if action in ("content", "trash", "restore", "rename", "star",
                          "note", "unzip") or (action is None and method == "DELETE"):
                if not self.rec_write_ok(rec):
                    return self.send_json(
                        {"error": "该文件夹为只读共享，不能修改"}, 403)
            if action in ("download", "preview", "text") and method == "GET":
                rec["last_opened_at"] = int(time.time())  # 最近使用
                save_meta()
            if action == "detail" and method == "GET":
                d = public_rec(rec)
                d["type"] = type_of(rec["name"])
                return self.send_json({"file": d})
            if action == "download" and method == "GET":
                self.log("下载", rec["name"])
                save_meta()
                return self.send_file(rec, inline=False)
            if action == "thumb" and method == "GET":
                # 图片缩略图：权限与预览一致（上方 rec_ok 已校验可见范围，
                # 未登录在路由层 401）；SVG 不做缩略图防 XSS
                if ext_of(rec["name"]) not in THUMB_EXTS:
                    return self.send_json(
                        {"error": "该类型没有缩略图"}, 415)
                data, err = make_thumbnail(rec)
                if data is None and err == "no-pillow" \
                        and rec["size"] <= THUMB_ORIGINAL_MAX:
                    return self.send_file(rec, inline=True)
                if data is None:
                    return self.send_json(
                        {"error": "缩略图生成失败"}, 415)
                self.send_response(200)
                self.security_headers(inline_file=True)
                self.send_header("Cache-Control",
                                 "private, max-age=86400")
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(data)))
                self.send_header(
                    "Content-Disposition",
                    "inline; filename*=UTF-8''%s" % quote("thumb.jpg"))
                self.end_headers()
                self.wfile.write(data)
                return
            if action == "preview" and method == "GET":
                return self.send_file(rec, inline=True)
            if action == "preview_ticket" and method == "POST":
                t = secrets.token_urlsafe(24)
                MEDIA_TICKETS[t] = (self._user, file_id,
                                    time.time() + TICKET_TTL)
                return self.send_json({"ok": True, "ticket": t})
            if action == "note" and method == "POST":
                body = self.read_json()
                rec["note"] = str(body.get("note", ""))[:2000]
                tags = body.get("tags", [])
                if isinstance(tags, str):
                    tags = re.split(r"[,，\s]+", tags)
                rec["tags"] = [str(t).strip()[:32] for t in tags
                               if str(t).strip()][:20]
                rec["updated_at"] = int(time.time())
                save_meta()
                return self.send_json({"ok": True, "file": public_rec(rec)})
            if action == "ziplist" and method == "GET":
                if ext_of(rec["name"]) != ".zip":
                    return self.send_json({"error": "只支持 zip 压缩包预览"}, 400)
                try:
                    with zipfile.ZipFile(blob_path(file_id)) as z:
                        entries = [{"name": i.filename, "size": i.file_size,
                                    "compressed": i.compress_size,
                                    "is_dir": i.is_dir()}
                                   for i in z.infolist()[:2000]]
                except zipfile.BadZipFile:
                    return self.send_json({"error": "压缩包损坏或不是 zip"}, 400)
                return self.send_json({"entries": entries,
                                       "count": len(entries)})
            if action == "unzip" and method == "POST":
                if ext_of(rec["name"]) != ".zip":
                    return self.send_json({"error": "只支持 zip 解压"}, 400)
                body = self.read_json()
                dest = norm_folder(body.get("folder", "")) or norm_folder(
                    (rec["folder"] + "/" if rec["folder"] else "")
                    + os.path.splitext(rec["name"])[0])
                if not self.folder_write_ok(dest):
                    return self.send_json({"error": "超出可写范围"}, 403)
                try:
                    zf = zipfile.ZipFile(blob_path(file_id))
                except zipfile.BadZipFile:
                    return self.send_json({"error": "压缩包损坏或不是 zip"}, 400)
                infos = zf.infolist()
                total_out = sum(i.file_size for i in infos)
                total_in = sum(i.compress_size for i in infos) or 1
                if len(infos) > 10000 or total_out > 2 * 1024 ** 3:
                    return self.send_json(
                        {"error": "压缩包条目过多或解压后超过 2 GB"}, 413)
                if total_out > 1024 * 1024 \
                        and total_out / total_in > 100:
                    return self.send_json(
                        {"error": "压缩比异常，拒绝解压"}, 413)
                if not quota_ok(total_out):
                    return self.send_json({"error": "超过总配额"}, 413)
                made, skipped = [], []
                parts = dest.split("/")
                for i in range(1, len(parts) + 1):
                    p = "/".join(parts[:i])
                    if p not in META["folders"]:
                        META["folders"].append(p)
                for info in infos:
                    # 防路径穿越：拒绝绝对路径与 .. 段
                    name = info.filename.replace("\\", "/")
                    segs = [x for x in name.split("/") if x not in ("", ".")]
                    if not segs or ".." in segs or name.startswith("/"):
                        skipped.append(info.filename)
                        continue
                    if info.is_dir():
                        p = norm_folder(dest + "/" + "/".join(segs))
                        if p and p not in META["folders"]:
                            META["folders"].append(p)
                        continue
                    sub = norm_folder(dest + "/" + "/".join(segs[:-1])) \
                        if len(segs) > 1 else dest
                    fname = segs[-1]
                    if info.file_size > MAX_FILE_BYTES:
                        skipped.append(info.filename)
                        continue
                    if find_duplicate(fname, sub, info.file_size):
                        skipped.append(info.filename)
                        continue
                    if name_conflict(fname, sub):
                        stem, ext = os.path.splitext(fname)
                        n = 2
                        while name_conflict("%s (%d)%s" % (stem, n, ext), sub):
                            n += 1
                        fname = "%s (%d)%s" % (stem, n, ext)
                    fid = uuid.uuid4().hex
                    digest = hashlib.sha256()
                    written = 0
                    with zf.open(info) as src, open(blob_path(fid), "wb") as f:
                        while True:
                            block = src.read(256 * 1024)
                            if not block:
                                break
                            written += len(block)
                            if written > info.file_size \
                                    or written > MAX_FILE_BYTES:
                                break
                            f.write(block)
                            digest.update(block)
                    if written != info.file_size:
                        os.remove(blob_path(fid))
                        skipped.append(info.filename)
                        continue
                    now = int(time.time())
                    META["files"][fid] = {
                        "id": fid, "name": fname, "folder": sub,
                        "size": written,
                        "sha256": digest.hexdigest(),
                        "trashed": False, "created_at": now,
                        "updated_at": now, "starred": False,
                        "last_opened_at": None, "trashed_at": None,
                        "note": "", "tags": []}
                    pp = sub.split("/") if sub else []
                    for i in range(1, len(pp) + 1):
                        p = "/".join(pp[:i])
                        if p not in META["folders"]:
                            META["folders"].append(p)
                    made.append(fname)
                self.log("解压", "%s -> %s（%d 个）" % (rec["name"], dest, len(made)))
                save_meta()
                return self.send_json({"ok": True, "folder": dest,
                                       "extracted": len(made),
                                       "skipped": skipped})
            if action == "text" and method == "GET":
                offset = max(0, int(q("offset", "0")))
                limit = min(MAX_TEXT_PAGE, max(1, int(q("limit", str(MAX_TEXT_PAGE)))))
                # 流式解码：只保留目标页，不把整文件读进内存
                import codecs
                page_parts, total_chars, enc = [], 0, "utf-8"
                for enc_try in ("utf-8-sig", "gb18030"):
                    decoder = codecs.getincrementaldecoder(enc_try)()
                    page_parts, total_chars, ok = [], 0, True
                    try:
                        with open(blob_path(file_id), "rb") as f:
                            while True:
                                block = f.read(256 * 1024)
                                chunk = decoder.decode(block, not block)
                                if chunk:
                                    lo = max(0, offset - total_chars)
                                    hi = max(0, offset + limit - total_chars)
                                    if hi > lo:
                                        page_parts.append(chunk[lo:hi])
                                    total_chars += len(chunk)
                                if not block:
                                    break
                    except UnicodeDecodeError:
                        ok = False
                    if ok:
                        enc = enc_try
                        break
                page = "".join(page_parts)
                return self.send_json({
                    "id": file_id, "name": rec["name"], "encoding": enc,
                    "offset": offset, "limit": limit,
                    "total_chars": total_chars, "text": page,
                    "next_offset": offset + len(page)
                    if offset + len(page) < total_chars else None,
                })
            if action == "content" and method == "POST":
                content = self.read_json().get("content", "")
                data = content.encode("utf-8")
                if len(data) > MAX_FILE_BYTES \
                        or not quota_ok(max(0, len(data) - rec["size"])):
                    return self.send_json(
                        {"error": "超过大小上限或总配额"}, 413)
                with open(blob_path(file_id), "wb") as f:
                    f.write(data)
                rec["size"] = len(data)
                rec["sha256"] = hashlib.sha256(data).hexdigest()
                rec["updated_at"] = int(time.time())
                save_meta()
                return self.send_json({"ok": True, "file": public_rec(rec)})
            if action == "trash" and method == "POST":
                rec["trashed"] = True
                rec["trashed_at"] = int(time.time())
                self.log("删除", rec["name"])
                save_meta()
                return self.send_json({"ok": True})
            if action == "restore" and method == "POST":
                # 同名冲突自动改名并报告，不静默覆盖；星标保留
                new_name = restored_name(rec["name"], rec["folder"])
                renamed = new_name != rec["name"]
                rec["name"] = new_name
                rec["trashed"] = False
                rec["trashed_at"] = None
                rec["updated_at"] = int(time.time())
                save_meta()
                return self.send_json({"ok": True, "renamed": renamed,
                                       "file": public_rec(rec)})
            if action == "rename" and method == "POST":
                new_name = os.path.basename(
                    self.read_json().get("name", "")).strip()
                if not new_name:
                    return self.send_json({"error": "name required"}, 400)
                if name_conflict(new_name, rec["folder"], exclude_id=file_id):
                    return self.send_json(
                        {"error": "同名文件已存在：%s，不静默覆盖" % new_name},
                        409)
                warning = None
                if ext_of(new_name) != ext_of(rec["name"]):
                    warning = "扩展名已改变，可能影响预览与去重判断"
                rec["name"] = new_name
                rec["updated_at"] = int(time.time())
                save_meta()
                return self.send_json({"ok": True, "warning": warning,
                                       "file": public_rec(rec)})
            if action == "star" and method == "POST":
                rec["starred"] = bool(self.read_json().get("starred", True))
                save_meta()
                return self.send_json({"ok": True, "file": public_rec(rec)})
            if action == "touch" and method == "POST":
                rec["last_opened_at"] = int(time.time())
                save_meta()
                return self.send_json({"ok": True})
            if action == "copy" and method == "POST":
                folder = norm_folder(self.read_json().get("folder", rec["folder"]))
                if not self.folder_write_ok(folder):
                    return self.send_json({"error": "超出可写范围"}, 403)
                if not quota_ok(rec["size"]):
                    return self.send_json({"error": "超过总配额"}, 413)
                dup = find_duplicate(rec["name"], folder, rec["size"])
                if dup:
                    return self.send_json({"status": "skipped",
                                           "reason": "duplicate",
                                           "file": public_rec(dup)})
                new_id = uuid.uuid4().hex
                shutil.copyfile(blob_path(file_id), blob_path(new_id))
                new_rec = dict(rec, id=new_id, folder=folder,
                               trashed=False, created_at=int(time.time()),
                               updated_at=int(time.time()),
                               last_opened_at=None, trashed_at=None)
                META["files"][new_id] = new_rec
                save_meta()
                return self.send_json({"status": "done",
                                       "file": public_rec(new_rec)})
            if action == "move" and method == "POST":
                dest = norm_folder(self.read_json().get("folder", ""))
                if not self.rec_write_ok(rec) or not self.folder_write_ok(dest):
                    return self.send_json({"error": "超出可写范围"}, 403)
                if name_conflict(rec["name"], dest, exclude_id=file_id):
                    return self.send_json(
                        {"error": "目标已有同名文件：%s，不静默覆盖"
                                  % rec["name"]}, 409)
                old_folder = rec["folder"]
                rec["folder"] = dest
                rec["updated_at"] = int(time.time())
                self.log("移动", "%s：%s -> %s" % (rec["name"], old_folder or "/", dest or "/"))
                save_meta()
                return self.send_json({"ok": True, "file": public_rec(rec),
                                       "from": old_folder})
            if action is None and method == "DELETE":  # 彻底删除
                if os.path.exists(blob_path(file_id)):
                    os.remove(blob_path(file_id))
                self.log("彻底删除", rec["name"])
                del META["files"][file_id]
                save_meta()
                return self.send_json({"ok": True})

        return self.send_json({"error": "not found"}, 404)


UI_HTML = r"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Muse 文件系统</title>
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#f7efe0">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon.svg">
<meta name="mobile-web-app-capable" content="yes">
<style>
:root{--bg:#f7efe0;--card:#fffaf1;--ink:#3a2e28;--mut:#8a7668;--line:#e8dcc8;
--blue:#8e2f3c;--blue2:#c96f4a;--soft:#f6e3d3;--header:rgba(255,250,241,.85);
--markbg:#ffdf7e;--markink:#3d3200;--shadow:0 4px 20px rgba(80,70,50,.10),0 1px 3px rgba(80,70,50,.08);--menu:#fffdf8;--menu-ink:#2b2b2e;--menu-mut:#6e6a5e;--menu-line:#cbbfa3;--menu-hover:#f1e9d8;--menu-field:#f3ecdc;--menu-shadow:0 18px 48px rgba(80,70,50,.26),0 3px 10px rgba(80,70,50,.16);--danger:#b42318;--danger-bg:#f9e9e6;--danger-solid:#b42318;}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#1c1c1e;--card:#2c2c2e;--ink:#f5f5f7;
--mut:#98989f;--line:#3a3a3c;--soft:#1c3557;--header:rgba(28,28,30,.82);--markbg:#7a5c00;--markink:#fff3c4;--shadow:0 6px 24px rgba(0,0,0,.45);--menu:#2e3542;--menu-ink:#f2f4f8;--menu-mut:#aeb6c4;--menu-line:#49536a;--menu-hover:#3b4457;--menu-field:#242b37;--menu-shadow:0 20px 52px rgba(0,0,0,.55),0 3px 12px rgba(0,0,0,.40);--danger:#f0988d;--danger-bg:#463036;--danger-solid:#c2504a;}}
:root[data-theme="dark"]{--bg:#1c1c1e;--card:#2c2c2e;--ink:#f5f5f7;
--mut:#98989f;--line:#3a3a3c;--soft:#1c3557;--header:rgba(28,28,30,.82);--markbg:#7a5c00;--markink:#fff3c4;--shadow:0 6px 24px rgba(0,0,0,.45);--menu:#2e3542;--menu-ink:#f2f4f8;--menu-mut:#aeb6c4;--menu-line:#49536a;--menu-hover:#3b4457;--menu-field:#242b37;--menu-shadow:0 20px 52px rgba(0,0,0,.55),0 3px 12px rgba(0,0,0,.40);--danger:#f0988d;--danger-bg:#463036;--danger-solid:#c2504a;}
/* 顶部整体菜单向中间靠拢：与下方内容区同宽对齐（main 1020-左右内边距=988），
   标题/账号按钮、筛选+搜索、导航在该窄栏内居中成簇、边缘与下方对齐 */
.toprow,.navrow{max-width:988px;margin-left:auto;margin-right:auto}
/* 顶部三行定版（截图）：三行与下方内容区同宽（988）两端对齐、左右齐边：
   ①标题靠左、日夜（浅色/深色）+设置靠右 ②我的文件下拉（最近/星标/回收站/存储）+类型下拉（全部/文档/图片/视频/音乐/压缩包/其他）靠左、搜索框居中、大小/时间靠右
   ③根目录/已用靠左、传输+「排序」按钮（点开完整菜单）+列表/多选靠右；
   纯「+」为右下角悬浮按钮，右边缘与「设置」对齐 */
.toprow{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
.toprow h1{margin-right:auto}
.toprow::-webkit-scrollbar{display:none}
.toprow button{flex:0 0 auto;white-space:nowrap}
/* 设置下拉：分享管理/操作日志/账号设置/退出登录合并一个按钮（fixed 定位避开顶行横滑裁剪） */
.settingswrap{position:relative;flex:0 0 auto}
#settingsmenu{position:fixed;z-index:18;width:196px;max-width:calc(100vw - 16px);display:none;background:var(--menu);color:var(--menu-ink);
border:1px solid var(--menu-line);border-radius:14px;box-shadow:var(--menu-shadow);padding:6px}
#settingsmenu.open{display:block}
#settingsmenu button{display:block;width:100%;text-align:left;border:0;border-radius:9px;background:transparent;
color:var(--menu-ink);padding:10px 12px;font-size:14px;box-shadow:none}
#settingsmenu button:hover{background:var(--menu-hover)}
#settingsmenu #logoutbtn{color:var(--danger)}
/* 第二行合并下拉：我的文件（含最近/星标/回收站/存储）、类型（含文档/图片/视频/音乐/压缩包/其他） */
.topdrop{position:relative;flex:0 0 auto}
.topmenu{position:fixed;z-index:18;width:196px;max-width:calc(100vw - 16px);display:none;background:var(--menu);color:var(--menu-ink);
border:1px solid var(--menu-line);border-radius:14px;box-shadow:var(--menu-shadow);padding:6px}
.topmenu.open{display:block}
.topmenu button{display:block;width:100%;text-align:left;border:0;border-radius:9px;background:transparent;
color:var(--menu-ink);padding:10px 12px;font-size:14px;box-shadow:none}
.topmenu button:hover{background:var(--menu-hover)}
.topmenu button.on{background:var(--soft);color:var(--blue);font-weight:600}
.topmenu button.on::after{content:" ✓";float:right}
/* 纯「+」右下角圆形悬浮按钮（谷歌云盘式）：上传文件/上传整个文件夹/新建文件夹/新建文本文件合并一个按钮，
   位置向中心收：右边缘与顶部「设置」对齐（内容区 988 右边缘=中心+494，窄屏贴 16px），
   菜单向上展开；z-index 低于登录页，登录前不露出 */
.newwrap{position:fixed;right:max(16px,calc(50% - 494px));bottom:calc(24px + env(safe-area-inset-bottom));z-index:15}
#newbtn{display:flex;align-items:center;justify-content:center;width:56px;height:56px;padding:0;border-radius:50%;border:0;color:#fff;
background:linear-gradient(135deg,#d98a5f,#c96f4a);box-shadow:0 8px 24px rgba(37,99,235,.40)}
#newbtn .plus{font-size:32px;line-height:1;font-weight:300}
#newmenu{position:fixed;z-index:18;width:238px;max-width:calc(100vw - 16px);display:none;background:var(--menu);color:var(--menu-ink);
border:1px solid var(--menu-line);border-radius:16px;box-shadow:var(--menu-shadow);padding:6px}
#newmenu.open{display:block}
#newmenu button{display:flex;align-items:center;gap:11px;width:100%;text-align:left;border:0;border-radius:10px;
background:transparent;color:var(--menu-ink);padding:11px 12px;font-size:14.5px;box-shadow:none;white-space:nowrap}
#newmenu button:hover{background:var(--menu-hover)}
#newmenu .nic{flex:none;width:22px;text-align:center;font-size:16px}
#newmenu .nsep{height:1px;background:var(--menu-line);opacity:.55;margin:5px 10px}
.toprow h1{margin:0 auto 0 0;flex:none}
.toprow button{border-radius:999px;padding:7px 14px;font-size:14px;background:var(--menu);border:1px solid var(--menu-line);color:var(--menu-ink);box-shadow:0 2px 8px rgba(80,70,50,.08)}
.toprow button:hover{background:var(--menu-hover)}
dialog label{display:block;margin:10px 0;font-size:14px}
dialog input{width:100%;padding:10px 12px;margin-top:5px;border:1px solid var(--menu-line);
border-radius:10px;background:var(--menu-field);color:var(--menu-ink)}
*{box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Microsoft YaHei",system-ui,sans-serif;
margin:0;background:var(--bg);color:var(--ink)}
header{padding:12px 16px 10px;background:var(--header);border-bottom:1px solid var(--line);
position:sticky;top:0;z-index:4;backdrop-filter:saturate(160%) blur(18px);-webkit-backdrop-filter:saturate(160%) blur(18px)}
h1{font-size:19px;margin:0 0 12px;letter-spacing:.02em}
/* 第二行：我的文件/类型下拉靠左、拉长搜索+大小/时间靠右，两端与内容区齐边，窄屏单行横滑 */
.navrow{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
.navleft{justify-self:start}
#search{justify-self:center}
#searchfilters{justify-self:end}
.navrow::-webkit-scrollbar{display:none}
.navrow nav{flex:0 0 auto;margin:0}
.navleft{display:flex;align-items:center;gap:8px;flex:0 0 auto}
.navrow .topdrop>button{border-radius:999px;padding:7px 14px;font-size:14px;background:var(--menu);border:1px solid var(--menu-line);color:var(--menu-ink);box-shadow:0 2px 8px rgba(80,70,50,.08);white-space:nowrap}
.navrow .topdrop>button:hover{background:var(--menu-hover)}
#searchfilters{display:flex;align-items:center;gap:6px;flex:0 0 auto;flex-wrap:nowrap;justify-self:end}
#searchfilters label{flex:0 0 auto;white-space:nowrap}
#searchfilters select{width:84px;border:1px solid var(--menu-line);border-radius:10px;padding:5px 4px;background:var(--menu);color:var(--menu-ink)}
#search{flex:0 1 320px;width:min(320px,36vw);min-width:160px;padding:7px 12px;border:1px solid var(--line);border-radius:999px;
font-size:14px;background:var(--card);color:var(--ink);box-shadow:var(--shadow);outline:none}
#search:focus{border-color:var(--blue2)}
nav{display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;align-items:center;justify-content:safe center;margin-top:0;padding-bottom:2px}
nav::-webkit-scrollbar{display:none}
nav button{flex:0 0 auto;border:1px solid transparent;border-radius:999px;background:transparent;
color:var(--ink);padding:6px 12px;cursor:pointer;font-size:14px;white-space:nowrap}
nav button.on{background:var(--soft);color:var(--blue);font-weight:600}
nav .acts{display:flex;gap:6px;flex-wrap:nowrap;align-items:center;justify-content:center;margin-left:4px}
nav button.act{border:1px solid var(--menu-line);background:var(--menu);color:var(--menu-ink);padding:6px 12px;box-shadow:0 2px 8px rgba(80,70,50,.08)}
nav button.act:hover{background:var(--menu-hover);border-color:var(--menu-line);color:var(--menu-ink)}
nav button.act.primary{background:linear-gradient(135deg,#d98a5f,#c96f4a);
color:#fff;border:0;font-weight:600;box-shadow:0 4px 14px rgba(37,99,235,.35)}
@media (max-width:640px){nav{gap:6px}nav button{padding:6px 11px;font-size:13px}
nav .acts{margin-left:0;gap:6px}nav button.act{padding:6px 11px}}
button{border:1px solid var(--line);border-radius:10px;background:var(--card);
color:var(--ink);padding:6px 12px;cursor:pointer}
button:hover{border-color:var(--blue2)}
main{max-width:1020px;margin:0 auto;padding:16px 16px 120px}
.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0}
/* 第三行：与下方内容区同宽两端齐边——左根目录/已用、右传输+「排序」按钮（点开完整菜单）+列表/多选 */
#transferbtn,#sortbtn{flex:0 0 auto;height:30px;padding:3px 12px;white-space:nowrap;border-radius:999px}
#transferbtn.on{background:var(--soft);color:var(--blue);font-weight:600;border-color:var(--blue2)}
main>.toolbar{display:grid;grid-template-columns:1fr auto;align-items:center;gap:6px;margin:8px 0 10px;padding-bottom:2px}
.toolleft{display:flex;align-items:center;gap:8px;min-width:0;justify-self:start}
.toolright{display:flex;align-items:center;gap:6px;justify-self:end}
#cap{white-space:nowrap}
#crumbs{white-space:nowrap}
.toolbar select{border:1px solid var(--menu-line);border-radius:10px;padding:5px 5px;
background:var(--menu);color:var(--menu-ink);box-shadow:0 2px 8px rgba(80,70,50,.08)}
select option{background:var(--menu);color:var(--menu-ink)}
#filters{display:flex;gap:6px;flex-wrap:nowrap;justify-content:center;margin:0}
#ttabs{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:4px 0 12px}
#filters button{border-radius:999px;padding:5px 9px;font-size:13px;white-space:nowrap}
#ttabs button{border-radius:999px;padding:5px 11px;font-size:13px;white-space:nowrap}
#filters button.on,#ttabs button.on{background:var(--blue);color:#fff;border-color:var(--blue);font-weight:600}
#ttabs .cnt{display:inline-block;min-width:18px;padding:0 5px;margin-left:6px;border-radius:999px;background:var(--soft);color:var(--mut);font-size:11px;line-height:18px;text-align:center}
#ttabs button.on .cnt{background:rgba(255,255,255,.25);color:#fff}
table{width:100%;border-collapse:separate;border-spacing:0;background:var(--card);
border-radius:22px;overflow:hidden;box-shadow:var(--shadow)}
td,th{padding:11px 14px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}
tbody tr:hover{background:var(--soft)}
.name{overflow-wrap:anywhere}
.mut{color:var(--mut);font-size:12px}
.tile{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;
border-radius:10px;color:#fff;font-size:11px;font-weight:700;vertical-align:middle;
margin-right:10px;flex:none}
.tile.folder{background:linear-gradient(135deg,#fbbf24,#f59e0b);font-size:17px}
progress{width:160px;vertical-align:middle;accent-color:var(--blue)}
a{color:var(--blue);text-decoration:none;cursor:pointer}
/* 网格：电脑版一行 5 个，手机版（≤640px）自适应列数 */
.grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px}
.card{position:relative;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:16px;
font-size:14px;box-shadow:var(--shadow);overflow-wrap:break-word;
transition:transform .15s ease,box-shadow .15s ease}
.card .tile{display:flex;margin:0 0 8px}
/* 图片缩略图：列表小图、网格大图，加载前/失败时显示原图标瓷砖 */
.tile.thumb{overflow:hidden;background:var(--soft);padding:0;width:44px;height:44px}
.tile.thumb img{width:100%;height:100%;object-fit:cover;display:block}
.thumbbig{width:100%;height:130px;border-radius:16px;overflow:hidden;
background:var(--soft);display:flex;align-items:center;justify-content:center;
margin:0 0 8px;color:#fff;font-size:13px;font-weight:700}
.thumbbig img{width:100%;height:100%;object-fit:cover;display:block}
.card .name{display:block;padding-right:36px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card .mut{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;word-break:normal;line-height:1.5}
.cardmenu{position:absolute;top:8px;right:8px;width:36px;height:36px;padding:0;
border-radius:50%;font-size:18px;line-height:1;display:flex;align-items:center;justify-content:center}
/* 批量重命名预览：旧名→新名，可上下移动排序，重名标红 */
.brrow{display:flex;align-items:center;gap:8px;padding:7px 8px;border-bottom:1px solid var(--menu-line);font-size:13px}
.brrow .old{flex:1;min-width:0;overflow-wrap:anywhere;color:var(--menu-mut)}
.brrow .new{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:600}
.brrow.dup{background:var(--danger-bg)}
.brrow.dup .new{color:var(--danger)}
.brrow button{flex:none;padding:3px 9px;border-radius:8px}
.brrow[draggable="true"]{cursor:grab}
.brrow .drag{flex:none;cursor:grab;font-size:17px;color:var(--menu-mut);padding:2px 4px;touch-action:none}
.brrow button{white-space:nowrap}
.brmodes{display:flex;gap:6px;background:var(--menu-field);border:1px solid var(--menu-line);border-radius:999px;padding:4px;margin-bottom:12px}
.brmodes button{flex:1;border:0;border-radius:999px;padding:8px 4px;background:transparent}
.brmodes button.on{background:var(--menu);font-weight:700;box-shadow:var(--shadow)}
#brconfirm:disabled{opacity:.45;cursor:not-allowed}
[data-file],[data-folder]{cursor:pointer}
.sel,.selfolder{width:18px;height:18px;accent-color:var(--blue);cursor:pointer}
/* 多选模式开关：默认不显示复选框、点击打开；点「多选」后才显示复选框、点击选择 */
body:not(.selectmode) .sel,body:not(.selectmode) .selfolder,body:not(.selectmode) .checkcol{display:none}
#selecttoggle{flex:0 0 auto;height:30px;padding:3px 10px}
#selecttoggle.on{background:var(--blue);color:#fff;border-color:var(--blue);font-weight:600}
.card:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgba(31,58,104,.16)}
#batch{position:fixed;left:50%;transform:translateX(-50%);bottom:20px;background:var(--menu);
color:var(--menu-ink);border:1px solid var(--menu-line);border-radius:999px;padding:9px 18px;
display:none;gap:10px;align-items:center;z-index:6;box-shadow:var(--menu-shadow)}
/* 拖拽上传：平时隐藏不占位，拖文件进窗口才全屏浮层提示松手上传 */
#drop{position:fixed;inset:0;z-index:19;display:none;align-items:center;justify-content:center;
padding:24px;background:rgba(18,28,45,.45);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);
pointer-events:none}
#drop.over{display:flex}
#drop .dropbox{border:3px dashed var(--blue);border-radius:24px;padding:48px 36px;text-align:center;
background:var(--menu);color:var(--menu-ink);font-size:22px;font-weight:700;box-shadow:var(--menu-shadow);max-width:min(560px,90vw)}
#drop .dropbox small{display:block;margin-top:10px;font-size:14px;font-weight:400;color:var(--menu-mut)}
dialog{border:1px solid var(--menu-line);border-radius:26px;padding:22px;max-width:90vw;background:var(--menu);
color:var(--menu-ink);box-shadow:var(--menu-shadow);animation:pop .18s ease}
dialog::backdrop{background:rgba(18,28,45,.38);backdrop-filter:blur(6px)}
@keyframes pop{from{transform:scale(.96);opacity:0}to{transform:scale(1);opacity:1}}
#menu button{display:block;width:100%;border:0;text-align:left;padding:12px 10px;
background:transparent;color:var(--menu-ink);font-size:15px;border-radius:10px}
#menu button:hover{background:var(--menu-hover)}
#menu h3{padding-right:36px;word-break:break-all}
#menu button.menuclose{position:absolute;top:10px;right:10px;width:32px;height:32px;padding:0;
text-align:center;font-size:20px;line-height:32px;border-radius:999px;color:var(--menu-mut)}
/* 二级菜单统一柔和配色：弹窗内按钮/下拉/次要文字、批量栏、上传浮动面板同色板，删除项克制红 */
dialog .mut{color:var(--menu-mut)}
dialog button{background:var(--menu-field);border:1px solid var(--menu-line);color:var(--menu-ink)}
dialog button:hover{background:var(--menu-hover);border-color:var(--menu-line)}
dialog select{background:var(--menu-field);border:1px solid var(--menu-line);color:var(--menu-ink)}
#batch button{background:transparent;border:1px solid var(--menu-line);color:var(--menu-ink)}
#batch button:hover{background:var(--menu-hover);border-color:var(--menu-line)}
button.danger,#menu button.danger{color:var(--danger)}
button.danger:hover,#menu button.danger:hover{background:var(--danger-bg);border-color:var(--menu-line)}
#confirmok{background:var(--danger-solid);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600}
#confirmok:hover{background:var(--danger-solid);filter:brightness(1.08)}
.badge{color:var(--blue);font-size:12px}
.empty{text-align:center;color:var(--mut);padding:56px 20px;background:var(--card);
border-radius:22px;box-shadow:var(--shadow)}
.empty .badge2{display:inline-flex;width:72px;height:72px;border-radius:24px;
align-items:center;justify-content:center;font-size:34px;color:#fff;margin-bottom:14px;
background:linear-gradient(135deg,#60a5fa,#2563eb 55%,#7c3aed)}
/* 后台上传浮动面板：左下角可收起，不占界面、不挡操作 */
#queue{position:fixed;left:18px;bottom:20px;z-index:7;font-size:13px;max-width:min(380px,88vw)}
#qpill{display:none;align-items:center;gap:10px;background:var(--menu);color:var(--menu-ink);
border:1px solid var(--menu-line);border-radius:999px;padding:9px 16px;cursor:pointer;
box-shadow:var(--menu-shadow)}
#qpill .bar{width:110px;height:8px;border-radius:99px;background:var(--line);overflow:hidden}
#qpill .bar i{display:block;height:100%;width:0;border-radius:99px;
background:linear-gradient(90deg,var(--blue2),#7c3aed);transition:width .25s}
#qpanel{display:none;background:var(--menu);color:var(--menu-ink);border:1px solid var(--menu-line);
border-radius:18px;box-shadow:var(--menu-shadow);padding:12px 14px;margin-bottom:10px;
max-height:46vh;overflow:auto}
#qpanel.open{display:block}
#qpanel .qhead{display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:8px}
#qitems div{border-top:1px solid var(--menu-line);padding:8px 0;word-break:break-all}
#qpanel button{background:var(--menu-field);border:1px solid var(--menu-line);color:var(--menu-ink)}
#qpanel button:hover{background:var(--menu-hover)}
#toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%) translateY(16px);
background:#1f2733;color:#fff;border-radius:999px;padding:10px 20px;font-size:14px;
opacity:0;pointer-events:none;transition:.25s;z-index:9;box-shadow:var(--shadow)}
#toast.show{opacity:1;transform:translateX(-50%) translateY(0);pointer-events:auto}
#toast button{background:transparent;border:0;color:#93c5fd;font-weight:700;font-size:14px;cursor:pointer}
mark{background:var(--markbg);color:var(--markink);border-radius:3px;padding:0 1px;font-weight:600}
tr.selrow,div.selrow{outline:2px solid var(--blue2);outline-offset:-2px}
.qrbox{background:#fff;padding:10px;border-radius:12px;display:inline-block}
.qrbox svg{display:block}
video,audio{width:100%;max-height:70vh;background:#000;border-radius:16px}
/* 图片整图预览：整张图按屏幕完整显示（宽高都受限、等比缩放），无需拖动/滚动；
   预览框边界贴合图片边框（宽度随图片实际显示宽度收紧，不留两侧空白），点空白处关闭 */
#playerdlg.pvimgmode{width:fit-content;max-width:96vw;padding:14px}
#playerdlg.pvimgmode #playername{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#playerdlg.pvimgmode #pvnav{flex-wrap:wrap;row-gap:6px}
#playerbox img.pvimg{display:block;margin:0 auto;max-width:calc(96vw - 28px);
max-height:calc(100dvh - 235px);width:auto;height:auto;object-fit:contain;border-radius:16px}
/* 图片全屏黑底灯箱：整幅铺满，顶部浮文件名/计数/下载/关闭，两侧中间切张箭头，
   点图显隐界面，双击放大拖动，左右滑切张，下滑/点空白/Esc 关闭；切张箭头左右两侧垂直居中 */
#pvtop{display:flex;align-items:center;gap:12px;margin:0 0 10px}
#playername{font-size:19px;font-weight:700;margin:0;min-width:0;
white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#playerdlg:not(.pvlightbox) #pvcnt2,#playerdlg:not(.pvlightbox) #pvdownload,
#playerdlg:not(.pvlightbox) #pvclose{display:none}
#playerdlg{position:fixed;inset:0;margin:auto;height:fit-content;
width:min(920px,96vw);max-height:96dvh;overflow:auto}
/* 缓冲条与播放进度条合并为一条：灰色=已缓冲，蓝色=已播放/已加载，与底层同宽 */
#pvbar{position:relative;width:100%;height:6px;border-radius:99px;
background:#e5e7eb;overflow:hidden}
#pvbuf,#pvplayed{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:99px;
transition:width .25s}
#pvbuf{background:#9ca3af}
#pvplayed{background:#2563eb}
/* 音频单条：去掉原生 audio 进度条，只剩一条合并条，蓝色=已播放、灰色=已缓冲；
   自带播放/暂停按钮，点条跳转，与底层同宽 */
.pvaudioplayer{display:flex;align-items:center;gap:12px;width:100%}
.pvplaybtn{flex:none;width:48px;height:48px;border-radius:50%;border:0;
background:#2563eb;color:#fff;font-size:19px;line-height:1;cursor:pointer;
display:flex;align-items:center;justify-content:center;padding:0}
.pvplaybtn:hover{background:#1d4ed8}
.pvaudiotime{flex:none;font-size:13px;color:var(--mut,#6e6e73);
font-variant-numeric:tabular-nums;white-space:nowrap}
.pvaudiobar{position:relative;flex:1;min-width:0;height:10px;border-radius:99px;
background:#e5e7eb;overflow:hidden;cursor:pointer}
.pvaudiobar i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:99px;
transition:width .25s}
.pvaudiobar .abuf{background:#9ca3af}
.pvaudiobar .aplayed{background:#2563eb}
/* 音量调节：进度条后静音按钮+滑杆 */
.pvvolwrap{flex:none;display:flex;align-items:center;gap:6px}
.pvvolbtn{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:transparent;
color:var(--mut,#6e6e73);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.pvvolbtn:hover{background:rgba(37,99,235,.12);color:#2563eb}
/* 视频单条：去掉上方合并条与原生控制条，下方只留一条合并条，蓝色=已播放、灰色=已缓冲 */
.pvvideoplayer{position:relative;background:#000;border-radius:12px;overflow:hidden}
.pvvideoplayer video{display:block;width:100%;object-fit:contain}
.pvvideoctrl{position:absolute;left:0;right:0;bottom:0;z-index:3;margin:0;
padding:28px 14px calc(10px + env(safe-area-inset-bottom));
background:linear-gradient(transparent,rgba(0,0,0,.72));transition:opacity .2s}
.pvvideoctrl .pvaudiotime{color:rgba(255,255,255,.88)}
.pvvideoctrl .pvvolbtn,.pvvideoctrl .pvfsbtn{color:rgba(255,255,255,.88)}
.pvvideoctrl .pvaudiobar{background:rgba(255,255,255,.28)}
.pvfsbtn{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:transparent;
color:var(--mut,#6e6e73);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.pvfsbtn:hover{background:rgba(37,99,235,.12);color:#2563eb}
.pvvideoplayer:fullscreen{background:#000;display:flex;flex-direction:column;justify-content:center}
.pvvideoplayer:fullscreen video{max-height:calc(100dvh - 76px)!important}
.pvvideoplayer:fullscreen{border-radius:0}
.pvvideoplayer:fullscreen video{max-height:none!important;height:100%}
input.pvvol{flex:none;width:84px;margin:0;padding:0;border:0;background:transparent;
accent-color:#2563eb;cursor:pointer;height:auto}
@media (max-width:640px){input.pvvol{width:52px}.pvaudioplayer{gap:8px}}
/* 音乐文件信息：进度条最下边一行，与后面的菜单同一行（信息靠左、菜单靠右），不显示文件名 */
.pvaudioinfo{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:10px;
padding-top:10px;border-top:1px solid var(--line,#e8dcc8);
font-size:13px;line-height:1.6;color:var(--mut,#6e6e73);word-break:break-all}
.pvaudioinfo .pvmeta{flex:1;min-width:220px;display:flex;flex-wrap:wrap;column-gap:18px;row-gap:2px}
.pvaudioinfo .pvmenuslot{flex:none;display:flex;gap:10px;align-items:center;margin-left:auto}
.pvaudioinfo #pvfoot{margin:0}
@media (max-width:640px){.pvaudioinfo .pvmeta{min-width:160px}}
#pvbar.indet #pvbuf{width:100%;animation:pvpulse 1.1s ease-in-out infinite}
@keyframes pvpulse{50%{opacity:.12}}
#playerbox{width:100%}
#playerbox audio,#playerbox video{display:block;width:100%}
#playerbox audio{height:54px;background:transparent;border-radius:12px}
#playerdlg.pvaudio #pvbar,#playerdlg.pvvideo #pvbar{display:none!important}
#pvnav{display:none;gap:10px;justify-content:space-between;align-items:center;margin-top:10px}
#pvfoot{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}
#playerdlg.pvlightbox{position:fixed!important;inset:0!important;margin:0!important;
width:100dvw!important;height:100dvh!important;max-width:none!important;
max-height:none!important;padding:0!important;background:#000;color:#fff;border:0;
border-radius:0;overflow:hidden!important}
#playerdlg.pvlightbox::backdrop{background:#000}
#playerdlg.pvlightbox #pvtop{position:absolute;top:0;left:0;right:0;z-index:3;
display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top)) 16px 22px;
background:linear-gradient(rgba(0,0,0,.65),transparent);transition:opacity .2s}
#playerdlg.pvlightbox #playername{font-size:15px;font-weight:600;white-space:nowrap;
overflow:hidden;text-overflow:ellipsis;min-width:0}
#playerdlg.pvlightbox #pvcnt2{color:rgba(255,255,255,.75);font-size:13px;flex:none}
#playerdlg.pvlightbox #pvtop button{flex:none;background:rgba(255,255,255,.14);color:#fff;
border:0;border-radius:999px;padding:8px 16px;font-size:14px;cursor:pointer}
#playerdlg.pvlightbox #pvtop button:hover{background:rgba(255,255,255,.28)}
#playerdlg.pvlightbox #playerbox{position:absolute;inset:0;display:flex;
align-items:center;justify-content:center;overflow:hidden;touch-action:none}
#playerdlg.pvlightbox #playerbox img.pvimg{width:100%;height:100%;
max-width:100dvw;max-height:100dvh;object-fit:contain;object-position:center;
border-radius:0;margin:0;
transform-origin:center center;will-change:transform;user-select:none;-webkit-user-drag:none}
#playerdlg.pvlightbox #pvbar{position:absolute;top:0;left:0;right:0;z-index:4;width:100%;height:3px;border-radius:0;background:rgba(255,255,255,.22)}
#playerdlg.pvlightbox #pvnote{position:absolute;top:calc(52px + env(safe-area-inset-top));
left:0;right:0;z-index:3;text-align:center;color:rgba(255,255,255,.8);margin:0;
pointer-events:none;text-shadow:0 1px 4px #000}
#playerdlg.pvlightbox #pvnav{position:absolute;left:0;right:0;z-index:3;margin:0!important;
top:50%;transform:translateY(-50%);padding:0 18px;pointer-events:none;
transition:opacity .2s}
#playerdlg.pvlightbox #pvnav button{pointer-events:auto;width:52px;height:52px;
border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;
font-size:26px;line-height:1;cursor:pointer}
#playerdlg.pvlightbox #pvnav button:hover{background:rgba(255,255,255,.3)}
#playerdlg.pvlightbox #pvnav button:disabled{opacity:.25;cursor:default}
#playerdlg.pvlightbox #pvnav #pvcnt{display:none}
#playerdlg.pvlightbox #pvfoot{display:none;margin:0}
#playerdlg.pvlightbox.pvfailed #pvfoot{position:absolute;left:0;right:0;z-index:3;
display:flex;bottom:calc(84px + env(safe-area-inset-bottom));justify-content:center}
#playerdlg.pvlightbox.ui-hidden #pvtop,#playerdlg.pvlightbox.ui-hidden #pvnav{
opacity:0;pointer-events:none}
#playerdlg.pvlightbox.ui-hidden #pvnav button{pointer-events:none}
/* 视频灯箱：全屏黑底整幅显示，顶部浮文件名/下载/关闭，底部浮单条蓝色进度+控制，点视频显隐界面 */
#playerdlg.pvlightbox.pvvideo #playerbox{align-items:stretch;touch-action:auto}
#playerdlg.pvlightbox.pvvideo .pvvideoplayer{position:absolute;inset:0;border-radius:0}
#playerdlg.pvlightbox.pvvideo .pvvideoplayer video{width:100%;height:100%;
max-height:none!important;border-radius:0!important;object-fit:contain;background:#000}
#playerdlg.pvlightbox.ui-hidden .pvvideoctrl{opacity:0;pointer-events:none}
/* 独立登录页：主视觉图 + 登录表单，未登录时整页显示 */
#loginpage{position:fixed;inset:0;z-index:20;display:none;background:var(--bg);overflow:auto}
#loginpage.show{display:block}
.loginwrap{min-height:100%;display:grid;grid-template-columns:1.15fr 1fr;max-width:1180px;margin:0 auto}
.loginhero{padding:56px 48px;display:flex;flex-direction:column;justify-content:center;gap:18px;
background:linear-gradient(150deg,#e9e2d2,#f0ede6 55%,#e3e9f2)}
:root[data-theme="dark"] .loginhero{background:linear-gradient(150deg,#2c2c2e,#1c1c1e 55%,#1c3557)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .loginhero{background:linear-gradient(150deg,#2c2c2e,#1c1c1e 55%,#1c3557)}}
.loginhero h2{font-size:40px;margin:0;letter-spacing:.02em}
.loginhero p{color:var(--mut);font-size:16px;line-height:1.7;margin:0;max-width:440px}
.loginhero svg{width:100%;max-width:520px;height:auto;filter:drop-shadow(0 18px 34px rgba(37,99,235,.25))}
.loginform{display:flex;align-items:center;justify-content:center;padding:40px 28px;position:relative}
.logincard{width:min(380px,100%);background:var(--card);border:1px solid var(--line);
border-radius:28px;box-shadow:var(--shadow);padding:32px 30px}
.logincard h3{margin:0 0 6px;font-size:24px}
.logincard label{display:block;margin:16px 0 0;font-size:14px}
.logincard input{width:100%;padding:12px 14px;margin-top:6px;border:1px solid var(--line);
border-radius:12px;background:var(--card);color:var(--ink);font-size:15px;outline:none}
.logincard input:focus{border-color:var(--blue2);box-shadow:0 0 0 3px var(--soft)}
#loginok{width:100%;margin-top:22px;background:linear-gradient(135deg,#d98a5f,#c96f4a);
color:#fff;border:0;border-radius:12px;padding:13px;font-size:16px;font-weight:600;cursor:pointer;
box-shadow:0 6px 18px rgba(37,99,235,.35)}
#loginerr{color:#dc2626;min-height:18px}
.logintheme{position:absolute;top:18px;right:18px;border-radius:999px;padding:7px 14px;font-size:14px}
@media (max-width:820px){.loginwrap{grid-template-columns:1fr}
.loginhero{padding:36px 24px 8px;align-items:center;text-align:center}
.loginhero h2{font-size:30px}.loginhero svg{max-width:340px}
.loginform{padding:20px 18px 44px}}

.meta-mobile{display:none}
/* 移动端布局：顶部紧凑、导航与操作行单行横滑、首屏至少露出 5 行完整文件 */
@media (max-width:640px){
header{position:static;padding:8px 10px 6px}
.toprow{flex-wrap:nowrap;overflow-x:auto;justify-content:space-between;gap:5px;margin-bottom:5px}
.toprow h1{font-size:15px;white-space:nowrap;flex:none;letter-spacing:0}
.toprow button{flex:0 0 auto;min-width:0;height:28px;padding:0 10px;font-size:0;white-space:nowrap}
.toprow button::after{font-size:12px}
#themebtn::after{content:"日夜"}
#settingsbtn::after{content:"设置"}
#settingsmenu button{font-size:14px;height:auto;padding:10px 12px}
#settingsmenu button::after{content:none}
.navrow .topdrop>button{font-size:12px;height:28px;padding:0 10px}
.navleft{gap:5px}
.topmenu button{font-size:14px;height:auto;padding:10px 12px}
.topmenu button::after{content:none}
.topmenu button.on::after{content:" ✓"}
#search{width:min(150px,100%);min-width:96px;height:34px;padding:6px 12px;font-size:13px;justify-self:center}
.navrow{grid-template-columns:auto minmax(96px,1fr) auto;gap:5px}
#searchfilters{gap:5px}
#searchfilters::-webkit-scrollbar,nav::-webkit-scrollbar,#filters::-webkit-scrollbar,#ttabs::-webkit-scrollbar{display:none}
#searchfilters label{flex:0 0 auto;font-size:12px;white-space:nowrap}
#searchfilters select{width:56px;height:26px;padding:2px 1px;font-size:12px}
nav{flex-wrap:nowrap;overflow-x:visible;justify-content:center;margin-top:0;gap:5px;padding-bottom:2px;scrollbar-width:none}
nav button{flex:0 0 auto;padding:5px 10px;font-size:13px}
nav .acts{display:contents}
nav button.act{flex:0 0 auto;padding:5px 10px;text-align:center}
main{padding:8px 10px calc(104px + env(safe-area-inset-bottom))}
main>.toolbar{gap:4px 6px;margin:2px 0 6px;overflow-x:auto;scrollbar-width:none;grid-template-columns:auto auto;justify-content:space-between}
main>.toolbar::-webkit-scrollbar{display:none}
.toolleft,.toolright{flex-wrap:nowrap}
#crumbs{flex:0 0 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:16px;font-weight:600}
main>.toolbar label.mut{flex:0 0 auto;white-space:nowrap}
main>.toolbar select{height:30px;padding:3px 6px}
#viewtoggle{flex:0 0 auto;height:30px;padding:3px 10px}
#cap{flex:0 0 auto;white-space:nowrap;font-size:11px;line-height:1.3}
#filters{flex-wrap:nowrap;overflow:visible;gap:5px;margin:0}
#ttabs{flex-wrap:nowrap;overflow-x:auto;gap:5px;margin:0 0 6px;padding-bottom:2px;scrollbar-width:none}
#filters button,#ttabs button{flex:0 0 auto;height:28px;padding:4px 11px}
.filetable thead{display:none}
.filetable td{padding:7px 8px}
.filetable td:nth-child(3),.filetable td:nth-child(4){display:none}
.filetable td:first-child{width:30px;padding-right:0}
.filetable td:last-child{width:44px;text-align:right;padding-left:0}
.filetable .name{word-break:normal;overflow-wrap:anywhere}
.meta-mobile{display:block;font-size:11px;line-height:1.3;margin-top:1px}
.filetable .name{font-size:14px;line-height:1.25}
.tile{width:28px;height:28px;margin-right:8px}
.grid{grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.card{padding:12px;overflow-wrap:break-word}
#batch{max-width:94vw;flex-wrap:wrap;justify-content:center;border-radius:18px;bottom:calc(10px + env(safe-area-inset-bottom));padding:8px 12px}
#queue{left:10px;bottom:calc(10px + env(safe-area-inset-bottom))}
.newwrap{right:10px;bottom:calc(16px + env(safe-area-inset-bottom))}
#newbtn{width:52px;height:52px;padding:0}
#toast{bottom:calc(76px + env(safe-area-inset-bottom))}
dialog{max-width:94vw;padding:16px}
}
.treerow{display:flex;align-items:center;gap:6px;padding:7px 8px;border-radius:9px;cursor:pointer;white-space:nowrap}
.treerow:hover{background:var(--menu-hover)}
.treerow.sel{background:var(--blue);color:#fff}
.treerow.dis{opacity:.4;cursor:not-allowed}
.treerow .tog{width:20px;text-align:center;flex:none}
</style></head><body>
<header>
<div class="toprow"><h1>Muse 文件系统</h1>
<button id="themebtn" title="日夜模式切换">🌙 深色</button>
<span class="settingswrap"><button id="settingsbtn" aria-haspopup="menu" aria-expanded="false">⚙ 设置 ▾</button>
<span id="settingsmenu" role="menu">
<button id="sharesbtn" role="menuitem">分享管理</button>
<button id="logsbtn" role="menuitem" style="display:none">操作日志</button>
<button id="accountbtn" role="menuitem">账号设置</button>
<button id="logoutbtn" role="menuitem">退出登录</button>
</span></span></div>
<div class="navrow">
<div class="navleft">
<span class="topdrop"><button id="viewbtn" aria-haspopup="menu" aria-expanded="false">我的文件 ▾</button>
<span id="viewmenu" class="topmenu" role="menu">
<button data-view="list" role="menuitem" class="on">我的文件</button>
<button data-view="recent" role="menuitem">最近使用</button>
<button data-view="starred" role="menuitem">已加星标</button>
<button data-view="trash" role="menuitem">回收站</button>
<button data-view="storage" role="menuitem">存储空间</button>
</span></span>
<span class="topdrop"><button id="typebtn" aria-haspopup="menu" aria-expanded="false">类型 ▾</button>
<span id="typemenu" class="topmenu" role="menu">
<button data-type="all" role="menuitem" class="on">全部</button>
<button data-type="doc" role="menuitem">文档</button>
<button data-type="image" role="menuitem">图片</button>
<button data-type="video" role="menuitem">视频</button>
<button data-type="music" role="menuitem">音乐</button>
<button data-type="zip" role="menuitem">压缩包</button>
<button data-type="other" role="menuitem">其他</button>
</span></span>
</div>
<input id="search" placeholder="搜索文件名/拼音/备注/标签">
<div id="searchfilters">
<label class="mut">大小 <select id="fsize"><option value="">不限</option>
<option value="0-1048576">1 MB 以内</option><option value="1048576-104857600">1-100 MB</option>
<option value="104857600-">100 MB 以上</option></select></label>
<label class="mut">时间 <select id="ftime"><option value="">不限</option>
<option value="1">最近 1 天</option><option value="7">最近 7 天</option>
<option value="30">最近 30 天</option><option value="365">最近 1 年</option></select></label>
</div></div>
</header>
<span class="newwrap"><button id="newbtn" class="act primary" aria-haspopup="menu" aria-expanded="false" aria-label="新建" title="新建"><span class="plus" aria-hidden="true">+</span></button>
<span id="newmenu" role="menu">
<button role="menuitem" onclick="pickFiles()"><span class="nic">⬆</span>上传文件</button>
<button role="menuitem" onclick="pickFolder()"><span class="nic">📂</span>上传整个文件夹</button>
<div class="nsep"></div>
<button role="menuitem" onclick="newFolder()"><span class="nic">📁</span>新建文件夹</button>
<button role="menuitem" onclick="newText()"><span class="nic">📄</span>新建文本文件</button>
</span></span>
<main>
<div class="toolbar">
<div class="toolleft"><span id="crumbs"></span><span class="mut" id="cap"></span></div>
<div class="toolright"><button id="transferbtn">传输</button>
<span class="topdrop"><button id="sortbtn" aria-haspopup="menu" aria-expanded="false">排序 ▾</button>
<span id="sortmenu" class="topmenu" role="menu">
<button data-sort="name" role="menuitem" class="on">名称（升序）</button>
<button data-sort="name_desc" role="menuitem">名称（降序）</button>
<button data-sort="size_asc" role="menuitem">大小（升序）</button>
<button data-sort="size_desc" role="menuitem">大小（降序）</button>
<button data-sort="date_asc" role="menuitem">日期（升序）</button>
<button data-sort="date_desc" role="menuitem">日期（降序）</button>
<button data-sort="type_asc" role="menuitem">类型（升序）</button>
<button data-sort="type_desc" role="menuitem">类型（降序）</button>
</span></span>
<button id="viewtoggle">网格</button>
<button id="selecttoggle" aria-pressed="false">多选</button></div>
</div>
<div id="drop" aria-hidden="true"><div class="dropbox">松手上传<small>文件将上传到当前文件夹，后台进行不影响浏览；重复文件（同名+同扩展名+同大小）自动跳过</small></div></div>
<div id="content"></div>
</main>
<div id="queue">
<div id="qpanel"><div class="qhead"><span>上传队列（后台进行）</span><span style="flex:1"></span>
<button id="qclose">收起</button></div><div id="qitems"></div></div>
<button id="qpill"><span id="qpilltext">上传中</span><span class="bar"><i id="qpillbar"></i></span>
<span id="qpillpct">0%</span></button>
</div>
<div id="toast"></div>
<input id="picker" type="file" multiple hidden>
<input id="dirpicker" type="file" webkitdirectory hidden>
<div id="batch"><span id="batchn"></span>
<button id="batchall" onclick="toggleSelectAll()">全选</button>
<button onclick="zipSelected()">打包下载</button>
<button onclick="batchMove()">移动</button>
<button onclick="batchCopy()">复制</button>
<button onclick="batchStar()">加星标</button>
<button onclick="batchRenameDialog()">批量重命名</button>
<button class="danger" onclick="batchTrash()">删除</button>
<button onclick="setSelectMode(false)">取消</button></div>
<dialog id="detail"></dialog>
<dialog id="confirmdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(380px,90vw)">
<h3 id="confirmtitle">确认删除</h3><p id="confirmmsg"></p>
<div style="display:flex;gap:10px;justify-content:flex-end">
<button id="confirmcancel">取消</button>
<button id="confirmok">删除</button>
</div></dialog>
<dialog id="treedlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(440px,94vw);max-height:86vh">
<h3 id="treetitle">选择目标文件夹</h3>
<div id="treebox" style="overflow:auto;max-height:52vh;border:1px solid var(--menu-line);border-radius:12px;padding:8px;background:var(--menu-field)"></div>
<p class="mut" id="treenote"></p>
<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:10px">
<button id="treecancel">取消</button>
<button id="treeok" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">确认</button>
</div></dialog>

<dialog id="brdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(560px,94vw);max-height:88vh">
<h3>批量重命名（<span id="brcount"></span> 项）</h3>
<div class="brmodes">
<button data-brmode="uniform" class="on" onclick="brSetMode('uniform')">统一命名</button>
<button data-brmode="replace" onclick="brSetMode('replace')">查找替换</button>
<button data-brmode="affix" onclick="brSetMode('affix')">加前缀/后缀</button>
</div>
<div id="br-uniform">
<p class="mut">新名 = 前缀 + 序号（按位数补零）+ 原扩展名。预览里用 ↑上移/↓下移或拖动手柄手动调整位置，序号随顺序重排；重名标红时不能确认。</p>
<div style="display:flex;gap:10px;flex-wrap:wrap">
<label style="flex:2;min-width:140px">前缀<input id="brprefix" placeholder="如 照片-"></label>
<label style="flex:1;min-width:90px">起始序号<input id="brstart" type="number" min="0" step="1" value="1"></label>
<label style="flex:1;min-width:90px">位数<input id="brdigits" type="number" min="1" max="10" step="1" value="3"></label>
</div></div>
<div id="br-replace" style="display:none">
<label>查找<input id="brfind" placeholder="要替换掉的文字"></label>
<label>替换为<input id="brrepl" placeholder="留空表示删除"></label>
<p class="mut">只替换文件名部分，扩展名保持不变。</p></div>
<div id="br-affix" style="display:none">
<div style="display:flex;gap:10px;flex-wrap:wrap">
<label style="flex:1;min-width:140px">加前缀<input id="brpre" placeholder="加在文件名最前面"></label>
<label style="flex:1;min-width:140px">加后缀<input id="brsuf" placeholder="加在扩展名前面"></label>
</div><p class="mut">前缀/后缀只加在文件名部分，扩展名保持不变。</p></div>
<div id="brlist" style="overflow:auto;max-height:44vh;border:1px solid var(--menu-line);border-radius:12px;margin-top:12px;background:var(--menu-field)"></div>
<p class="mut" id="brnote"></p>
<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:10px">
<button id="brcancel">取消</button>
<button id="brconfirm" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">确认重命名</button>
</div></dialog>
<dialog id="menu" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(360px,90vw)"></dialog>
<dialog id="dl" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(420px,92vw)">
<h3 id="dlname">下载</h3><progress id="dlbar" max="100" value="0" style="width:100%"></progress>
<p class="mut" id="dlnote"></p>
<button id="dlpause">暂停</button> <button id="dlcancel">取消</button></dialog>
<section id="loginpage"><div class="loginwrap">
<div class="loginhero"><svg viewBox="0 0 520 340" role="img" aria-label="Muse 文件系统主视觉图">
<defs><linearGradient id="lg1" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#60a5fa"/><stop offset=".55" stop-color="#2563eb"/>
<stop offset="1" stop-color="#7c3aed"/></linearGradient>
<linearGradient id="lg2" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#fbbf24"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs>
<circle cx="110" cy="70" r="46" fill="#bfdbfe" opacity=".7"/>
<circle cx="440" cy="56" r="30" fill="#ddd6fe" opacity=".8"/>
<path d="M150 210a62 62 0 0 1 8-123 84 84 0 0 1 160-22 70 70 0 0 1 64 52 56 56 0 0 1-14 111H168a54 54 0 0 1-18-18z" fill="url(#lg1)"/>
<rect x="118" y="196" width="284" height="104" rx="18" fill="#ffffff" opacity=".96"/>
<path d="M118 214a18 18 0 0 1 18-18h74l22 26h152a18 18 0 0 1 18 18v42a18 18 0 0 1-18 18H136a18 18 0 0 1-18-18z" fill="url(#lg2)"/>
<rect x="150" y="240" width="150" height="14" rx="7" fill="#ffffff" opacity=".85"/>
<rect x="150" y="266" width="96" height="14" rx="7" fill="#ffffff" opacity=".6"/>
<g font-family="system-ui,sans-serif" font-size="15" font-weight="700" text-anchor="middle">
<rect x="58" y="238" width="52" height="64" rx="10" fill="#ef4444"/><text x="84" y="276" fill="#fff">PDF</text>
<rect x="414" y="226" width="52" height="64" rx="10" fill="#ec4899"/><text x="440" y="264" fill="#fff">IMG</text>
<rect x="438" y="120" width="52" height="64" rx="10" fill="#16a34a"/><text x="464" y="158" fill="#fff">XLS</text>
<rect x="34" y="128" width="52" height="64" rx="10" fill="#7c3aed"/><text x="60" y="166" fill="#fff">ZIP</text></g>
<path d="M260 128v54M238 160l22 24 22-24" stroke="#ffffff" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
<h2>Muse 文件系统</h2>
<p>私人云盘：文件上传、预览、打包下载与回收站，部署在自己的服务器上，数据自己掌控。</p></div>
<div class="loginform"><button class="logintheme themebtn2" title="日夜模式切换">🌙 深色</button>
<div class="logincard"><h3>登录</h3><p class="mut">使用账号登录 Muse 文件系统</p>
<label>用户名<input id="loginuser" autocomplete="username" value="admin"></label>
<label>密码<input id="loginpass" type="password" autocomplete="current-password"></label>
<p class="mut" id="loginerr"></p>
<button id="loginok">登录</button></div></div>
</div></section>
<dialog id="sharedlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(420px,92vw)">
<h3 id="sharetitle">外链分享</h3>
<label>有效期<select id="sharedays" style="width:100%;padding:10px 12px;margin-top:5px;border:1px solid var(--menu-line);border-radius:10px;background:var(--menu-field);color:var(--menu-ink)">
<option value="0">永久</option><option value="1">1 天</option>
<option value="7">7 天</option><option value="30">30 天</option></select></label>
<label>提取密码（可空）<input id="sharepwd" placeholder="留空则无需密码"></label>
<label>下载次数限制（0=不限）<input id="sharemax" type="number" min="0" value="0"></label>
<div id="shareresult" style="display:none">
<label>分享链接<input id="sharelink" readonly></label>
<div id="shareqr" style="text-align:center;margin:10px 0"></div>
<p class="mut" id="sharenote"></p></div>
<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">
<button id="sharecancel">关闭</button>
<button id="sharecopy" style="display:none">复制链接</button>
<button id="shareok" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">生成链接</button>
</div></dialog>
<dialog id="sharesdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(560px,94vw);max-height:86vh;overflow:auto">
<h3>分享管理</h3><div id="shareslist"></div>
<div style="display:flex;justify-content:flex-end;margin-top:14px">
<button onclick="document.getElementById('sharesdlg').close()">关闭</button></div></dialog>
<dialog id="playerdlg">
<div id="pvtop"><span id="playername"></span><span id="pvcnt2"></span>
<span style="flex:1"></span><button id="pvdownload" title="下载">⬇ 下载</button>
<button id="pvclose" title="关闭" aria-label="关闭">✕</button></div>
<div id="pvbar" role="progressbar" aria-label="缓冲与播放进度"><i id="pvbuf"></i><i id="pvplayed"></i></div>
<p class="mut" id="pvnote">准备预览…</p><div id="playerbox"></div>
<div id="pvnav"><button id="pvprev" aria-label="上一张">‹</button><span class="mut" id="pvcnt"></span><button id="pvnext" aria-label="下一张">›</button></div>
<div id="pvfoot">
<button id="pvretry" style="display:none">重试</button>
<button id="pvcancel">取消加载</button>
<button onclick="closePlayer()">关闭</button></div></dialog>
<dialog id="editdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(760px,94vw);max-height:90vh">
<h3 id="editname">编辑文本</h3>
<textarea id="editarea" style="width:100%;height:52vh;padding:12px;border:1px solid var(--menu-line);border-radius:12px;background:var(--menu-field);color:var(--menu-ink);font-family:ui-monospace,monospace;font-size:14px;line-height:1.6"></textarea>
<p class="mut" id="editnote"></p>
<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:10px">
<button id="editcancel">取消</button>
<button id="editsave" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">保存（UTF-8）</button>
</div></dialog>
<dialog id="zipdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(560px,94vw);max-height:86vh;overflow:auto">
<h3 id="zipname"></h3><div id="ziplist"></div>
<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">
<button onclick="document.getElementById('zipdlg').close()">关闭</button>
<button id="zipok" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">一键解压</button>
</div></dialog>
<dialog id="notedlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(420px,92vw)">
<h3>备注 / 标签</h3>
<label>备注<input id="noteinput" placeholder="备注文字，可搜索"></label>
<label>标签（逗号分隔）<input id="taginput" placeholder="如 重要, 工作"></label>
<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">
<button onclick="document.getElementById('notedlg').close()">取消</button>
<button id="noteok" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">保存</button>
</div></dialog>
<dialog id="fshdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(460px,94vw);max-height:86vh;overflow:auto">
<h3 id="fshname">共享文件夹</h3>
<label>共享给子账号<select id="fshuser" style="width:100%;padding:10px 12px;margin-top:5px;border:1px solid var(--menu-line);border-radius:10px;background:var(--menu-field);color:var(--menu-ink)"></select></label>
<label>权限<select id="fshmode" style="width:100%;padding:10px 12px;margin-top:5px;border:1px solid var(--menu-line);border-radius:10px;background:var(--menu-field);color:var(--menu-ink)">
<option value="read">只读</option><option value="write">可读写</option></select></label>
<div id="fshlist" style="margin-top:12px"></div>
<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">
<button onclick="document.getElementById('fshdlg').close()">关闭</button>
<button id="fshok" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">共享</button>
</div></dialog>
<dialog id="logsdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(680px,96vw);max-height:88vh;overflow:auto">
<h3>操作日志</h3>
<label class="mut">类型过滤 <select id="logtype"><option value="">全部</option>
<option>登录</option><option>上传</option><option>下载</option><option>删除</option>
<option>移动</option><option>分享</option><option>账号</option><option>子账号</option>
<option>解压</option></select></label>
<div id="logslist" style="margin-top:10px"></div>
<div style="display:flex;justify-content:flex-end;margin-top:14px">
<button onclick="document.getElementById('logsdlg').close()">关闭</button></div></dialog>
<dialog id="accountdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(380px,90vw)">
<h3>账号设置</h3>
<label>用户名<input id="accuser" autocomplete="username"></label>
<label>当前密码<input id="acccur" type="password" autocomplete="current-password"></label>
<label>新密码（至少 6 位）<input id="accnew" type="password" autocomplete="new-password"></label>
<p class="mut">改后旧用户名密码失效，用新凭据登录；密码只存哈希。</p>
<div id="usermgmt" style="display:none;border-top:1px solid var(--line);margin-top:14px;padding-top:10px">
<h4 style="margin:6px 0">子账号管理（管理员）</h4>
<div id="userslist"></div>
<label>新子账号用户名<input id="newuser"></label>
<label>新子账号密码（至少 6 位）<input id="newuserpass" type="password"></label>
<button id="adduser" style="margin-top:10px">创建子账号</button>
<p class="mut">子账号有独立根文件夹，只能看自己的；被共享的文件夹另行可见。</p>
</div>
<div style="display:flex;gap:10px;justify-content:flex-end">
<button id="acclogout" style="margin-right:auto">退出登录</button>
<button id="acccancel">取消</button>
<button id="accok" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">保存</button>
</div></dialog>
<script>
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

</script>
<script>
// 日夜模式：记住选择，未选时跟随系统
const themeBtns = document.querySelectorAll('#themebtn,.themebtn2');
function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t;
  const dark = t ? t === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  themeBtns.forEach(b => b.textContent = dark ? '☀️ 浅色' : '🌙 深色');
}
applyTheme(localStorage.getItem('fs_theme'));
themeBtns.forEach(b => b.onclick = () => {
  const cur = document.documentElement.dataset.theme
    || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = cur === 'dark' ? 'light' : 'dark';
  localStorage.setItem('fs_theme', next); applyTheme(next);
});
let token = localStorage.getItem('fs_token') || '';
async function ensureLogin() {
  if (token) {
    const r = await fetch('/api/account', {headers: {'Authorization': 'Bearer ' + token}});
    if (r.ok) return;
    token = ''; localStorage.removeItem('fs_token');
  }
  const page = document.getElementById('loginpage');
  page.classList.add('show');
  document.getElementById('loginpass').focus();
  await new Promise(resolve => {
    document.getElementById('loginpass').onkeydown = e => {
      if (e.key === 'Enter') document.getElementById('loginok').click(); };
    document.getElementById('loginok').onclick = async () => {
      const r = await fetch('/api/login', {method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username: document.getElementById('loginuser').value.trim(),
          password: document.getElementById('loginpass').value})});
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { document.getElementById('loginerr').textContent = d.error || '登录失败'; return; }
      token = d.token; localStorage.setItem('fs_token', token);
      page.classList.remove('show'); resolve();
    };
  });
}
let folder = '', view = 'list', userRoot = '';  // userRoot=子账号根目录，管理员为 ''
let sort = localStorage.getItem('fs_sort') || 'name';
sort = {time:'date_desc',time_asc:'date_asc',size:'size_desc',type:'type_asc'}[sort] || sort;
let grid = localStorage.getItem('fs_grid') === '1';
let selectMode = false;  // 默认关：点击打开、不显示复选框；点「多选」开：显示复选框、点击选择
function markSort(){ document.querySelectorAll('#sortmenu button').forEach(b =>
  b.classList.toggle('on', b.dataset.sort === sort)); }
markSort();
const H = () => ({'Authorization': 'Bearer ' + token});
async function api(path, opts = {}) {
  opts.headers = Object.assign({}, H(), opts.headers || {});
  const r = await fetch(path, opts);
  if (!r.ok) {
    let msg = 'HTTP ' + r.status;
    try { msg = (await r.clone().json()).error || msg; } catch (e) {}
    if (r.status === 401) localStorage.removeItem('fs_token');
    alert('操作失败：' + msg);  // 显示真实错误，不伪装网络问题
    throw new Error(msg);
  }
  return r;
}
const fmt = n => n < 1024 ? n + '\u00a0B' : n < 1048576 ? (n/1024).toFixed(1) + '\u00a0KB'
  : n < 1073741824 ? (n/1048576).toFixed(1) + '\u00a0MB' : (n/1073741824).toFixed(2) + '\u00a0GB';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when = t => t ? new Date(t * 1000).toLocaleString() : '-';

const VIEW_LABELS = {list:'我的文件',recent:'最近使用',starred:'已加星标',
  trash:'回收站',storage:'存储空间',transfers:'我的文件',search:'搜索结果',type:'我的文件'};  // 传输只在第三行排序前，第二行「我的文件」不含传输、进传输页也不变传输
document.getElementById('viewmenu').addEventListener('click', e => {
  if (e.target.dataset.view) { view = e.target.dataset.view;
    typeFilter = 'all'; renderFilters(); refresh(); }
});
document.getElementById('sortmenu').addEventListener('click', e => {
  if (e.target.dataset.sort) { sort = e.target.dataset.sort;
    localStorage.setItem('fs_sort', sort); markSort(); refresh(); }
});
document.getElementById('transferbtn').addEventListener('click', () => {
  view = 'transfers'; refresh();
});
document.getElementById('viewtoggle').addEventListener('click', () => {
  grid = !grid; localStorage.setItem('fs_grid', grid ? '1' : '0'); refresh();
});
function setSelectMode(on) {
  selectMode = on;
  document.body.classList.toggle('selectmode', on);
  const b = document.getElementById('selecttoggle');
  b.textContent = on ? '取消多选' : '多选';
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  if (!on) clearSel();
}
document.getElementById('selecttoggle').addEventListener('click', () =>
  setSelectMode(!selectMode));
document.getElementById('search').addEventListener('keydown', e => {
  if (e.key === 'Enter') { view = 'search'; refresh(); }
});
['fsize', 'ftime'].forEach(id => document.getElementById(id)
  .addEventListener('change', () => { view = 'search'; refresh(); }));
function confirmBox(title, msg, okLabel) {
  return new Promise(resolve => {
    const dlg = document.getElementById('confirmdlg');
    document.getElementById('confirmtitle').textContent = title;
    document.getElementById('confirmmsg').textContent = msg;
    const ok = document.getElementById('confirmok');
    ok.textContent = okLabel || '删除';
    const done = v => { dlg.close(); ok.onclick = null;
      document.getElementById('confirmcancel').onclick = null;
      dlg.oncancel = null; resolve(v); };
    ok.onclick = () => done(true);
    document.getElementById('confirmcancel').onclick = () => done(false);
    dlg.oncancel = () => done(false);
    dlg.showModal();
  });
}
function toast(msg, undoFn) {
  const t = document.getElementById('toast');
  t.innerHTML = esc(msg) + (undoFn ? ' <button id="undobtn">撤销</button>' : '');
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), undoFn ? 8000 : 3200);
  if (undoFn) document.getElementById('undobtn').onclick = async () => {
    t.classList.remove('show'); await undoFn(); refresh(); };
}
function pickFiles() { document.getElementById('picker').click(); }
function pickFolder() { document.getElementById('dirpicker').click(); }

async function refresh() {
  document.querySelectorAll('#viewmenu button').forEach(b =>
    b.classList.toggle('on', b.dataset.view === view));
  document.getElementById('viewbtn').textContent =
    (VIEW_LABELS[view] || '我的文件') + ' ▾';
  document.getElementById('viewtoggle').textContent = grid ? '列表' : '网格';
  document.getElementById('transferbtn').classList.toggle('on', view === 'transfers');
  crumbs();
  if (view === 'transfers') return showTransfers();
  if (view === 'storage') return showStorage();
  let folders = [], files = [];
  if (view === 'list') {
    const d = await (await api('/api/list?folder=' + encodeURIComponent(folder)
      + '&sort=' + sort)).json();
    folders = d.folder_details; files = d.files;
  } else if (view === 'type') {
    files = (await (await api('/api/by-type?type=' + typeFilter
      + '&sort=' + sort)).json()).files;
  } else if (view === 'search') {
    const q = document.getElementById('search').value;
    let url = '/api/search?q=' + encodeURIComponent(q) + '&sort=' + sort;
    const fs = document.getElementById('fsize').value;
    if (fs) { const [a, b] = fs.split('-');
      if (a) url += '&min_size=' + a; if (b) url += '&max_size=' + b; }
    const ft = document.getElementById('ftime').value;
    if (ft) url += '&after=' + Math.floor(Date.now() / 1000 - ft * 86400);
    files = (await (await api(url)).json()).files;
  } else {
    files = (await (await api('/api/' + view + '?sort=' + sort)).json()).files;
  }
  render(folders, files);
  const cap = document.getElementById('cap');
  const atRoot = view === 'list' && (folder === '' || folder === userRoot);
  if (atRoot) {  // 已用容量/文件数只在根目录显示，进文件夹隐藏
    const c = await (await api('/api/capacity')).json();
    cap.style.display = '';
    cap.textContent = `已用 ${fmt(c.used_bytes)} · ${c.file_count} 个文件`;
  } else {
    cap.style.display = 'none';
    cap.textContent = '';
  }
  updateBatch();
}
let menuFiles = {};
function ops(f, card) { menuFiles[f.id] = f;
  return `<button${card ? ' class="cardmenu"' : ''} aria-label="文件菜单" onclick="fileMenu('${f.id}')">⋮</button>`; }
function showMenu(title, items) {
  const dlg = document.getElementById('menu');
  dlg.innerHTML = `<button class="menuclose" data-i="-1" aria-label="关闭" title="关闭">×</button><h3>${esc(title)}</h3>` + items.map((it, i) =>
    `<button data-i="${i}"${it[0].includes('删除') ? ' class="danger"' : ''}>${esc(it[0])}</button>`).join('')
    + '<button data-i="-1">取消</button>';
  dlg.querySelectorAll('button').forEach(b => b.onclick = () => {
    dlg.close(); const i = +b.dataset.i; if (i >= 0) items[i][1](); });
  dlg.showModal();
}
function fileMenu(id) {
  const f = menuFiles[id];
  if (view === 'trash') return showMenu(f.name,
    [['恢复', () => restoreF(id)], ['彻底删除', () => purge(id)]]);
  // 单文件菜单定版顺序：打开类、备注、外链、编辑（仅文本）、星标、详情、
  // 下载、重命名、复制、移动、删除，取消由 showMenu 末尾统一加。
  const e = extOf(f.name);
  const isMedia = VIDEO_EXTS.includes(e) || AUDIO_EXTS.includes(e)
    || IMAGE_EXTS.includes(e);
  const isText = ['txt','md','markdown','log','csv','tsv','json','xml','html',
    'htm','css','js','ts','py','sh','bash','zsh','java','c','h','cpp','hpp',
    'go','rs','rb','php','yaml','yml','toml','ini','conf','cfg','sql','text']
    .includes(e);
  const items = [
    [isMedia ? '预览/播放' : '打开', () => preview(id)],
    ['备注/标签', () => noteDialog(id, f)],
    ['外链分享', () => shareDialog('file', id, f.name)]];
  if (isText) items.push(['编辑文本', () => editText(id, f.name)]);
  items.push(
    [f.starred ? '取消星标' : '加星标', () => starF(id, f.starred ? 0 : 1)],
    ['详情', () => detail(id)],
    ['下载', () => download(id, f.name)],
    ['重命名', () => renameF(id, f.name)],
    ['复制', () => copyF(id)],
    ['移动', () => moveF(id)],
    ['删除', () => trashFile(id, f.name)]);
  if (e === 'zip')
    items.splice(1, 0, ['查看压缩包/解压', () => zipDialog(id, f.name)]);
  showMenu(f.name, items);
}
function folderMenu(path, name, count) {
  showMenu('文件夹 ' + name, [
    ['打开', () => go(path)], ['打包下载', () => zipFolder(path, name)],
    ['外链分享', () => shareDialog('folder', path, name)],
    ['共享给子账号', () => folderShareDialog(path, name)],
    ['重命名', () => renameFolder(path, name)],
    ['移动', () => moveFolder(path)], ['复制', () => copyFolder(path, name)],
    ['删除', () => deleteFolder(path, name, count)]]);
}
async function deleteFolder(path, name, count) {
  const n = count == null ? '' : `，其中 ${count} 个文件`;
  if (!await confirmBox('删除文件夹',
      `确定删除文件夹「${name}」${n}？文件将移入回收站，可恢复。`,
      '删除')) return;
  const d = await (await api('/api/folders/delete', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({path})})).json();
  if (folder === path || folder.startsWith(path + '/')) folder = '';
  refresh();
  toast('文件夹已移入回收站', async () => {
    await api('/api/folders', {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({path})});
    for (const id of d.trashed_ids || [])
      await api(`/api/files/${id}/restore`, {method: 'POST'});
  });
}
async function renameFolder(path, old) {
  const name = prompt('重命名文件夹', old); if (!name || name === old) return;
  await api('/api/folders/rename', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({from: path, name})});
  refresh();
}
// 在线编辑：分页读全文（每页 20000 字），超过上限拒绝编辑防截断丢数据；
// 保存失败保留内容可重试，取消时有未保存改动先确认。
const EDIT_MAX_CHARS = 1000000;
let editId = null, editOrig = '';
async function editText(id, name) {
  const area = document.getElementById('editarea');
  const note = document.getElementById('editnote');
  document.getElementById('editname').textContent = '编辑文本 · ' + name;
  area.value = ''; area.disabled = true; note.textContent = '正在读取全文…';
  document.getElementById('editdlg').showModal();
  try {
    let offset = 0, text = '', total = 0;
    while (true) {
      const d = await (await api(`/api/files/${id}/text?offset=${offset}&limit=20000`)).json();
      total = d.total_chars;
      if (total > EDIT_MAX_CHARS) {
        note.textContent = `全文 ${total} 字，超过在线编辑上限 ${EDIT_MAX_CHARS} 字，已拒绝编辑以防截断，请下载后编辑。`;
        return;
      }
      text += d.text;
      note.textContent = `已读取 ${text.length} / ${total} 字…`;
      if (d.next_offset === null || d.next_offset === undefined) break;
      offset = d.next_offset;
    }
    editId = id; editOrig = text; area.value = text; area.disabled = false;
    note.textContent = `共 ${total} 字，保存为 UTF-8。`;
    area.focus();
  } catch (e) { note.textContent = '读取失败：' + e.message + '，关闭后可重新打开重试。'; }
}
document.getElementById('editarea').addEventListener('input', () => {
  const n = document.getElementById('editarea').value.length;
  document.getElementById('editnote').textContent =
    `共 ${n} 字${document.getElementById('editarea').value !== editOrig ? ' · 有未保存改动' : ''}，保存为 UTF-8。`;
});
document.getElementById('editcancel').onclick = async () => {
  if (document.getElementById('editarea').value !== editOrig
      && !await confirmBox('放弃改动', '有未保存的改动，确定放弃？', '放弃')) return;
  document.getElementById('editdlg').close();
};
document.getElementById('editsave').onclick = async () => {
  const btn = document.getElementById('editsave');
  const note = document.getElementById('editnote');
  btn.disabled = true; note.textContent = '正在保存…';
  try {
    await api(`/api/files/${editId}/content`, {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({content: document.getElementById('editarea').value})});
    editOrig = document.getElementById('editarea').value;
    document.getElementById('editdlg').close(); toast('已保存'); refresh();
  } catch (e) {
    // 保存失败不关窗、不丢内容，改按钮文案提示可重试
    note.textContent = '保存失败：' + e.message + '，内容还在，可重试保存。';
    btn.textContent = '重试保存';
  } finally { btn.disabled = false; }
};
const VIDEO_EXTS = ['mp4','mov','mkv','webm','avi','m4v','wmv','flv','mpg','mpeg','3gp','rmvb'];
const AUDIO_EXTS = ['mp3','wav','flac','ogg','m4a','aac','wma'];
const DOC_EXTS = ['pdf','doc','docx','txt','md','rtf','odt','xls','xlsx','csv','ods','ppt','pptx','odp','epub'];
const IMAGE_EXTS = ['jpg','jpeg','png','gif','webp','svg','bmp','heic'];
const ZIP_EXTS = ['zip','rar','7z','tar','gz','xz'];
const CODE_EXTS = ['py','js','ts','html','css','json','sh','java','c','cpp','go','rs'];
const TYPE_DEFS = [
  ['all', '全部'], ['doc', '文档'], ['image', '图片'],
  ['video', '视频'], ['music', '音乐'], ['zip', '压缩包'], ['other', '其他']];
let typeFilter = 'all', lastFolders = [], lastFiles = [];
function extOf(name) { const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : ''; }
function classify(name) { const e = extOf(name);
  if (VIDEO_EXTS.includes(e)) return 'video';
  if (AUDIO_EXTS.includes(e)) return 'audio';
  if (IMAGE_EXTS.includes(e)) return 'image';
  if (ZIP_EXTS.includes(e)) return 'zip';
  if (CODE_EXTS.includes(e)) return 'code';
  if (['xls','xlsx','csv','ods'].includes(e)) return 'sheet';
  if (['ppt','pptx','odp'].includes(e)) return 'slide';
  if (DOC_EXTS.includes(e)) return 'doc';
  return 'other'; }
function typeOf(name) { const c = classify(name);
  if (c === 'video') return 'video';
  if (c === 'audio') return 'music';
  if (c === 'doc' || c === 'sheet' || c === 'slide') return 'doc';
  if (c === 'image') return 'image';
  if (c === 'zip') return 'zip';
  return 'other'; }
const TILE = {video:['#dc2626','视频'],audio:['#8b5cf6','音乐'],
  doc:['#ef4444','文档'],sheet:['#22c55e','表格'],slide:['#f97316','演示'],
  image:['#ec4899','图片'],zip:['#eab308','压缩'],
  code:['#16a34a','代码'],other:['#64748b','文件']};
function tile(name) { const t = TILE[classify(name)] || TILE.other;
  const e = extOf(name).slice(0, 4).toUpperCase();
  return `<span class="tile" style="background:${t[0]}">${esc(e || t[1])}</span>`; }
// 图片缩略图：jpg/png/gif/webp/bmp 等显示小图（SVG 不做，防 XSS），
// 带登录头 fetch 后转 blob 显示（令牌不进 URL），懒加载、失败回退原图标
const THUMB_EXTS = ['jpg','jpeg','png','gif','webp','bmp','tif','tiff','avif','ico'];
const thumbCache = new Map();
function isThumb(f) { return f && THUMB_EXTS.includes(extOf(f.name)); }
function thumbTile(f) {
  const t = TILE[classify(f.name)] || TILE.other;
  const e = extOf(f.name).slice(0, 4).toUpperCase();
  return `<span class="tile thumb" data-thumb="${f.id}" data-v="${f.updated_at || 0}-${f.size || 0}" style="background:${t[0]}">${esc(e || t[1])}</span>`;
}
function thumbBig(f) {
  const t = TILE[classify(f.name)] || TILE.other;
  const e = extOf(f.name).slice(0, 4).toUpperCase();
  return `<div class="thumbbig" data-thumb="${f.id}" data-v="${f.updated_at || 0}-${f.size || 0}" style="background:${t[0]}">${esc(e || t[1])}</div>`;
}
async function loadThumb(el) {
  const key = el.dataset.thumb + '?' + el.dataset.v;
  try {
    let url = thumbCache.get(key);
    if (!url) {
      const r = await fetch('/api/files/' + el.dataset.thumb + '/thumb?v=' + el.dataset.v,
        {headers: H()});
      if (!r.ok) return;  // 生成失败/无 Pillow 大图：保留原图标
      url = URL.createObjectURL(await r.blob());
      if (thumbCache.size > 300) thumbCache.clear();
      thumbCache.set(key, url);
    }
    el.innerHTML = '';
    const img = document.createElement('img');
    img.alt = ''; img.loading = 'lazy'; img.src = url;
    img.onerror = () => { el.innerHTML = ''; };
    el.appendChild(img);
  } catch (e) { /* 网络失败保留原图标 */ }
}
const thumbObserver = ('IntersectionObserver' in window)
  ? new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { thumbObserver.unobserve(en.target); loadThumb(en.target); }
    }), {rootMargin: '200px'})
  : null;
function observeThumbs() {
  document.querySelectorAll('[data-thumb]').forEach(el => {
    if (thumbObserver) thumbObserver.observe(el); else loadThumb(el);
  });
}
function renderFilters() {
  const cur = TYPE_DEFS.find(([k]) => k === typeFilter);
  document.getElementById('typebtn').textContent = '类型 ▾';
  document.querySelectorAll('#typemenu button').forEach(b =>
    b.classList.toggle('on', b.dataset.type === typeFilter));
}
document.getElementById('typemenu').addEventListener('click', e => {
  if (!e.target.dataset.type) return;
  typeFilter = e.target.dataset.type; renderFilters();
  // 选具体类型：列出整个云盘（含所有子文件夹）该类型全部文件；
  // 切回「全部」：恢复当前目录列表
  view = typeFilter === 'all' ? 'list' : 'type';
  refresh();
});
function hi(name) { return hiText(name); }
function hiText(text) {
  // 搜索结果高亮：文件名、备注、标签都标出命中词
  if (view !== 'search') return esc(text);
  const q = document.getElementById('search').value.trim();
  if (!q) return esc(text);
  const i = String(text).toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length))
    + '</mark>' + esc(text.slice(i + q.length));
}
function noteLine(f) {
  const bits = [];
  if (f.note) bits.push('备注：' + f.note);
  if (f.tags && f.tags.length) bits.push('标签：' + f.tags.join(' '));
  return bits.length ? '<div class="mut">' + bits.map(hiText).join(' · ') + '</div>' : '';
}
function render(folders, files) {
  lastFolders = folders; lastFiles = files;
  if (typeFilter !== 'all') files = files.filter(f => typeOf(f.name) === typeFilter);
  const el = document.getElementById('content');
  let extra = view === 'trash'
    ? '<div class="toolbar"><button class="danger" onclick="purgeOld()">清理超过 30 天的</button>'
      + '<button class="danger" onclick="emptyTrash()">清空回收站</button></div>' : '';
  if (!folders.length && !files.length) {
    el.innerHTML = extra + (view === 'type'
      ? '<div class="empty"><span class="badge2">☁</span><br>整个云盘里没有这个类型的文件</div>'
      : '<div class="empty"><span class="badge2">☁</span><br>这里是空的<br><span class="mut">点右下角「+」→「上传文件」，上传在后台进行</span></div>');
    return;
  }
  if (grid) {
    el.innerHTML = extra + '<div class="grid">'
      + folders.map(f => `<div class="card" data-folder="${esc(f.path)}" data-fname="${esc(f.name)}" data-fcount="${f.file_count}"><button class="cardmenu" aria-label="文件夹菜单" onclick="folderMenu('${esc(f.path)}','${esc(f.name)}',${f.file_count})">⋮</button><input type="checkbox" class="selfolder" value="${esc(f.path)}" onchange="updateBatch()"><span class="tile folder">📁</span><span class="name" title="${esc(f.name)}">${esc(f.name)}</span>
          <div class="mut">${f.file_count} 个文件 · ${fmt(f.size)}</div></div>`).join('')
      + files.map(f => `<div class="card" data-file="${f.id}"><input type="checkbox" class="sel" value="${f.id}" onchange="updateBatch()">
          ${isThumb(f) ? thumbBig(f) : ''}<div class="name" title="${esc(f.name)}">${isThumb(f) ? '' : tile(f.name)}${f.starred ? '★ ' : ''}${hi(f.name)}</div>
          <div class="mut">${fmt(f.size)} · ${when(f.updated_at)}</div>${(view === 'type' || view === 'search') ? `<div class="mut" title="${esc(f.folder || '根目录')}">📁 ${esc(f.folder || '根目录')}</div>` : ''}${noteLine(f)}${ops(f, true)}</div>`).join('')
      + '</div>';
    observeThumbs();
    return;
  }
  el.innerHTML = extra + `<table class="filetable"><thead><tr>
    <th class="checkcol"><input type="checkbox" onchange="toggleAll(this)"></th>
    <th>名称</th><th>大小</th><th>修改时间</th><th>操作</th></tr></thead><tbody>`
    + folders.map(f => `<tr data-folder="${esc(f.path)}" data-fname="${esc(f.name)}" data-fcount="${f.file_count}"><td class="checkcol"><input type="checkbox" class="selfolder" value="${esc(f.path)}" onchange="updateBatch()"></td><td class="name"><span class="tile folder">📁</span>${esc(f.name)}
        <div class="mut">${f.file_count} 个文件</div><div class="mut meta-mobile">${fmt(f.size)}</div></td><td>${fmt(f.size)}</td><td></td>
        <td><button onclick="folderMenu('${esc(f.path)}','${esc(f.name)}',${f.file_count})">⋮</button></td></tr>`).join('')
    + files.map(f => `<tr data-file="${f.id}"><td class="checkcol"><input type="checkbox" class="sel" value="${f.id}" onchange="updateBatch()"></td>
        <td class="name">${isThumb(f) ? thumbTile(f) : tile(f.name)}${f.starred ? '★ ' : ''}${hi(f.name)}<div class="mut meta-mobile">${fmt(f.size)} · ${when(f.updated_at)}</div><div class="mut">${esc(f.folder || '/')}</div>${noteLine(f)}</td>
        <td>${fmt(f.size)}</td><td class="mut">${when(f.updated_at)}</td><td>${ops(f)}</td></tr>`).join('')
    + '</tbody></table>';
  observeThumbs();
}
async function showStorage() {
  const c = await (await api('/api/capacity')).json();
  const typeOrder = ['文档','图片','视频','音乐','压缩包','其他'];
  const types = typeOrder.filter(t => c.by_type[t] && c.by_type[t].count)
    .map(t => { const v = c.by_type[t];
      return `<tr><td>${esc(t)}</td><td>${v.count}</td><td>${fmt(v.bytes)}</td></tr>`; }).join('');
  const largest = c.largest.map(f =>
    `<tr><td class="name">${esc(f.name)}</td><td>${fmt(f.size)}</td></tr>`).join('');
  document.getElementById('content').innerHTML = `
    <div class="card">已用 ${fmt(c.used_bytes)} · ${c.file_count} 个文件 · 回收站 ${c.trashed_count} 个
    <div class="mut">总配额：自托管取决于磁盘，无固定上限</div></div>
    <h3>按类型占用</h3><table><tr><th>类型</th><th>数量</th><th>大小</th></tr>${types}</table>
    <h3>最大的文件</h3><table>${largest}</table>
    <h3>重复文件清理（经回收站）</h3>
    <p class="mut">重复组 ${c.duplicates.length} 组（同名+同大小）</p>
    <button onclick="dupClean('newest')">删旧留新</button>
    <button onclick="dupClean('oldest')">删新留旧</button>`;
}
async function dupClean(keep) {
  if (!await confirmBox('清理重复文件',
      keep === 'newest' ? '确定删旧留新？多余的重复文件将移入回收站，可恢复。'
                        : '确定删新留旧？多余的重复文件将移入回收站，可恢复。',
      '移入回收站')) return;
  const d = await (await api('/api/duplicates/cleanup', {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({keep})})).json();
  alert('已移入回收站 ' + d.count + ' 个重复文件'); refresh();
}
function crumbs() {
  const parts = folder ? folder.split('/') : [];
  let html = `<a onclick="go('')">根目录</a>`, acc = '';
  for (const p of parts) { acc = acc ? acc + '/' + p : p;
    html += ` / <a onclick="go('${esc(acc)}')">${esc(p)}</a>`; }
  document.getElementById('crumbs').innerHTML = view === 'list' ? html : '';
}
function go(f) { folder = f; view = 'list'; typeFilter = 'all'; renderFilters(); refresh(); }
function selected() { return [...document.querySelectorAll('.sel:checked')].map(x => x.value); }
function selectedFolders() { return [...document.querySelectorAll('.selfolder:checked')].map(x => x.value); }
function allSelBoxes() { return [...document.querySelectorAll('.sel,.selfolder')]; }
function toggleAll(box) { allSelBoxes().forEach(x => x.checked = box.checked); updateBatch(); }
function toggleSelectAll() {
  const boxes = allSelBoxes();
  const target = !boxes.length || boxes.some(x => !x.checked);
  boxes.forEach(x => x.checked = target); updateBatch();
}
function updateBatch() {
  const n = selected().length + selectedFolders().length;
  const bar = document.getElementById('batch');
  bar.style.display = n ? 'flex' : 'none';
  document.getElementById('batchn').textContent = '已选 ' + n + ' 个';
  const boxes = allSelBoxes();
  document.getElementById('batchall').textContent =
    boxes.length && boxes.every(x => x.checked) ? '取消全选' : '全选';
  document.querySelectorAll('[data-file],[data-folder]').forEach(row => {
    const box = row.querySelector('.sel,.selfolder');
    row.classList.toggle('selrow', !!(box && box.checked));
  });
}
function clearSel() { allSelBoxes().forEach(x => x.checked = false); updateBatch(); }
async function batchTrash() {
  const ids = selected(), fpaths = selectedFolders();
  if (!ids.length && !fpaths.length) return;
  const picked = lastFiles.filter(f => ids.includes(f.id));
  const bytes = picked.reduce((a, f) => a + f.size, 0);
  if (view === 'trash') {
    if (!await confirmBox('彻底删除',
        `确定彻底删除选中的 ${ids.length} 个文件（共 ${fmt(bytes)}）？不可恢复。`,
        '彻底删除')) return;
    let ok = 0, fail = [];
    for (const id of ids) { try { await api(`/api/files/${id}`, {method: 'DELETE'}); ok++; }
      catch (e) { fail.push(id); } }
    alert(`彻底删除完成：成功 ${ok}，失败 ${fail.length}`); refresh();
    return;
  }
  if (!await confirmBox('批量删除',
      `确定删除选中的 ${ids.length} 个文件${fpaths.length ? '和 ' + fpaths.length + ' 个文件夹' : ''}（文件共 ${fmt(bytes)}）？将移入回收站，可恢复。`,
      '移入回收站')) return;
  let ok = 0, fail = [];
  for (const p of fpaths) { try { await api('/api/folders/delete', {method: 'POST',
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify({path: p})}); ok++; }
    catch (e) { fail.push(p); } }
  for (const id of ids) { try { await api(`/api/files/${id}/trash`, {method: 'POST'}); ok++; }
    catch (e) { fail.push(id); } }
  refresh();
  toast(`已删除 ${ok} 项` + (fail.length ? `，失败 ${fail.length}` : ''),
    async () => { for (const id of ids)
      await api(`/api/files/${id}/restore`, {method: 'POST'}); });
}
async function batchStar() {
  if (!selected().length) { toast('加星标只对文件，文件夹不能加星标'); return; }
  for (const id of selected())
    await api(`/api/files/${id}/star`, {method: 'POST',
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify({starred: true})});
  refresh();
}
async function newFolder() {
  const name = prompt('文件夹名'); if (!name) return;
  await api('/api/folders', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({path: folder ? folder + '/' + name : name})});
  view = 'list'; refresh();
}
async function newText() {
  const name = prompt('文本文件名（如 笔记.txt）'); if (!name) return;
  const content = prompt('内容（可空）', '') ?? '';
  await api('/api/text-files', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({name, folder, content})});
  view = 'list'; refresh();
}
async function act(id, what) { await api(`/api/files/${id}/${what}`, {method: 'POST'}); refresh(); }
async function trashFile(id, name) {
  if (!await confirmBox('删除文件',
      `确定删除「${name}」？文件将移入回收站，可恢复。`, '移入回收站')) return;
  await api(`/api/files/${id}/trash`, {method: 'POST'}); refresh();
  toast('已移入回收站', async () =>
    api(`/api/files/${id}/restore`, {method: 'POST'}));
}
async function restoreF(id) {
  const d = await (await api(`/api/files/${id}/restore`, {method: 'POST'})).json();
  if (d.renamed) alert('原位置有同名文件，已改名恢复为：' + d.file.name);
  refresh();
}
async function purge(id) {
  const f = menuFiles[id];
  if (!await confirmBox('彻底删除',
      `确定彻底删除「${f ? f.name : id}」？不可恢复。`, '彻底删除')) return;
  await api(`/api/files/${id}`, {method: 'DELETE'}); refresh();
}
async function purgeOld() {
  const cutoff = Date.now() / 1000 - 30 * 86400;
  const old = lastFiles.filter(f => (f.trashed_at || 0) < cutoff);
  const bytes = old.reduce((a, f) => a + f.size, 0);
  if (!await confirmBox('清理超过 30 天的',
      `确定彻底删除回收站里超过 30 天的 ${old.length} 个文件（共 ${fmt(bytes)}）？不可恢复。`,
      '彻底删除')) return;
  const d = await (await api('/api/trash/purge-old', {method: 'POST'})).json();
  alert(`已清理 ${d.count} 个，释放 ${fmt(d.bytes)}`); refresh();
}
async function emptyTrash() {
  const bytes = lastFiles.reduce((a, f) => a + f.size, 0);
  if (!await confirmBox('清空回收站',
      `确定清空回收站？其中 ${lastFiles.length} 个文件（共 ${fmt(bytes)}）将彻底删除，不可恢复。`,
      '清空回收站')) return;
  const d = await (await api('/api/trash/empty', {method: 'POST'})).json();
  alert(`已清空 ${d.count} 个，释放 ${fmt(d.bytes)}`); refresh();
}
async function renameF(id, old) {
  const stem = old.includes('.') ? old.slice(0, old.lastIndexOf('.')) : old;
  const name = prompt('重命名（默认改主文件名，改扩展名会影响预览与去重）', old);
  if (!name || name === old) return;
  const d = await (await api(`/api/files/${id}/rename`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name})})).json();
  if (d.warning) alert(d.warning);
  refresh();
}


// 批量重命名三模式：统一命名/查找替换/加前缀后缀，均保留扩展名；
// 预览旧名→新名，明显上移/下移按钮+拖动手柄手动调整位置，移动后序号重排；
// 重名（预览内或与已有文件）标红并禁止确认；执行逐个报告失败。
let brItems = [], brTimer = null, brDrag = -1, brMode = 'uniform';
function brSplit(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}
function brNewName(f, i) {
  const [stem, ext] = brSplit(f.name);
  if (brMode === 'replace') {
    const find = document.getElementById('brfind').value;
    const repl = document.getElementById('brrepl').value;
    return (find ? stem.split(find).join(repl) : stem) + ext;
  }
  if (brMode === 'affix') {
    return document.getElementById('brpre').value + stem
      + document.getElementById('brsuf').value + ext;
  }
  const prefix = document.getElementById('brprefix').value;
  const start = Math.max(0, parseInt(document.getElementById('brstart').value, 10) || 0);
  const digits = Math.min(10, Math.max(1,
    parseInt(document.getElementById('brdigits').value, 10) || 1));
  return prefix + String(start + i).padStart(digits, '0') + ext;
}
function brSetMode(mode) {
  brMode = mode;
  document.querySelectorAll('[data-brmode]').forEach(b =>
    b.classList.toggle('on', b.dataset.brmode === mode));
  ['uniform', 'replace', 'affix'].forEach(m =>
    document.getElementById('br-' + m).style.display = m === mode ? '' : 'none');
  brCheck();
}
function brPlan() {
  return brItems.map((f, i) => ({id: f.id, name: brNewName(f, i)}));
}
function brRender(dupIds) {
  const plan = brPlan();
  const seen = {}, localDup = new Set();
  brItems.forEach((f, i) => {
    const k = (f.folder || '') + '\n' + plan[i].name;
    if (!plan[i].name || plan[i].name.startsWith('.')) localDup.add(f.id);
    else if (seen[k]) { localDup.add(f.id); localDup.add(seen[k]); }
    else seen[k] = f.id;
  });
  const dup = new Set([...(dupIds || []), ...localDup]);
  document.getElementById('brcount').textContent = brItems.length;
  document.getElementById('brlist').innerHTML = brItems.map((f, i) =>
    `<div class="brrow${dup.has(f.id) ? ' dup' : ''}" draggable="true" data-i="${i}">
      <span class="drag" title="拖动调整位置">⠿</span>
      <span class="old">${esc(f.name)}</span><span>→</span>
      <span class="new">${esc(plan[i].name)}${dup.has(f.id) ? '（重名/无效）' : ''}</span>
      <button onclick="brMove(${i},-1)" ${i === 0 ? 'disabled' : ''}>↑ 上移</button>
      <button onclick="brMove(${i},1)" ${i === brItems.length - 1 ? 'disabled' : ''}>↓ 下移</button>
    </div>`).join('');
  document.querySelectorAll('#brlist .brrow').forEach(row => {
    row.addEventListener('dragstart', () => { brDrag = +row.dataset.i; });
    row.addEventListener('dragover', e => e.preventDefault());
    row.addEventListener('drop', e => {
      e.preventDefault();
      const to = +row.dataset.i;
      if (brDrag < 0 || brDrag === to) return;
      const [it] = brItems.splice(brDrag, 1);
      brItems.splice(to, 0, it); brDrag = -1; brCheck();
    });
  });
  const bad = dup.size > 0;
  document.getElementById('brconfirm').disabled = bad || !brItems.length;
  document.getElementById('brnote').textContent = bad
    ? '有重名或无效新名（标红），调整参数或排序后再确认。'
    : `预览 ${brItems.length} 项，确认后逐个改名，失败会逐个报告。`;
  return bad;
}
async function brCheck() {
  if (brRender()) return;
  clearTimeout(brTimer);
  brTimer = setTimeout(async () => {
    try {
      const d = await (await api('/api/files/batch-rename', {method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({dry_run: true, items: brPlan()})})).json();
      const bad = d.results.filter(r => !r.ok);
      if (bad.length) {
        brRender(bad.map(r => r.id));
        document.getElementById('brnote').textContent =
          '不能确认：' + bad.map(r => `${r.old_name}（${r.error}）`).join('；');
      }
    } catch (e) {
      document.getElementById('brconfirm').disabled = true;
      document.getElementById('brnote').textContent = '重名校验失败：' + e.message;
    }
  }, 250);
}
function brMove(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= brItems.length) return;
  [brItems[i], brItems[j]] = [brItems[j], brItems[i]];
  brCheck();
}
function batchRenameDialog() {
  const ids = selected();
  if (!ids.length) { toast('批量重命名只对文件，先选中文件'); return; }
  if (view === 'trash') { alert('回收站里的文件不能批量重命名'); return; }
  brItems = ids.map(id => lastFiles.find(f => f.id === id)).filter(Boolean);
  if (!brItems.length) return;
  document.getElementById('brdlg').showModal();
  brCheck();
}
['brprefix', 'brstart', 'brdigits', 'brfind', 'brrepl', 'brpre', 'brsuf'].forEach(id =>
  document.getElementById(id).addEventListener('input', brCheck));
document.getElementById('brcancel').onclick = () =>
  document.getElementById('brdlg').close();
document.getElementById('brconfirm').onclick = async () => {
  const btn = document.getElementById('brconfirm');
  btn.disabled = true;
  try {
    const d = await (await api('/api/files/batch-rename', {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({items: brPlan()})})).json();
    document.getElementById('brdlg').close();
    const fails = d.results.filter(r => !r.ok);
    alert(`批量重命名完成：成功 ${d.succeeded} 个，失败 ${d.failed} 个`
      + (fails.length ? '\n失败明细：\n' + fails.map(r =>
          `${r.old_name} → ${r.new_name}：${r.error}`).join('\n') : ''));
    clearSel(); refresh();
  } catch (e) {
    document.getElementById('brnote').textContent = '执行失败：' + e.message;
    btn.disabled = false;
  }
};

// 树形目录选择器：居中弹窗选目标文件夹，不再手动输入路径
function pickFolderTree(title, exclude) {
  return new Promise(async resolve => {
    let data;
    try { data = await (await api('/api/folders/tree')).json(); }
    catch (e) { resolve(null); return; }
    const root = data.root || '';
    const all = data.folders || [];
    const children = {};
    const rel = p => root && p.startsWith(root + '/') ? p.slice(root.length + 1) : p;
    for (const f of all) {
      if (f === root) continue;
      const parent = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '';
      (children[parent] = children[parent] || []).push(f);
    }
    // 被共享文件夹的父级可能不在可写范围，挂到根下显示
    for (const f of all) {
      if (f === root) continue;
      const parent = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '';
      if (parent && parent !== root && !all.includes(parent)
          && !(children[root] || []).includes(f))
        (children[root] = children[root] || []).push(f);
    }
    Object.values(children).forEach(a => a.sort());
    const dlg = document.getElementById('treedlg');
    const box = document.getElementById('treebox');
    document.getElementById('treetitle').textContent = title;
    let selected = null;
    const disabled = p => exclude && (p === exclude || p.startsWith(exclude + '/'));
    function row(p, label, depth) {
      const kids = (children[p] || []).filter(k => k !== p);
      const dis = disabled(p);
      const div = document.createElement('div');
      const head = document.createElement('div');
      head.className = 'treerow' + (dis ? ' dis' : '');
      head.style.paddingLeft = (8 + depth * 20) + 'px';
      head.innerHTML = `<span class="tog">${kids.length ? '▸' : ''}</span>📁 ${esc(label)}`;
      const sub = document.createElement('div'); sub.style.display = 'none';
      let built = false;
      head.onclick = e => {
        if (e.target.classList.contains('tog') && kids.length) {
          if (!built) { kids.forEach(k =>
            sub.appendChild(row(k, rel(k).split('/').pop(), depth + 1))); built = true; }
          const open = sub.style.display === 'none';
          sub.style.display = open ? '' : 'none';
          head.querySelector('.tog').textContent = open ? '▾' : '▸';
          return;
        }
        if (dis) { document.getElementById('treenote').textContent =
          '不能选自己或自己的子文件夹'; return; }
        selected = p;
        box.querySelectorAll('.treerow.sel').forEach(x => x.classList.remove('sel'));
        head.classList.add('sel');
        document.getElementById('treenote').textContent =
          '已选：' + (p === root ? '根目录' : rel(p));
      };
      div.appendChild(head); div.appendChild(sub);
      return div;
    }
    box.innerHTML = '';
    document.getElementById('treenote').textContent = '点文件夹名选中，点 ▸ 展开子文件夹';
    box.appendChild(row(root, '根目录', 0));
    const ok = document.getElementById('treeok');
    const done = v => { dlg.close(); ok.onclick = null;
      document.getElementById('treecancel').onclick = null;
      dlg.oncancel = null; resolve(v); };
    ok.onclick = () => {
      if (selected === null) { document.getElementById('treenote').textContent =
        '先点选一个目标文件夹'; return; }
      done(selected);
    };
    document.getElementById('treecancel').onclick = () => done(null);
    dlg.oncancel = () => done(null);
    dlg.showModal();
  });
}
function destLabel(dest) { return dest ? '「' + dest + '」' : '根目录'; }
async function confirmDest(kind, dest, count) {
  // 复制/移动统一二次确认：选完目标文件夹再确认一次，无确认不执行
  return confirmBox(kind + '确认',
    `确定把 ${count} 个文件${kind}到${destLabel(dest)}？`, '确定' + kind);
}
async function batchCopy() {
  const ids = selected(), fpaths = selectedFolders();
  if (!ids.length && !fpaths.length) return;
  const dest = await pickFolderTree(`把选中的 ${ids.length + fpaths.length} 项复制到`);
  if (dest === null) return;
  if (dest === folder && !await confirmBox('复制确认',
      `目标就是当前文件夹${destLabel(dest)}，同名同大小文件会被当作重复跳过，可能一个也复制不了。仍要复制吗？`,
      '仍要复制')) return;
  if (dest !== folder && !await confirmDest('复制', dest, ids.length + fpaths.length)) return;
  let ok = 0, skip = 0, fail = 0;
  for (const p of fpaths) {
    try { await api('/api/folders/copy', {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({from: p, to: dest})}); ok++; }
    catch (e) { fail++; }
  }
  for (const id of ids) {
    try {
      const d = await (await api(`/api/files/${id}/copy`, {method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({folder: dest})})).json();
      if (d.status === 'skipped') skip++; else ok++;
    } catch (e) { fail++; }
  }
  toast(`已复制 ${ok} 个到${destLabel(dest)}`
    + (skip ? `，重复跳过 ${skip}` : '') + (fail ? `，失败 ${fail}` : ''));
  refresh();
}
async function batchMove() {
  const ids = selected(), fpaths = selectedFolders();
  if (!ids.length && !fpaths.length) return;
  const dest = await pickFolderTree(`把选中的 ${ids.length + fpaths.length} 项移动到`);
  if (dest === null) return;
  if (dest === folder && !fpaths.length) { toast('目标就是当前文件夹，文件已在这里，未移动'); return; }
  if (!await confirmDest('移动', dest, ids.length + fpaths.length)) return;
  let ok = 0, fail = 0;
  for (const p of fpaths) {
    try { await api('/api/folders/move', {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({from: p, to: dest})}); ok++; }
    catch (e) { fail++; }
  }
  for (const id of ids) {
    try { await api(`/api/files/${id}/move`, {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({folder: dest})}); ok++; }
    catch (e) { fail++; }
  }
  toast(`已移动 ${ok} 个` + (fail ? `，失败 ${fail}` : ''));
  refresh();
}
async function moveF(id) {
  const dest = await pickFolderTree('移动到文件夹'); if (dest === null) return;
  const cur = (menuFiles[id] || {}).folder || '';
  if (dest === cur) { toast('目标就是文件所在文件夹，未移动'); return; }
  if (!await confirmDest('移动', dest, 1)) return;
  const d = await (await api(`/api/files/${id}/move`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({folder: dest})})).json();
  refresh();
  toast('已移动', async () => api(`/api/files/${id}/move`, {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({folder: d.from || ''})}));
}
async function moveFolder(path) {
  const dest = await pickFolderTree('把文件夹「' + path + '」移动到', path);
  if (dest === null) return;
  const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  if (dest === parent) { toast('目标就是文件夹所在位置，未移动'); return; }
  if (!await confirmBox('移动确认',
      `确定把文件夹「${path}」移动到${destLabel(dest)}？`, '确定移动')) return;
  await api('/api/folders/move', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({from: path, to: dest})});
  refresh();
}
async function copyF(id) {
  const dest = await pickFolderTree('复制到文件夹'); if (dest === null) return;
  const cur = (menuFiles[id] || {}).folder || '';
  if (dest === cur && !await confirmBox('复制确认',
      `目标就是文件所在文件夹${destLabel(dest)}，同名同大小会被当作重复跳过。仍要复制吗？`,
      '仍要复制')) return;
  if (dest !== cur && !await confirmDest('复制', dest, 1)) return;
  const d = await (await api(`/api/files/${id}/copy`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({folder: dest})})).json();
  if (d.status === 'skipped') alert('目标已有重复文件，已跳过，未复制');
  else toast('已复制到' + destLabel(dest));
  refresh();
}
async function copyFolder(path, name) {
  const dest = await pickFolderTree('把文件夹「' + name + '」复制到', path);
  if (dest === null) return;
  const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const same = dest === parent;
  if (!await confirmBox('复制确认',
      same ? `目标就是文件夹所在位置${destLabel(dest)}，将复制出一份同名副本（自动改名不覆盖）。确定复制吗？`
           : `确定把文件夹「${name}」复制到${destLabel(dest)}？同名文件夹会自动改名不覆盖。`,
      '确定复制')) return;
  const d = await (await api('/api/folders/copy', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({from: path, to: dest})})).json();
  toast(`已复制文件夹到「${d.to}」，共 ${d.copied_files} 个文件`
    + (d.skipped ? `，重复跳过 ${d.skipped}` : ''));
  refresh();
}
async function starF(id, on) {
  await api(`/api/files/${id}/star`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({starred: !!on})});
  refresh();
}
async function detail(id) {
  const d = await (await api(`/api/files/${id}/detail`)).json();
  const f = d.file, dlg = document.getElementById('detail');
  dlg.innerHTML = `<h3>${esc(f.name)}</h3>
    <p>类型：${esc(f.type)}（${esc(f.ext || '无扩展名')}）<br>大小：${fmt(f.size)}<br>
    文件夹：${esc(f.folder || '/')}<br>创建：${when(f.created_at)}<br>
    修改：${when(f.updated_at)}<br>最近打开：${when(f.last_opened_at)}<br>
    星标：${f.starred ? '是' : '否'}</p>
    <button onclick="document.getElementById('detail').close()">关闭</button>`;
  dlg.showModal();
}
// 传输任务注册表：上传与下载共用同一状态，传输页/后台面板/下载弹窗互相同步
const tasks = []; let taskSeq = 0;
const TASK_LABEL = {waiting:'等待中', active:'传输中', paused:'已暂停',
  done:'已完成', failed:'失败', cancelled:'已取消', skipped:'重复跳过'};
function newTask(dir, name, size) {
  const t = {id: ++taskSeq, dir, name, size: size || 0, done: 0,
    status: 'waiting', paused: false, cancelled: false, speed: 0,
    lastT: Date.now(), lastDone: 0, note: ''};
  tasks.push(t); renderTransfers(); return t;
}
// 显示顺序与实际优先级一致：正在传输的最上面，其后等待、暂停，均按入队顺序；
// 已结束的排在后面、最近结束的靠前。新加入的任务不会把正在传的顶下去。
function taskRank(t) {
  return {active: 0, waiting: 1, paused: 2}[t.status] ?? 3;
}
function sortedTasks(list) {
  return [...list].sort((a, b) => {
    const ra = taskRank(a), rb = taskRank(b);
    if (ra !== rb) return ra - rb;
    return ra < 3 ? a.id - b.id : b.id - a.id;
  });
}
function taskProgress(t, done, size) {
  if (size) t.size = size;
  const now = Date.now();
  if (now - t.lastT >= 500) {
    t.speed = (done - t.lastDone) * 1000 / (now - t.lastT);
    t.lastT = now; t.lastDone = done;
  }
  t.done = done;
  if (!t.cancelled && t.status !== 'paused') t.status = 'active';
  renderTransfers();
}
function taskFinish(t, status, note) {
  t.status = status; t.speed = 0; if (note) t.note = note;
  if (status === 'done') t.done = t.size || t.done;
  renderTransfers(); sortQueueLines();
}
let transferTab = 'all';
const TRANSFER_TABS = [['all','全部'],['up','上传'],['down','下载'],
  ['done','已完成'],['failed','已失败']];
function taskInTab(t, tab) {
  const running = ['active','waiting','paused'].includes(t.status);
  if (tab === 'all') return true;
  if (tab === 'up') return t.dir === 'up' && running;
  if (tab === 'down') return t.dir === 'down' && running;
  if (tab === 'done') return t.status === 'done';
  return ['failed','cancelled','skipped'].includes(t.status);
}
function setTransferTab(tab) { transferTab = tab; renderTransfers(); }
function showTransfers() {
  document.getElementById('content').innerHTML =
    `<div class="toolbar"><strong>传输</strong><span class="mut">全部上传与下载进程</span>
     <span style="flex:1"></span>
     <button onclick="cancelAllTasks()">全部取消</button>
     <button onclick="clearFinished()">清除已完成/失败记录</button></div>
     <div id="ttabs"></div>
     <div id="tasklist"></div>`;
  renderTransfers();
}
function renderTransfers() {
  const el = document.getElementById('tasklist');
  if (!el || view !== 'transfers') return;
  const tabs = document.getElementById('ttabs');
  if (tabs) tabs.innerHTML = TRANSFER_TABS.map(([k, label]) =>
    `<button class="${transferTab === k ? 'on' : ''}" onclick="setTransferTab('${k}')">${label}<span class="cnt">${tasks.filter(t => taskInTab(t, k)).length}</span></button>`).join('');
  const shown = sortedTasks(tasks.filter(t => taskInTab(t, transferTab)));
  if (!shown.length) {
    el.innerHTML = '<div class="empty"><span class="badge2">⇅</span><br>暂无传输任务<br><span class="mut">上传或下载时这里会列出全部进程</span></div>';
    return;
  }
  el.innerHTML = '<table><thead><tr><th>文件</th><th>方向</th><th>大小</th><th>进度</th><th>速度/状态</th><th>操作</th></tr></thead><tbody>'
    + shown.map(t => {
      const pct = t.size ? Math.min(100, Math.round(t.done * 100 / t.size))
        : (t.status === 'done' ? 100 : 0);
      const running = t.status === 'active' || t.status === 'waiting' || t.status === 'paused';
      return `<tr><td class="name">${esc(t.name)}${t.note ? '<div class="mut">' + esc(t.note) + '</div>' : ''}</td>
        <td>${t.dir === 'up' ? '⬆ 上传' : '⬇ 下载'}</td>
        <td>${fmt(t.done)} / ${t.size ? fmt(t.size) : '未知'}</td>
        <td><progress max="100" value="${pct}"></progress> ${pct}%</td>
        <td>${t.status === 'active' && t.speed ? fmt(t.speed) + '/s' : TASK_LABEL[t.status]}</td>
        <td>${running ? `<button onclick="toggleTask(${t.id})">${t.paused ? '继续' : '暂停'}</button>
          <button onclick="cancelTask(${t.id})">取消</button>` : ''}</td></tr>`;
    }).join('') + '</tbody></table>';
}
function toggleTask(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  t.paused = !t.paused;
  t.status = t.paused ? 'paused' : 'active';
  t.lastT = Date.now(); t.lastDone = t.done; t.speed = 0;
  if (t.onToggle) t.onToggle();
  renderTransfers(); sortQueueLines();
  if (!t.paused) { if (t.dir === 'down') pumpDownloads(); else pump(); }
}
function cancelTask(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  t.cancelled = true; t.paused = false;
  for (let i = pending.length - 1; i >= 0; i--)
    if (pending[i].task === t) pending.splice(i, 1);
  if (t.onCancel) t.onCancel();
  taskFinish(t, 'cancelled');
  if (t.dir === 'up') { pump(); updatePill(); finishBatchIfIdle(); }
}
async function cancelAllTasks() {
  const running = tasks.filter(t =>
    ['active', 'waiting', 'paused'].includes(t.status));
  if (!running.length) { toast('没有进行中的传输任务'); return; }
  if (!await confirmBox('全部取消',
      `取消全部 ${running.length} 个进行中/暂停的上传下载任务？`,
      '全部取消')) return;
  const ids = new Set(running.map(t => t.id));
  for (let i = pending.length - 1; i >= 0; i--)
    if (pending[i].task && ids.has(pending[i].task.id)) pending.splice(i, 1);
  running.forEach(t => cancelTask(t.id));
  updatePill();
  toast(`已取消 ${running.length} 个传输任务`);
}
function clearFinished() {
  for (let i = tasks.length - 1; i >= 0; i--)
    if (!['active', 'waiting', 'paused'].includes(tasks[i].status))
      tasks.splice(i, 1);
  renderTransfers();
}
// 下载队列：先进先出逐个下载，正在下载的排最前，其后按入队顺序等待；
// 传输页与下载弹窗共用同一任务状态，弹窗只显示当前正在下载的任务。
const downloadQueue = []; let downloadActive = false;
function downloadBlob(path, opts, filename) {
  const task = newTask('down', filename, 0);
  return new Promise(resolve => {
    const item = {path, opts, filename, task, resolve};
    task.onCancel = () => {
      const i = downloadQueue.indexOf(item);
      if (i >= 0) { downloadQueue.splice(i, 1); resolve(); }
    };
    downloadQueue.push(item);
    renderTransfers();
    pumpDownloads();
  });
}
function pumpDownloads() {
  if (downloadActive) return;
  const i = downloadQueue.findIndex(x => !x.task.paused && !x.task.cancelled);
  if (i < 0) return;
  const item = downloadQueue.splice(i, 1)[0];
  downloadActive = true;
  runDownload(item).finally(() => {
    downloadActive = false; item.resolve(); pumpDownloads();
  });
}
async function runDownload({path, opts, filename, task}) {
  const dlg = document.getElementById('dl'), bar = document.getElementById('dlbar'),
    note = document.getElementById('dlnote'), pauseBtn = document.getElementById('dlpause');
  document.getElementById('dlname').textContent = '下载 ' + filename;
  bar.value = 0; note.textContent = '准备…'; pauseBtn.textContent = '暂停';
  const ctrl = new AbortController();
  const syncDlg = () => { pauseBtn.textContent = task.paused ? '继续' : '暂停';
    note.textContent = task.paused ? '已暂停' : '下载中…'; };
  task.onToggle = syncDlg;
  task.onCancel = () => { ctrl.abort(); dlg.close(); };
  pauseBtn.onclick = () => toggleTask(task.id);
  document.getElementById('dlcancel').onclick = () => cancelTask(task.id);
  task.status = 'active'; renderTransfers();
  dlg.showModal();
  try {
    const r = await api(path, Object.assign({}, opts, {signal: ctrl.signal}));
    const total = +r.headers.get('Content-Length') || 0;
    const reader = r.body.getReader(), chunks = []; let got = 0;
    while (true) {
      while (task.paused && !task.cancelled) await new Promise(res => setTimeout(res, 200));
      if (task.cancelled) return;
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      bar.value = total ? got * 100 / total : 0;
      note.textContent = fmt(got) + (total ? ' / ' + fmt(total) : '');
      taskProgress(task, got, total);
    }
    if (task.cancelled) return;
    taskFinish(task, 'done');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(chunks)); a.download = filename; a.click();
    note.textContent = '完成';
  } catch (e) { if (!task.cancelled) { note.textContent = '失败：' + e.message; taskFinish(task, 'failed', e.message); } }
  finally { if (!task.cancelled) setTimeout(() => dlg.close(), 600); }
}
async function download(id, name) {
  await downloadBlob(`/api/files/${id}/download`, {}, name || 'file');
}
async function zipFolder(path, name) {
  await downloadBlob('/api/zip', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({folder: path})}, name + '.zip');
}
// 预览：加载进度条 + 取消加载（AbortController / 停媒体）+ 失败重试。
// 非媒体文件流式读取按已收字节算进度，读完在弹窗内渲染图片/PDF/文本；
// 音视频用缓冲进度，取消即停载，失败或取消后可重试（重新取票据）。
let pvCtrl = null, pvUrl = '', pvId = null;
// 图片连续预览：按当前列表顺序左右滑/上一张下一张/方向键切换；
// 提速：缩略图先行显示、相邻图片后台预加载、已看图片缓存复用
let pvSeq = [], pvIdx = -1;
const pvCache = new Map();  // id -> objectURL（原图，已看/预加载）
function pvNavUpdate() {
  const nav = document.getElementById('pvnav');
  if (pvIdx < 0 || pvSeq.length < 2) { nav.style.display = 'none';
    document.getElementById('pvcnt2').textContent =
      pvSeq.length === 1 ? '1 / 1' : ''; return; }
  nav.style.display = 'flex';
  document.getElementById('pvcnt').textContent = (pvIdx + 1) + ' / ' + pvSeq.length;
  document.getElementById('pvcnt2').textContent = (pvIdx + 1) + ' / ' + pvSeq.length;
  document.getElementById('pvprev').disabled = pvIdx <= 0;
  document.getElementById('pvnext').disabled = pvIdx >= pvSeq.length - 1;
}
function pvGo(d) {
  const n = pvIdx + d;
  if (n < 0 || n >= pvSeq.length) return;
  preview(pvSeq[n].id);
}
function pvFit(img) {  // 灯箱整幅铺满，不再收紧弹窗宽度；重置缩放
  pvZoomReset();
}
// 全屏灯箱手势：点图显隐界面、双击放大/还原、放大后拖动平移、
// 未放大时左右滑切张、下滑或点空白关闭、Esc 关闭（dialog 原生）
let pvScale = 1, pvTx = 0, pvTy = 0, pvSwipeAt = 0, pvMovedAt = 0;
function pvImg() { return document.querySelector('#playerbox img.pvimg'); }
function pvApply() {
  const img = pvImg(); if (!img) return;
  img.style.transform = `translate(${pvTx}px,${pvTy}px) scale(${pvScale})`;
  img.style.cursor = pvScale > 1 ? 'grab' : '';
}
function pvZoomReset() { pvScale = 1; pvTx = 0; pvTy = 0; pvApply(); }
function pvIsLight() {
  return document.getElementById('playerdlg').classList.contains('pvlightbox');
}
const pvBox = document.getElementById('playerbox');
let pvPtr = null;
pvBox.addEventListener('pointerdown', e => {
  if (!pvIsLight()) return;
  if (e.target.closest && e.target.closest('.pvvideoctrl')) return;
  pvPtr = {x: e.clientX, y: e.clientY, tx: pvTx, ty: pvTy,
    moved: false, target: e.target};
});
pvBox.addEventListener('pointermove', e => {
  if (!pvPtr || !pvIsLight()) return;
  const dx = e.clientX - pvPtr.x, dy = e.clientY - pvPtr.y;
  if (Math.abs(dx) + Math.abs(dy) > 8) pvPtr.moved = true;
  if (pvScale > 1 && pvPtr.moved) {  // 放大后拖动平移
    pvTx = pvPtr.tx + dx; pvTy = pvPtr.ty + dy; pvApply();
  } else if (pvPtr.moved) {  // 未放大：跟手微移，下滑时渐隐提示可关
    const img = pvImg();
    if (img) img.style.transform =
      `translate(${dx * .6}px,${Math.max(0, dy) * .6}px) scale(1)`;
    pvBox.style.opacity = dy > 40 ? String(Math.max(.35, 1 - dy / 400)) : '';
  }
});
pvBox.addEventListener('pointerup', e => {
  if (!pvPtr || !pvIsLight()) { pvPtr = null; return; }
  const dx = e.clientX - pvPtr.x, dy = e.clientY - pvPtr.y;
  const wasMoved = pvPtr.moved, target = pvPtr.target; pvPtr = null;
  pvBox.style.opacity = '';
  if (pvScale > 1) { if (wasMoved) pvMovedAt = Date.now(); return; }
  if (wasMoved) {
    pvMovedAt = Date.now(); pvSwipeAt = Date.now(); pvApply();
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) pvGo(dx < 0 ? 1 : -1);
    else if (dy > 80 && dy > Math.abs(dx)) closePlayer();
    return;
  }
  // 未移动的点击：点空白关闭，点图显隐界面（双击另行处理放大）
  if (target === pvBox) closePlayer();
});
pvBox.addEventListener('pointercancel', () => {
  pvPtr = null; pvBox.style.opacity = ''; pvApply();
});
pvBox.addEventListener('click', e => {
  if (!pvIsLight() || Date.now() - pvMovedAt < 350) return;
  if (e.target.classList && e.target.classList.contains('pvimg'))
    document.getElementById('playerdlg').classList.toggle('ui-hidden');
});
pvBox.addEventListener('dblclick', e => {
  if (!pvIsLight()) return;
  if (document.getElementById('playerdlg').classList.contains('pvvideo')) return;
  e.preventDefault();
  if (pvScale > 1) pvZoomReset();
  else {
    pvScale = 2.5;
    const r = pvBox.getBoundingClientRect();
    pvTx = (r.width / 2 - (e.clientX - r.left)) * (pvScale - 1) / pvScale * 1.6;
    pvTy = (r.height / 2 - (e.clientY - r.top)) * (pvScale - 1) / pvScale * 1.6;
    pvApply();
  }
  document.getElementById('playerdlg').classList.remove('ui-hidden');
});
document.getElementById('playerdlg').addEventListener('click', e => {
  if (pvIsLight()) return;  // 灯箱空白关闭由 pointerup 处理
  if (Date.now() - pvSwipeAt < 350) return;
  if (e.target === e.currentTarget || e.target.id === 'playerbox')
    closePlayer();
});
document.getElementById('pvprev').onclick = () => pvGo(-1);
document.getElementById('pvnext').onclick = () => pvGo(1);
document.getElementById('pvclose').onclick = () => closePlayer();
document.getElementById('pvdownload').onclick = () => {
  const f = menuFiles[pvId] || lastFiles.find(x => x.id === pvId) || {};
  if (pvId) download(pvId, f.name || 'file');
};
document.getElementById('playerdlg').addEventListener('close', () => {
  pvStop(); pvRestoreFoot(); pvBox.innerHTML = ''; pvZoomReset();
  document.getElementById('playerdlg').classList.remove('ui-hidden', 'pvfailed');
});
document.addEventListener('keydown', e => {
  if (!document.getElementById('playerdlg').open) return;
  if (e.key === 'ArrowLeft') pvGo(-1);
  else if (e.key === 'ArrowRight') pvGo(1);
});
function pvCachePut(id, url) {
  pvCache.set(id, url);
  while (pvCache.size > 16) {
    const k = pvCache.keys().next().value;
    if (k === pvId) break;
    URL.revokeObjectURL(pvCache.get(k)); pvCache.delete(k);
  }
}
function pvPreload() {  // 后台预加载相邻两张原图，切换时直接命中缓存
  [pvIdx - 1, pvIdx + 1].forEach(i => {
    const f = pvSeq[i];
    if (!f || pvCache.has(f.id)) return;
    fetch('/api/files/' + f.id + '/preview', {headers: H()})
      .then(r => r.ok ? r.blob() : null)
      .then(b => { if (b && b.type.startsWith('image/'))
        pvCachePut(f.id, URL.createObjectURL(b)); })
      .catch(() => {});
  });
}
function pvThumbFirst(f) {  // 原图到达前先显示缩略图，不等整图
  if (!isThumb(f)) return;
  const box = document.getElementById('playerbox');
  const show = url => {
    if (pvId === f.id && box.dataset.loading === f.id)
      box.innerHTML = `<img class="pvimg" src="${url}" style="filter:blur(1px)" onload="pvFit(this)">`;
  };
  for (const [k, url] of thumbCache)
    if (k.startsWith(f.id + '?')) return show(url);
  fetch('/api/files/' + f.id + '/thumb', {headers: H()})
    .then(r => r.ok ? r.blob() : null)
    .then(b => { if (b) show(URL.createObjectURL(b)); })
    .catch(() => {});
}
function pvSet(pct, note, playedPct) {
  const bar = document.getElementById('pvbar');
  bar.classList.toggle('indet', pct === null);
  if (pct !== null) document.getElementById('pvbuf').style.width =
    Math.max(0, Math.min(100, pct)) + '%';
  document.getElementById('pvplayed').style.width =
    Math.max(0, Math.min(100, playedPct ?? pct ?? 0)) + '%';
  if (note !== undefined) document.getElementById('pvnote').textContent = note;
  const done = pct === 100 && pvIsLight();
  const audioMode = document.getElementById('playerdlg')
    .classList.contains('pvaudio') || document.getElementById('playerdlg')
    .classList.contains('pvvideo');
  const failed = document.getElementById('playerdlg')
    .classList.contains('pvfailed');
  bar.style.display = (done || audioMode) ? 'none' : '';
  document.getElementById('pvnote').style.display =
    (done || (audioMode && !failed)) ? 'none' : '';
  if (pct !== 0) document.getElementById('playerdlg').classList.remove('pvfailed');
}
function pvFail(msg) {
  document.getElementById('playerdlg').classList.add('pvfailed');
  pvSet(0, msg);
  document.getElementById('pvnote').style.display = '';
  document.getElementById('pvretry').style.display = '';
  document.getElementById('pvcancel').style.display = 'none';
}
function pvStop() {
  if (pvCtrl) { pvCtrl.abort(); pvCtrl = null; }
  const m = document.querySelector('#playerbox video, #playerbox audio');
  if (m) { m.pause(); m.removeAttribute('src'); m.load(); }
  if (pvUrl && ![...pvCache.values()].includes(pvUrl)) URL.revokeObjectURL(pvUrl);
  pvUrl = '';
}
function pvRestoreFoot() {  // 音频时菜单(pvfoot)挪到信息行同行，离开音频时挪回原位
  const foot = document.getElementById('pvfoot');
  const dlg = document.getElementById('playerdlg');
  if (foot && dlg && foot.parentElement !== dlg) dlg.appendChild(foot);
}
function pvBitrate(box, size, m) {  // 比特率 = 文件大小×8 ÷ 时长，元数据到后显示
  const el = box.querySelector('.pvbitrate');
  if (!el) return;
  const upd = () => {
    if (size && m.duration && isFinite(m.duration) && m.duration > 0) {
      const kbps = size * 8 / m.duration / 1000;
      el.textContent = '比特率：' + (kbps >= 1000
        ? (kbps / 1000).toFixed(2) + ' Mbps' : Math.round(kbps) + ' kbps');
    }
  };
  ['loadedmetadata','durationchange','canplay'].forEach(ev =>
    m.addEventListener(ev, upd));
  upd();
}
document.getElementById('pvcancel').onclick = () => {
  pvStop(); pvFail('已取消加载，可重试。');
};
document.getElementById('pvretry').onclick = () => { if (pvId) preview(pvId); };
async function preview(id) {
  pvStop(); pvRestoreFoot(); pvId = id;
  document.getElementById('cap').style.display = 'none';  // 打开文件后自动隐藏已用容量/文件数，刷新或切换目录恢复
  const f = menuFiles[id] || lastFiles.find(x => x.id === id) || {};
  const e = extOf(f.name || '');
  pvSeq = IMAGE_EXTS.includes(e)
    ? lastFiles.filter(x => IMAGE_EXTS.includes(extOf(x.name || ''))) : [];
  pvIdx = pvSeq.findIndex(x => x.id === id);
  pvNavUpdate();
  const dlg = document.getElementById('playerdlg');
  if (IMAGE_EXTS.includes(e)) {
    dlg.classList.add('pvimgmode', 'pvlightbox');
    dlg.classList.remove('ui-hidden', 'pvfailed', 'pvaudio', 'pvvideo'); dlg.style.width = '';
  } else {
    dlg.classList.remove('pvimgmode', 'ui-hidden', 'pvfailed');
    dlg.classList.toggle('pvlightbox', VIDEO_EXTS.includes(e));
    dlg.classList.toggle('pvaudio', AUDIO_EXTS.includes(e));
    dlg.classList.toggle('pvvideo', VIDEO_EXTS.includes(e));
    dlg.style.width = '';
  }
  pvZoomReset();
  document.getElementById('playername').textContent = f.name || '预览';
  const pbox = document.getElementById('playerbox');
  pbox.innerHTML = ''; pbox.dataset.loading = id;
  document.getElementById('pvretry').style.display = 'none';
  document.getElementById('pvcancel').style.display = '';
  pvSet(0, '正在加载预览…');
  if (!dlg.open) dlg.showModal();
  pvCtrl = new AbortController();
  const signal = pvCtrl.signal;
  try {
    if (VIDEO_EXTS.includes(e) || AUDIO_EXTS.includes(e)) {
      const td = await (await fetch(`/api/files/${id}/preview_ticket`,
        {method: 'POST', headers: H(), signal})).json();
      if (!td.ticket) throw new Error(td.error || '取预览票据失败');
      const url = `/api/files/${id}/preview?ticket=` + encodeURIComponent(td.ticket);
      const box = document.getElementById('playerbox');
      const audioInfo = '<div class="pvaudioinfo"><span class="pvmeta">'
        + '<span>格式：' + esc((e || '').toUpperCase() || '音频') + '</span>'
        + '<span class="pvbitrate">比特率：—</span>'
        + (f.size ? '<span>大小：' + fmt(f.size) + '</span>' : '')
        + '<span>位置：' + esc(f.folder || '根目录') + '</span>'
        + (f.updated_at ? '<span>修改：' + when(f.updated_at) + '</span>' : '')
        + (f.note ? '<span>备注：' + esc(f.note) + '</span>' : '')
        + (f.tags && f.tags.length ? '<span>标签：' + esc(f.tags.join(' ')) + '</span>' : '')
        + '</span><span class="pvmenuslot"></span></div>';
      box.innerHTML = VIDEO_EXTS.includes(e)
        ? `<div class="pvvideoplayer"><video autoplay playsinline style="max-height:65vh;background:#000;border-radius:12px" src="${url}"></video>`
          + '<div class="pvaudioplayer pvvideoctrl"><button type="button" class="pvplaybtn" aria-label="播放"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="#fff"/></svg></button><div class="pvaudiobar" role="progressbar" aria-label="视频缓冲与播放进度"><i class="abuf"></i><i class="aplayed"></i></div><span class="pvaudiotime">0:00 / 0:00</span><span class="pvvolwrap"><button type="button" class="pvvolbtn" aria-label="静音" title="静音/恢复"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="pvvolwaves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="pvvolx" d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" style="display:none"/></svg></button><input type="range" class="pvvol" min="0" max="100" value="100" aria-label="音量" title="音量"></span><button type="button" class="pvfsbtn" aria-label="全屏" title="全屏"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>' + '</div>'
        : '<div class="pvaudioplayer">'
          + '<button type="button" class="pvplaybtn" aria-label="播放"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="#fff"/></svg></button>'
          + `<audio autoplay style="display:none" src="${url}"></audio>`
          + '<div class="pvaudiobar" role="progressbar" aria-label="音频缓冲与播放进度">'
          + '<i class="abuf"></i><i class="aplayed"></i></div>'
          + '<span class="pvaudiotime">0:00 / 0:00</span>'
          + '<span class="pvvolwrap">' + '<button type="button" class="pvvolbtn" aria-label="静音" title="静音/恢复"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="pvvolwaves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="pvvolx" d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" style="display:none"/></svg></button>' + '<input type="range" class="pvvol" min="0" max="100" value="100" aria-label="音量" title="音量">' + '</span>'  + '</div>' + audioInfo;
      const m = box.querySelector('video, audio');
      if (AUDIO_EXTS.includes(e)) {  // 菜单挪到信息行同行 + 比特率
        const slot = box.querySelector('.pvmenuslot');
        if (slot) slot.appendChild(document.getElementById('pvfoot'));
        pvBitrate(box, f.size || 0, m);
      }
      pvSet(null, '正在缓冲…', 0);
      const pvMediaBar = () => {  // 缓冲(灰)与播放进度(蓝)合并在同一条
        try {
          if (!m.duration) return;
          const buf = m.buffered.length ? Math.min(100,
            m.buffered.end(m.buffered.length - 1) / m.duration * 100) : 0;
          const played = Math.min(100, m.currentTime / m.duration * 100);
          pvSet(buf, '已缓冲 ' + Math.round(buf) + '% · 已播放 ' +
            Math.round(played) + '%', played);
          const ab = box.querySelector('.pvaudiobar');
          if (ab) { ab.querySelector('.abuf').style.width = buf + '%';
            ab.querySelector('.aplayed').style.width = played + '%'; }
          const tm = box.querySelector('.pvaudiotime');
          if (tm) { const ft = s => { s = Math.max(0, Math.floor(s || 0));
            return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
            tm.textContent = ft(m.currentTime) + ' / ' + ft(m.duration); }
        } catch (err) {}
      };
      const abEl = box.querySelector('.pvaudiobar');
      if (abEl) abEl.onclick = ev => {  // 点单条合并进度条跳转
        if (!m.duration) return;
        const r = abEl.getBoundingClientRect();
        m.currentTime = Math.max(0, Math.min(1,
          (ev.clientX - r.left) / r.width)) * m.duration;
      };
      const playBtn = box.querySelector('.pvplaybtn');
      if (playBtn) {  // 自带播放/暂停（原生条已去掉）
        const syncBtn = () => { playBtn.innerHTML = m.paused
            ? '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="#fff"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="4" width="3.5" height="12" rx="1" fill="#fff"/><rect x="11.5" y="4" width="3.5" height="12" rx="1" fill="#fff"/></svg>';
          playBtn.setAttribute('aria-label', m.paused ? '播放' : '暂停'); };
        playBtn.onclick = () => { if (m.paused) m.play().catch(() => {});
          else m.pause(); };
        ['play','pause','ended'].forEach(ev => m.addEventListener(ev, syncBtn));
        syncBtn();
      }
    const fsBtn = box.querySelector('.pvfsbtn');
    if (fsBtn) {  // 全屏（整块播放器进全屏，下方单条仍在）；点视频播放/暂停
      fsBtn.onclick = () => { const w = box.querySelector('.pvvideoplayer');
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (w && w.requestFullscreen) w.requestFullscreen().catch(() => {
          if (m.webkitEnterFullscreen) m.webkitEnterFullscreen(); });
        else if (m.webkitEnterFullscreen) m.webkitEnterFullscreen(); };
      m.addEventListener('click', () =>  // 点视频显隐界面（灯箱式），播放/暂停用底部按钮
        document.getElementById('playerdlg').classList.toggle('ui-hidden'));
    }
    const volBtn = box.querySelector('.pvvolbtn');
    const volSlider = box.querySelector('.pvvol');
    if (volBtn && volSlider) {  // 音量滑杆 + 静音/恢复（记住上次音量）
      let lastVol = 1;
      try { const sv = parseFloat(localStorage.getItem('pv-volume'));
        if (!isNaN(sv)) { m.volume = Math.max(0, Math.min(1, sv));
          if (m.volume > 0) lastVol = m.volume; } } catch (e) {}
      const syncVol = () => {
        volSlider.value = Math.round((m.muted ? 0 : m.volume) * 100);
        const off = m.muted || m.volume === 0;
        volBtn.querySelector('.pvvolwaves').style.display = off ? 'none' : '';
        volBtn.querySelector('.pvvolx').style.display = off ? '' : 'none';
        volBtn.setAttribute('aria-label', off ? '恢复音量' : '静音');
      };
      volSlider.oninput = () => { m.volume = volSlider.value / 100;
        m.muted = m.volume === 0; if (m.volume > 0) lastVol = m.volume;
        try { localStorage.setItem('pv-volume', String(m.volume)); } catch (e) {}
        syncVol(); };
      volBtn.onclick = () => { if (m.muted || m.volume === 0) {
          m.muted = false; m.volume = lastVol || 1;
        } else { lastVol = m.volume; m.muted = true; }
        try { localStorage.setItem('pv-volume',
          String(m.muted ? 0 : m.volume)); } catch (e) {}
        syncVol(); };
      m.addEventListener('volumechange', syncVol);
      syncVol();
    }
      ['progress','timeupdate','loadedmetadata','canplay','seeked','ended']
        .forEach(ev => m.addEventListener(ev, pvMediaBar));
      m.addEventListener('error', () => pvFail('媒体加载失败，可重试。'), true);
      return;
    }
    if (pvCache.has(id)) {  // 已看/预加载命中：秒开，再预加载新的相邻图
      pvUrl = pvCache.get(id);
      document.getElementById('playerbox').innerHTML =
        `<img class="pvimg" src="${pvUrl}" onload="pvFit(this)">`;
      pvSet(100, '预览已加载（缓存）');
      document.getElementById('pvcancel').style.display = 'none';
      document.getElementById('pvretry').style.display = '';
      document.getElementById('pvretry').textContent = '重新加载';
      pvPreload();
      return;
    }
    if (IMAGE_EXTS.includes(e)) pvThumbFirst(f);
    const r = await fetch(`/api/files/${id}/preview`, {headers: H(), signal});
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.error || ('HTTP ' + r.status));
    }
    const total = Number(r.headers.get('Content-Length')) || f.size || 0;
    const reader = r.body.getReader(); const chunks = []; let got = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      pvSet(total ? Math.min(100, Math.round(got / total * 100)) : null,
        '已加载 ' + fmt(got) + (total ? ' / ' + fmt(total) : ''));
    }
    const blob = new Blob(chunks,
      {type: r.headers.get('Content-Type') || 'application/octet-stream'});
    pvUrl = URL.createObjectURL(blob);
    const box = document.getElementById('playerbox');
    if (blob.type.startsWith('image/')) {
      pvCachePut(id, pvUrl);
      box.innerHTML = `<img class="pvimg" src="${pvUrl}" onload="pvFit(this)">`;
      pvPreload();
    }
    else if (blob.type === 'application/pdf')
      box.innerHTML = `<iframe src="${pvUrl}" style="width:100%;height:65vh;border:0;border-radius:12px"></iframe>`;
    else if (blob.type.startsWith('text/'))
      box.innerHTML = '<pre style="white-space:pre-wrap;word-break:break-all;max-height:65vh;overflow:auto">'
        + esc(await blob.text()) + '</pre>';
    else
      box.innerHTML = '<p class="mut">此类型不能内嵌预览。</p>'
        + `<button onclick="window.open('${pvUrl}','_blank')">在新窗口打开</button>`;
    pvSet(100, '预览已加载（' + fmt(got) + '）');
    document.getElementById('pvcancel').style.display = 'none';
    document.getElementById('pvretry').style.display = '';
    document.getElementById('pvretry').textContent = '重新加载';
  } catch (err) {
    if (err.name === 'AbortError') return;  // 取消已在按钮处理里提示
    pvFail('预览失败：' + err.message + '，可重试。');
  } finally { pvCtrl = null; }
}
function closePlayer() {
  pvStop(); pvRestoreFoot();
  document.getElementById('playerbox').innerHTML = '';
  const dlg = document.getElementById('playerdlg');
  if (dlg.open) dlg.close();
}
async function zipSelected() {
  const ids = selected(), folders = selectedFolders();
  if (!ids.length && !folders.length) return alert('先选中文件或文件夹');
  await downloadBlob('/api/zip', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ids, folders})}, 'files.zip');
}

// 上传队列：2 路并发，8 MiB 分片，失败退避重试（2/5/10 秒，最多 3 次），
// 重复自动跳过不弹窗，队列注明并汇总；可手动丢弃
const queueEl = document.getElementById('qitems');
const pending = []; let active = 0, doneN = 0, skipN = 0, failN = 0;
let upTotal = 0, upDone = 0, upCount = 0;
const qpill = document.getElementById('qpill'), qpanel = document.getElementById('qpanel');
qpill.onclick = () => qpanel.classList.toggle('open');
document.getElementById('qclose').onclick = () => qpanel.classList.remove('open');
function updatePill() {
  const left = active + pending.length;
  qpill.style.display = (left || upCount) ? 'flex' : 'none';
  const pct = upTotal ? Math.min(100, Math.round(upDone * 100 / upTotal)) : 100;
  document.getElementById('qpillbar').style.width = pct + '%';
  document.getElementById('qpillpct').textContent = pct + '%';
  document.getElementById('qpilltext').textContent =
    left ? `后台上传中 · 还剩 ${left} 个` : '上传完成';
}
function sortQueueLines() {
  // 面板顺序与上传优先级一致：正在上传的最上面，其后等待、暂停按入队顺序，已结束靠后
  const lines = [...queueEl.children];
  lines.sort((a, b) => {
    const ta = tasks.find(t => t.id === +a.dataset.taskId);
    const tb = tasks.find(t => t.id === +b.dataset.taskId);
    if (!ta && !tb) return 0;
    if (!ta) return 1;
    if (!tb) return -1;
    const ra = taskRank(ta), rb = taskRank(tb);
    if (ra !== rb) return ra - rb;
    return ra < 3 ? ta.id - tb.id : tb.id - ta.id;
  });
  lines.forEach(l => queueEl.appendChild(l));
}
function enqueue(items) {  // items: [{file, folder}] 后台上传，不占界面
  for (const it of items) {
    it.task = newTask('up', it.file.name, it.file.size);
    const line = document.createElement('div');
    line.dataset.taskId = it.task.id;
    line.innerHTML = `⬆ 上传 ${esc(it.file.name)} <progress max="100" value="0"></progress> <span>等待中…</span>
      <button class="tp">暂停</button> <button class="tc">丢弃</button>`;
    line.querySelector('.tp').onclick = () => toggleTask(it.task.id);
    line.querySelector('.tc').onclick = () => cancelTask(it.task.id);
    it.task.onToggle = () => {
      line.querySelector('.tp').textContent = it.task.paused ? '继续' : '暂停';
      line.querySelector('span').textContent = it.task.paused ? '已暂停' : '等待中…';
    };
    it.task.onCancel = () => { line.querySelector('span').textContent = '已取消'; };
    it.line = line;
    queueEl.appendChild(line);
    pending.push(it); upTotal += it.file.size; upCount++;
  }
  sortQueueLines();
  updatePill();
  pump();
}
function finishBatchIfIdle() {
  if (active || pending.length || !upCount) return;
  const line = document.createElement('div');
  line.textContent = `本批完成：成功 ${doneN}，重复跳过 ${skipN}，失败 ${failN}`;
  queueEl.appendChild(line); sortQueueLines();
  toast(`上传完成：成功 ${doneN}，重复跳过 ${skipN}，失败 ${failN}`);
  doneN = skipN = failN = 0; upTotal = 0; upDone = 0; upCount = 0;
  updatePill(); refresh();
}
async function pump() {
  while (active < 2 && pending.some(it => !it.task.paused)) {
    active++;
    const i = pending.findIndex(it => !it.task.paused);
    uploadOne(pending.splice(i, 1)[0]).finally(() => { active--; pump();
      updatePill(); finishBatchIfIdle(); });
  }
}
async function uploadOne({file, folder: dest, task, line}) {
  task.status = task.paused ? 'paused' : 'active';
  line.querySelector('span').textContent = task.paused ? '已暂停' : '准备…';
  sortQueueLines(); renderTransfers();
  const bar = line.querySelector('progress'), note = line.querySelector('span');
  let uploadId = null, counted = 0;
  const dropped = () => task.cancelled;
  const countBytes = n => { upDone += n - counted; counted = n; updatePill();
    taskProgress(task, n, file.size); };
  const pauseBtn = line.querySelector('.tp');
  task.onToggle = () => { pauseBtn.textContent = task.paused ? '继续' : '暂停';
    note.textContent = task.paused ? '已暂停' : '上传中…'; };
  task.onCancel = () => {
    if (uploadId) fetch('/api/upload/' + uploadId, {method: 'DELETE', headers: H()});
    note.textContent = '已取消'; };
  pauseBtn.onclick = () => toggleTask(task.id);
  line.querySelector('.tc').onclick = () => cancelTask(task.id);
  for (let attempt = 0; attempt < 3 && !dropped(); attempt++) {
    try {
      const init = await (await api('/api/upload/init', {method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: file.name, folder: dest, size: file.size})})).json();
      if (init.status === 'skipped') { note.textContent = '重复，已跳过'; bar.value = 100; countBytes(file.size); taskFinish(task, 'skipped'); skipN++; return; }
      uploadId = init.upload_id;
      let offset = init.offset; const CH = 8 * 1024 * 1024;
      while (offset < file.size && !dropped()) {
        while (task.paused && !dropped())
          await new Promise(r => setTimeout(r, 200));  // 暂停：停在分片之间
        if (dropped()) break;
        const r = await api(`/api/upload/${uploadId}?offset=${offset}`,
          {method: 'PUT', body: file.slice(offset, offset + CH)});
        const d = await r.json();
        if (!r.ok) { offset = d.offset ?? offset; continue; }
        offset = d.offset;
        bar.value = file.size ? offset * 100 / file.size : 100;
        note.textContent = fmt(offset) + ' / ' + fmt(file.size);
        countBytes(offset);
        await new Promise(r => setTimeout(r, 0));  // 让出主线程，界面不卡
      }
      if (dropped()) return;
      const done = await (await api(`/api/upload/${uploadId}/complete`, {method: 'POST'})).json();
      countBytes(file.size);
      if (done.status === 'skipped') { note.textContent = '重复，已跳过'; taskFinish(task, 'skipped'); skipN++; }
      else { note.textContent = '完成'; taskFinish(task, 'done'); doneN++; }
      bar.value = 100; return;
    } catch (e) {
      if (attempt < 2) { note.textContent = '失败，排队重试…';
        await new Promise(r => setTimeout(r, [2000, 5000, 10000][attempt])); }
    }
  }
  if (!dropped()) { note.textContent = '失败'; taskFinish(task, 'failed'); failN++;
    const rb = document.createElement('button'); rb.textContent = '重新上传';
    rb.onclick = () => { rb.remove(); enqueue([{file, folder: dest}]); };
    line.appendChild(rb); }
}
// 拖拽上传全屏浮层：平时隐藏不占位，拖文件进窗口显示、离开/松手隐藏；粘贴与「+」上传不受影响
const drop = document.getElementById('drop');
let dragDepth = 0;
const dragHasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
const dragActive = () => token && !document.getElementById('loginpage').classList.contains('show');
window.addEventListener('dragenter', e => { if (!dragHasFiles(e) || !dragActive()) return;
  e.preventDefault(); dragDepth++; drop.classList.add('over'); });
window.addEventListener('dragover', e => { if (!dragHasFiles(e) || !dragActive()) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; drop.classList.add('over'); });
window.addEventListener('dragleave', e => { if (!dragHasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) drop.classList.remove('over'); });
window.addEventListener('drop', e => { if (!dragHasFiles(e)) return;
  e.preventDefault(); dragDepth = 0; drop.classList.remove('over');
  if (dragActive()) enqueue([...e.dataTransfer.files].map(file => ({file, folder}))); });
document.getElementById('picker').addEventListener('change', e =>
  enqueue([...e.target.files].map(file => ({file, folder}))));
document.getElementById('dirpicker').addEventListener('change', e =>
  enqueue([...e.target.files].map(file => {
    const rel = file.webkitRelativePath || file.name;
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
    return {file, folder: folder ? folder + '/' + dir : dir};
  })));
document.addEventListener('paste', e => { if (e.clipboardData.files.length)
  enqueue([...e.clipboardData.files].map(file => ({file, folder}))); });
async function logout() {
  try { await fetch('/api/logout', {method: 'POST', headers: H()}); } catch (e) {}
  token = ''; localStorage.removeItem('fs_token');
  document.getElementById('accountdlg').close();
  document.getElementById('loginpass').value = '';
  document.getElementById('loginerr').textContent = '';
  ensureLogin().then(refresh);  // 回到登录页面，重新输入用户名密码
}
// 设置下拉开关：点按钮展开/收起，点菜单项、点外部或 Esc 收起
const settingsBtn = document.getElementById('settingsbtn');
const settingsMenu = document.getElementById('settingsmenu');
// 菜单移到 body 层：顶栏毛玻璃+粘性层级与横滑行 overflow 会困住 fixed 菜单、被文件卡片遮挡
document.body.append(settingsMenu);
function closeSettings(){ settingsMenu.classList.remove('open'); settingsBtn.setAttribute('aria-expanded','false'); }
settingsBtn.onclick = e => {
  e.stopPropagation();
  closeTopDrops(); closeNew();
  if (settingsMenu.classList.contains('open')) { closeSettings(); return; }
  const r = settingsBtn.getBoundingClientRect();
  settingsMenu.style.top = (r.bottom + 6) + 'px';
  settingsMenu.style.right = Math.max(8, innerWidth - r.right) + 'px';
  settingsMenu.classList.add('open'); settingsBtn.setAttribute('aria-expanded','true');
};
settingsMenu.addEventListener('click', closeSettings);
// 第二行合并下拉开关：我的文件/类型，点按钮展开/收起，点菜单项、外部或 Esc 收起，互斥
const topDrops = [['viewbtn','viewmenu'],['typebtn','typemenu'],['sortbtn','sortmenu']].map(([b,m]) =>
  [document.getElementById(b), document.getElementById(m)]);
topDrops.forEach(([,m]) => document.body.append(m));  // 同上，脱离顶栏层级/横滑裁剪，完整显示在卡片上层
function closeTopDrops(){ topDrops.forEach(([b,m]) => {
  m.classList.remove('open'); b.setAttribute('aria-expanded','false'); }); }
topDrops.forEach(([btn, menu]) => {
  btn.onclick = e => {
    e.stopPropagation();
    const was = menu.classList.contains('open');
    closeTopDrops(); closeSettings(); closeNew();
    if (was) return;
    const r = btn.getBoundingClientRect();
    menu.style.top = (r.bottom + 6) + 'px';
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - 202)) + 'px';
    menu.classList.add('open'); btn.setAttribute('aria-expanded','true');
  };
  menu.addEventListener('click', closeTopDrops);
});
// 纯「+」悬浮按钮开关：点按钮向上展开/收起菜单，点菜单项、点外部或 Esc 收起
const newBtn = document.getElementById('newbtn');
const newMenu = document.getElementById('newmenu');
document.body.append(newMenu);
function closeNew(){ newMenu.classList.remove('open'); newBtn.setAttribute('aria-expanded','false'); }
newBtn.onclick = e => {
  e.stopPropagation();
  if (newMenu.classList.contains('open')) { closeNew(); return; }
  closeSettings(); closeTopDrops();
  const r = newBtn.getBoundingClientRect();
  newMenu.style.top = 'auto'; newMenu.style.left = 'auto';
  newMenu.style.bottom = (innerHeight - r.top + 10) + 'px';  // 菜单向上展开
  newMenu.style.right = Math.max(12, innerWidth - r.right) + 'px';
  newMenu.classList.add('open'); newBtn.setAttribute('aria-expanded','true');
};
newMenu.addEventListener('click', closeNew);
document.addEventListener('click', e => {
  if (!settingsMenu.contains(e.target)) closeSettings();
  if (!newMenu.contains(e.target)) closeNew();
  if (!topDrops.some(([,m]) => m.contains(e.target))) closeTopDrops();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSettings(); closeNew(); closeTopDrops(); } });
document.getElementById('logoutbtn').onclick = logout;
document.getElementById('acclogout').onclick = logout;
let isAdmin = false;
async function loadAccount() {
  const d = await (await api('/api/account')).json();
  isAdmin = !!d.is_admin;
  document.getElementById('logsbtn').style.display = isAdmin ? '' : 'none';
  userRoot = d.root || '';
  if (!isAdmin && d.root && !folder) folder = d.root;
  return d;
}
document.getElementById('accountbtn').onclick = async () => {
  const d = await loadAccount();
  document.getElementById('accuser').value = d.username || 'admin';
  document.getElementById('accuser').disabled = !isAdmin;
  document.getElementById('acccur').value = '';
  document.getElementById('accnew').value = '';
  document.getElementById('usermgmt').style.display = isAdmin ? '' : 'none';
  if (isAdmin) renderUsers();
  document.getElementById('accountdlg').showModal();
};
async function renderUsers() {
  const d = await (await api('/api/users')).json();
  document.getElementById('userslist').innerHTML = d.users.length
    ? d.users.map(u => `<div style="border-top:1px solid var(--line);padding:8px 0">
        <strong>${esc(u.username)}</strong>
        <span class="mut">根文件夹 ${esc(u.root)}</span><br>
        <button onclick="resetUser('${esc(u.username)}')">重置密码</button>
        <button class="danger" onclick="deleteUser('${esc(u.username)}')">删除子账号</button></div>`).join('')
    : '<p class="mut">暂无子账号</p>';
}
document.getElementById('adduser').onclick = async () => {
  await api('/api/users', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username: document.getElementById('newuser').value.trim(),
      password: document.getElementById('newuserpass').value})});
  document.getElementById('newuser').value = '';
  document.getElementById('newuserpass').value = '';
  toast('子账号已创建'); renderUsers();
};
async function resetUser(name) {
  const password = prompt('给子账号「' + name + '」设置新密码（至少 6 位）');
  if (!password) return;
  await api('/api/users/' + encodeURIComponent(name) + '/reset',
    {method: 'POST', headers: {'Content-Type': 'application/json'},
     body: JSON.stringify({password})});
  toast('密码已重置，该子账号需重新登录');
}
async function deleteUser(name) {
  if (!await confirmBox('删除子账号',
      `确定删除子账号「${name}」？账号删除，其文件保留在原文件夹。`, '删除')) return;
  await api('/api/users/' + encodeURIComponent(name), {method: 'DELETE'});
  toast('子账号已删除'); renderUsers();
}
document.getElementById('acccancel').onclick = () =>
  document.getElementById('accountdlg').close();
document.getElementById('accok').onclick = async () => {
  const r = await api('/api/account', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username: document.getElementById('accuser').value.trim(),
      current_password: document.getElementById('acccur').value,
      new_password: document.getElementById('accnew').value})});
  const d = await r.json();
  token = d.token; localStorage.setItem('fs_token', token);
  document.getElementById('accountdlg').close();
  toast('账号已更新，旧凭据已失效');
};
// 外链分享：生成链接（有效期/提取密码）、复制、分享管理与撤销
// 私有端口部署时当前 URL 带 ?_token= 平台令牌，生成的分享链接一并带上，
// 否则对方打开会被平台私有链接拦截；无平台令牌的普通部署链接不变。
function shareLink(path) {
  const pt = new URLSearchParams(location.search).get('_token');
  return location.origin + path + (pt ? '?_token=' + encodeURIComponent(pt) : '');
}
let shareTarget = null;
function shareDialog(kind, target, name) {
  shareTarget = {kind, target};
  document.getElementById('sharetitle').textContent = '外链分享「' + name + '」';
  document.getElementById('sharepwd').value = '';
  document.getElementById('shareresult').style.display = 'none';
  document.getElementById('sharecopy').style.display = 'none';
  document.getElementById('shareok').style.display = '';
  document.getElementById('sharedlg').showModal();
}
document.getElementById('sharecancel').onclick = () =>
  document.getElementById('sharedlg').close();
document.getElementById('shareok').onclick = async () => {
  const body = {kind: shareTarget.kind,
    days: +document.getElementById('sharedays').value,
    max_downloads: +document.getElementById('sharemax').value || 0,
    password: document.getElementById('sharepwd').value};
  if (shareTarget.kind === 'file') body.file_id = shareTarget.target;
  else body.folder = shareTarget.target;
  const d = await (await api('/api/shares', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body)})).json();
  const link = shareLink(d.share.path);
  document.getElementById('sharelink').value = link;
  document.getElementById('sharenote').textContent =
    (d.share.expires_at ? '有效期至 ' + when(d.share.expires_at) : '永久有效')
    + (d.share.has_password ? ' · 需提取密码' : ' · 无需密码')
    + (d.share.max_downloads ? ` · 限下载 ${d.share.max_downloads} 次` : '')
    + ' · 打开无需登录，扫码也可打开';
  document.getElementById('shareqr').innerHTML = qrSvg(link);
  document.getElementById('shareresult').style.display = '';
  document.getElementById('sharecopy').style.display = '';
  document.getElementById('shareok').style.display = 'none';
};
document.getElementById('sharecopy').onclick = async () => {
  const input = document.getElementById('sharelink');
  try { await navigator.clipboard.writeText(input.value); toast('链接已复制'); }
  catch (e) { input.select(); document.execCommand('copy'); toast('链接已复制'); }
};
async function showShares() {
  const d = await (await api('/api/shares')).json();
  const el = document.getElementById('shareslist');
  if (!d.shares.length) {
    el.innerHTML = '<p class="mut">暂无分享。在文件或文件夹菜单里点「外链分享」生成。</p>';
  } else {
    el.innerHTML = d.shares.map(s => `<div style="border-top:1px solid var(--line);padding:10px 0">
      <div class="name">${s.kind === 'folder' ? '📁' : '📄'} ${esc(s.name)}
      ${s.valid ? '' : '<span class="badge">已失效：' + esc(s.invalid_reason || '') + '</span>'}</div>
      <div class="mut">${s.expires_at ? '有效期至 ' + when(s.expires_at) : '永久有效'}
      · ${s.has_password ? '需提取密码' : '无需密码'}
      · 已下载 ${s.downloads || 0}${s.max_downloads ? ' / ' + s.max_downloads + ' 次' : ' 次'}
      · 创建于 ${when(s.created_at)}</div>
      <div style="margin:6px 0">${qrSvg(shareLink(s.path))}</div>
      <input readonly value="${esc(shareLink(s.path))}" style="width:100%;padding:8px 10px;margin:6px 0;border:1px solid var(--menu-line);border-radius:10px;background:var(--menu-field);color:var(--menu-ink)">
      <button onclick="copyShare(this)">复制链接</button>
      <button class="danger" onclick="revokeShare('${s.token}')">撤销链接</button></div>`).join('');
  }
  document.getElementById('sharesdlg').showModal();
}
async function copyShare(btn) {
  const input = btn.parentElement.querySelector('input');
  try { await navigator.clipboard.writeText(input.value); toast('链接已复制'); }
  catch (e) { input.select(); document.execCommand('copy'); toast('链接已复制'); }
}
async function revokeShare(token) {
  if (!await confirmBox('撤销分享', '确定撤销这个分享链接？撤销后链接立即失效。', '撤销')) return;
  await api('/api/shares/' + token, {method: 'DELETE'});
  document.getElementById('sharesdlg').close(); showShares();
}
document.getElementById('sharesbtn').onclick = showShares;
// 二维码（qrcode-generator, MIT）
function qrSvg(text) {
  try {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const qr = qrcode(0, 'M');
    qr.addData(text); qr.make();
    return '<span class="qrbox">' + qr.createSvgTag(4, 8) + '</span>';
  } catch (e) { return ''; }
}
// 压缩包预览/解压
let zipTarget = null;
async function zipDialog(id, name) {
  zipTarget = id;
  document.getElementById('zipname').textContent = '压缩包「' + name + '」';
  const d = await (await api(`/api/files/${id}/ziplist`)).json();
  document.getElementById('ziplist').innerHTML =
    `<p class="mut">共 ${d.count} 个条目，解压到同名文件夹</p>`
    + '<table><tr><th>名称</th><th>大小</th></tr>'
    + d.entries.map(e => `<tr><td class="name">${e.is_dir ? '📁 ' : ''}${esc(e.name)}</td><td>${e.is_dir ? '' : fmt(e.size)}</td></tr>`).join('')
    + '</table>';
  document.getElementById('zipdlg').showModal();
}
document.getElementById('zipok').onclick = async () => {
  const d = await (await api(`/api/files/${zipTarget}/unzip`,
    {method: 'POST', headers: {'Content-Type': 'application/json'},
     body: '{}'})).json();
  document.getElementById('zipdlg').close();
  toast(`解压完成：${d.extracted} 个文件到 ${d.folder}`
    + (d.skipped.length ? `，跳过 ${d.skipped.length}` : ''));
  go(d.folder);
};
// 备注/标签
let noteTarget = null;
function noteDialog(id, f) {
  noteTarget = id;
  document.getElementById('noteinput').value = f.note || '';
  document.getElementById('taginput').value = (f.tags || []).join(', ');
  document.getElementById('notedlg').showModal();
}
document.getElementById('noteok').onclick = async () => {
  await api(`/api/files/${noteTarget}/note`, {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({note: document.getElementById('noteinput').value,
      tags: document.getElementById('taginput').value})});
  document.getElementById('notedlg').close(); toast('备注已保存'); refresh();
};
// 共享文件夹给子账号
let fshTarget = null;
async function folderShareDialog(path, name) {
  fshTarget = path;
  document.getElementById('fshname').textContent = '共享文件夹「' + name + '」给子账号';
  const d = await (await api('/api/folder-shares')).json();
  const sel = document.getElementById('fshuser');
  sel.innerHTML = d.users.length
    ? d.users.map(u => `<option>${esc(u)}</option>`).join('')
    : '<option value="">（暂无子账号，先在账号设置里创建）</option>';
  renderFolderShares(d.shares);
  document.getElementById('fshdlg').showModal();
}
function renderFolderShares(shares) {
  const mine = shares.filter(x => x.folder === fshTarget);
  document.getElementById('fshlist').innerHTML = mine.length
    ? mine.map(x => `<div style="border-top:1px solid var(--line);padding:8px 0">
        ${esc(x.username)} · ${x.mode === 'write' ? '可读写' : '只读'}
        <button onclick="unshareFolder('${esc(x.username)}')">取消共享</button></div>`).join('')
    : '<p class="mut">这个文件夹还没共享给任何子账号</p>';
}
document.getElementById('fshok').onclick = async () => {
  const username = document.getElementById('fshuser').value;
  if (!username) return alert('先创建子账号');
  await api('/api/folder-shares', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({folder: fshTarget, username,
      mode: document.getElementById('fshmode').value})});
  toast('已共享');
  const d = await (await api('/api/folder-shares')).json();
  renderFolderShares(d.shares);
};
async function unshareFolder(username) {
  await api('/api/folder-shares', {method: 'DELETE',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({folder: fshTarget, username})});
  toast('已取消共享');
  const d = await (await api('/api/folder-shares')).json();
  renderFolderShares(d.shares);
}
// 操作日志（管理员）
async function showLogs() {
  const type = document.getElementById('logtype').value;
  const d = await (await api('/api/logs?type=' + encodeURIComponent(type))).json();
  document.getElementById('logslist').innerHTML = d.logs.length
    ? '<table><tr><th>时间</th><th>用户</th><th>操作</th><th>详情</th></tr>'
      + d.logs.map(x => `<tr><td class="mut">${when(x.ts)}</td><td>${esc(x.user)}</td>
          <td>${esc(x.action)}</td><td class="name">${esc(x.detail)}</td></tr>`).join('')
      + '</table>'
    : '<p class="mut">暂无日志</p>';
}
document.getElementById('logsbtn').onclick = () => {
  showLogs(); document.getElementById('logsdlg').showModal(); };
document.getElementById('logtype').addEventListener('change', showLogs);
// 多选开关：默认点击打开（文件预览/进文件夹）、不显示复选框；
// 点「多选」后显示复选框、点击文件/文件夹为选择、再点取消，双击或三点菜单仍可打开
document.getElementById('content').addEventListener('click', e => {
  if (e.target.closest('button,input,a')) return;
  const row = e.target.closest('[data-file],[data-folder]');
  if (!row) return;
  if (!selectMode) {
    if (row.dataset.file) preview(row.dataset.file);
    else go(row.dataset.folder);
    return;
  }
  const box = row.querySelector('.sel,.selfolder');
  if (!box) return;
  box.checked = !box.checked;
  updateBatch();
});
document.getElementById('content').addEventListener('dblclick', e => {
  if (!selectMode) return;  // 默认单击已打开，避免双击重复打开
  if (e.target.closest('button,input')) return;
  const row = e.target.closest('[data-file],[data-folder]');
  if (!row) return;
  e.preventDefault();
  if (row.dataset.file) preview(row.dataset.file);
  else go(row.dataset.folder);
});
// 右键菜单 + 快捷键
document.getElementById('content').addEventListener('contextmenu', e => {
  const row = e.target.closest('[data-file],[data-folder]');
  if (!row) return;
  e.preventDefault();
  if (row.dataset.file) {
    const box = row.querySelector('.sel');
    if (selectMode && box && !box.checked) { box.checked = true; updateBatch(); }
    fileMenu(row.dataset.file);
  } else {
    folderMenu(row.dataset.folder, row.dataset.fname, +row.dataset.fcount);
  }
});
let clipboard = [];
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (['input', 'textarea', 'select'].includes(tag)
      || document.querySelector('dialog[open]')) {
    if (e.key === 'Escape') clearSel();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    if (!selectMode) setSelectMode(true);
    allSelBoxes().forEach(x => x.checked = true);
    updateBatch();
  } else if (e.key === 'F2') {
    const id = selected()[0]; if (!id) return;
    e.preventDefault();
    const f = lastFiles.find(x => x.id === id);
    if (f) renameF(id, f.name);
  } else if (e.key === 'Delete') {
    if (selected().length) { e.preventDefault(); batchTrash(); }
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    if (!selected().length) return;
    e.preventDefault();
    batchCopy();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
    if (!clipboard.length) return;
    e.preventDefault();
    (async () => {
      if (!await confirmBox('粘贴确认',
          `确定把 ${clipboard.length} 个文件复制到当前文件夹${destLabel(folder)}？`,
          '确定复制')) return;
      let ok = 0, skip = 0;
      for (const id of clipboard) {
        const d = await (await api(`/api/files/${id}/copy`, {method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({folder})})).json();
        if (d.status === 'skipped') skip++; else ok++;
      }
      toast(`粘贴完成：${ok} 个` + (skip ? `，重复跳过 ${skip}` : ''));
      refresh();
    })();
  } else if (e.key === 'Escape') {
    if (selectMode) setSelectMode(false); else clearSel();
  }
});
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {});
renderFilters();
ensureLogin().then(loadAccount).then(refresh);
</script></body></html>
"""


SHARE_HTML = r"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>外链分享 · Muse 文件系统</title>
<style>
:root{--bg:#f7efe0;--card:#fffaf1;--ink:#3a2e28;--mut:#8a7668;--line:#e8dcc8;
--blue:#8e2f3c;--blue2:#c96f4a;--soft:#f6e3d3;--header:rgba(255,250,241,.85);
--markbg:#ffdf7e;--markink:#3d3200;--shadow:0 4px 20px rgba(80,70,50,.10),0 1px 3px rgba(80,70,50,.08);--menu:#fffdf8;--menu-ink:#2b2b2e;--menu-mut:#6e6a5e;--menu-line:#cbbfa3;--menu-hover:#f1e9d8;--menu-field:#f3ecdc;--menu-shadow:0 18px 48px rgba(80,70,50,.26),0 3px 10px rgba(80,70,50,.16);--danger:#b42318;--danger-bg:#f9e9e6;--danger-solid:#b42318;}
@media (prefers-color-scheme:dark){:root{--bg:#1c1c1e;--card:#2c2c2e;--ink:#f5f5f7;
--mut:#98989f;--line:#3a3a3c;--soft:#1c3557;--header:rgba(28,28,30,.82);--markbg:#7a5c00;--markink:#fff3c4;--shadow:0 6px 24px rgba(0,0,0,.45);--menu:#2e3542;--menu-ink:#f2f4f8;--menu-mut:#aeb6c4;--menu-line:#49536a;--menu-hover:#3b4457;--menu-field:#242b37;--menu-shadow:0 20px 52px rgba(0,0,0,.55),0 3px 12px rgba(0,0,0,.40);--danger:#f0988d;--danger-bg:#463036;--danger-solid:#c2504a;}}
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
margin:0;background:var(--bg);color:var(--ink)}
main{max-width:860px;margin:0 auto;padding:28px 16px 80px}
.card{background:var(--card);border:1px solid var(--line);border-radius:24px;
box-shadow:var(--shadow);padding:24px}
h1{font-size:22px;margin:0 0 6px;word-break:break-all}
.mut{color:var(--mut);font-size:13px}
button{border:1px solid var(--menu-line);border-radius:10px;background:var(--menu);
color:var(--menu-ink);padding:8px 16px;cursor:pointer;font-size:14px;box-shadow:0 2px 8px rgba(80,70,50,.08)}
button:hover{background:var(--menu-hover)}
button.primary{background:linear-gradient(135deg,#d98a5f,#c96f4a);
color:#fff;border:0;font-weight:600}
input{width:100%;padding:12px 14px;margin:10px 0;border:1px solid var(--menu-line);
border-radius:12px;background:var(--menu-field);color:var(--menu-ink);font-size:15px}
table{width:100%;border-collapse:collapse;margin-top:14px}
td,th{padding:11px 10px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}
.name{word-break:break-all}
a{color:var(--blue);text-decoration:none;cursor:pointer}
#preview{margin-top:16px}
#preview audio,#preview video{display:block;width:100%}
#preview audio{height:54px}
#pvbar{position:relative;width:100%;height:6px;border-radius:99px;
background:#e5e7eb;overflow:hidden}
#pvbuf,#pvplayed{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:99px;
transition:width .25s}
#pvbuf{background:#9ca3af}
#pvplayed{background:#2563eb}
/* 音频单条：去掉原生 audio 进度条，只剩一条合并条，蓝色=已播放、灰色=已缓冲；
   自带播放/暂停按钮，点条跳转，与底层同宽 */
.pvaudioplayer{display:flex;align-items:center;gap:12px;width:100%}
.pvplaybtn{flex:none;width:48px;height:48px;border-radius:50%;border:0;
background:#2563eb;color:#fff;font-size:19px;line-height:1;cursor:pointer;
display:flex;align-items:center;justify-content:center;padding:0}
.pvplaybtn:hover{background:#1d4ed8}
.pvaudiotime{flex:none;font-size:13px;color:var(--mut,#6e6e73);
font-variant-numeric:tabular-nums;white-space:nowrap}
.pvaudiobar{position:relative;flex:1;min-width:0;height:10px;border-radius:99px;
background:#e5e7eb;overflow:hidden;cursor:pointer}
.pvaudiobar i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:99px;
transition:width .25s}
.pvaudiobar .abuf{background:#9ca3af}
.pvaudiobar .aplayed{background:#2563eb}
/* 音量调节：进度条后静音按钮+滑杆 */
.pvvolwrap{flex:none;display:flex;align-items:center;gap:6px}
.pvvolbtn{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:transparent;
color:var(--mut,#6e6e73);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.pvvolbtn:hover{background:rgba(37,99,235,.12);color:#2563eb}
/* 视频单条：去掉上方合并条与原生控制条，下方只留一条合并条，蓝色=已播放、灰色=已缓冲 */
.pvvideoplayer{position:relative;background:#000;border-radius:12px;overflow:hidden}
.pvvideoplayer video{display:block;width:100%;object-fit:contain}
.pvvideoctrl{position:absolute;left:0;right:0;bottom:0;z-index:3;margin:0;
padding:28px 14px calc(10px + env(safe-area-inset-bottom));
background:linear-gradient(transparent,rgba(0,0,0,.72));transition:opacity .2s}
.pvvideoctrl .pvaudiotime{color:rgba(255,255,255,.88)}
.pvvideoctrl .pvvolbtn,.pvvideoctrl .pvfsbtn{color:rgba(255,255,255,.88)}
.pvvideoctrl .pvaudiobar{background:rgba(255,255,255,.28)}
.pvfsbtn{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:transparent;
color:var(--mut,#6e6e73);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.pvfsbtn:hover{background:rgba(37,99,235,.12);color:#2563eb}
.pvvideoplayer:fullscreen{background:#000;display:flex;flex-direction:column;justify-content:center}
.pvvideoplayer:fullscreen video{max-height:calc(100dvh - 76px)!important}
.pvvideoplayer:fullscreen{border-radius:0}
.pvvideoplayer:fullscreen video{max-height:none!important;height:100%}
input.pvvol{flex:none;width:84px;margin:0;padding:0;border:0;background:transparent;
accent-color:#2563eb;cursor:pointer;height:auto}
@media (max-width:640px){input.pvvol{width:52px}.pvaudioplayer{gap:8px}}
/* 音乐文件信息：进度条最下边一行，与后面的菜单同一行（信息靠左、菜单靠右），不显示文件名 */
.pvaudioinfo{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:10px;
padding-top:10px;border-top:1px solid var(--line,#e8dcc8);
font-size:13px;line-height:1.6;color:var(--mut,#6e6e73);word-break:break-all}
.pvaudioinfo .pvmeta{flex:1;min-width:220px;display:flex;flex-wrap:wrap;column-gap:18px;row-gap:2px}
.pvaudioinfo .pvmenuslot{flex:none;display:flex;gap:10px;align-items:center;margin-left:auto}
.pvaudioinfo #pvfoot{margin:0}
@media (max-width:640px){.pvaudioinfo .pvmeta{min-width:160px}}
#pvbar.indet #pvbuf{width:100%;animation:pvpulse 1.1s ease-in-out infinite}
@keyframes pvpulse{50%{opacity:.12}}
#preview img{display:block;margin:0 auto;max-width:100%;max-height:75dvh;width:auto;height:auto;object-fit:contain;border-radius:16px}
#preview pre{white-space:pre-wrap;word-break:break-all;background:var(--bg);
border-radius:12px;padding:16px;max-height:60vh;overflow:auto}
.err{color:var(--danger)}
@media (max-width:640px){main{padding:14px 10px 60px}.card{padding:16px}
h1{font-size:18px;word-break:normal;overflow-wrap:anywhere}
td,th{padding:9px 6px}.name{word-break:normal;overflow-wrap:anywhere}}
</style></head><body><main>
<div class="card" id="box"><p class="mut">正在打开分享…</p></div>
</main><script>
const token = location.pathname.split('/').filter(Boolean).pop();
// 私有端口部署（如 InstaBox）靠 URL 里的 ?_token= 平台令牌放行，
// 分享页内的预览/下载/文件夹浏览请求必须透传，否则分项打开会被平台拦截。
const platformToken = new URLSearchParams(location.search).get('_token') || '';
const withPlatform = url => platformToken
  ? url + (url.includes('?') ? '&' : '?') + '_token=' + encodeURIComponent(platformToken)
  : url;
let pwd = sessionStorage.getItem('share_pwd_' + token) || '';
let shareTicket = '';
let info = null, curFolder = '';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n < 1024 ? n + '\u00a0B' : n < 1048576 ? (n/1024).toFixed(1) + '\u00a0KB'
  : n < 1073741824 ? (n/1048576).toFixed(1) + '\u00a0MB' : (n/1073741824).toFixed(2) + '\u00a0GB';
async function sapi(path, opts) {
  opts = opts || {};
  opts.headers = pwd ? {'X-Share-Password': pwd} : {};
  return fetch(withPlatform('/api/share/' + token + path), opts);
}
async function load() {
  const box = document.getElementById('box');
  const r = await sapi('');
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && d.need_password) return askPassword('');
  if (!r.ok) { box.innerHTML = '<h1>分享不可用</h1><p class="err">' +
    esc(d.error || '链接失效') + '</p><p class="mut">Muse 文件系统 · 外链分享</p>'; return; }
  info = d; shareTicket = d.ticket || shareTicket;
  document.title = d.name + ' · 外链分享';
  if (d.kind === 'file') renderFile(); else { curFolder = ''; renderFolder(''); }
}
function askPassword(err) {
  document.getElementById('box').innerHTML = `<h1>外链分享</h1>
    <p class="mut">这个分享需要提取密码</p>
    <input id="pwd" type="password" placeholder="提取密码">
    <p class="err">${esc(err)}</p>
    <button class="primary" onclick="verify()">打开</button>`;
  document.getElementById('pwd').onkeydown = e => { if (e.key === 'Enter') verify(); };
  document.getElementById('pwd').focus();
}
async function verify() {
  pwd = document.getElementById('pwd').value;
  const r = await fetch(withPlatform('/api/share/' + token + '/verify'), {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({password: pwd})});
  if (!r.ok) { const d = await r.json().catch(() => ({}));
    return askPassword(d.error || '提取密码不对'); }
  const vd = await r.json().catch(() => ({}));
  shareTicket = vd.ticket || shareTicket;
  sessionStorage.setItem('share_pwd_' + token, pwd);
  load();
}
function head() {
  return `<h1>${info.kind === 'folder' ? '📁' : '📄'} ${esc(info.name)}</h1>
  <p class="mut">Muse 文件系统 · 外链分享 · ${fmt(info.size)}
  ${info.expires_at ? ' · 有效期至 ' + new Date(info.expires_at * 1000).toLocaleString() : ' · 永久有效'}</p>`;
}
function renderFile() {
  document.getElementById('box').innerHTML = head() +
    `<p><button class="primary" onclick="dl('/download','${esc(info.name)}')">下载</button>
     <button onclick="preview()">预览</button></p><div id="preview"></div>`;
}
async function renderFolder(folder) {
  curFolder = folder;
  const r = await sapi('/list' + (folder ? '?folder=' + encodeURIComponent(folder) : ''));
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { document.getElementById('box').innerHTML = head() +
    '<p class="err">' + esc(d.error || '打开失败') + '</p>'; return; }
  const root = d.root;
  let crumbs = `<a onclick="renderFolder('')">根目录</a>`;
  if (d.folder !== root) {
    const rel = d.folder.slice(root.length + 1).split('/');
    let acc = root;
    for (const p of rel) { acc += '/' + p;
      crumbs += ` / <a onclick="renderFolder('${esc(acc)}')">${esc(p)}</a>`; }
  }
  document.getElementById('box').innerHTML = head() +
    `<p>${crumbs} <span style="float:right">
     <button class="primary" onclick="dl('/zip${d.folder ? '?folder=' + encodeURIComponent(d.folder) : ''}','${esc(info.name)}.zip')">打包下载</button></span></p>
     <table><tr><th>名称</th><th>大小</th><th>操作</th></tr>`
    + d.folder_details.map(f => `<tr><td class="name">📁 <a onclick="renderFolder('${esc(f.path)}')">${esc(f.name)}</a>
        <div class="mut">${f.file_count} 个文件</div></td><td>${fmt(f.size)}</td><td></td></tr>`).join('')
    + d.files.map(f => `<tr><td class="name">📄 ${esc(f.name)}</td><td>${fmt(f.size)}</td>
        <td><button onclick="preview('${f.id}','${esc(f.name)}',${f.size || 0})">预览</button>
        <button onclick="dl('/download?file_id=${f.id}','${esc(f.name)}')">下载</button></td></tr>`).join('')
    + '</table><div id="preview"></div>';
}
async function dl(path, name) {
  const r = await sapi(path);
  if (!r.ok) { const d = await r.json().catch(() => ({}));
    alert('下载失败：' + (d.error || r.status)); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob()); a.download = name; a.click();
}
// 分享页预览同样有进度/取消/重试：非媒体流式读取算进度，媒体看缓冲。
let pvCtrl = null;
async function preview(fileId, name, size) {
  if (pvCtrl) pvCtrl.abort();
  const ext = (name || info.name || '').split('.').pop().toLowerCase();
  const url = withPlatform('/api/share/' + token + '/preview'
    + '?ticket=' + encodeURIComponent(shareTicket)
    + (fileId ? '&file_id=' + fileId : ''));
  const el = document.getElementById('preview');
  const barHtml = '<div id="pvbar"><i id="pvbuf"></i><i id="pvplayed"></i></div>'
    + '<p class="mut" id="pvnote">正在加载预览…</p>'
    + '<p><button id="pvcancel">取消加载</button> '
    + '<button id="pvretry" style="display:none">重试</button></p>';
  el.innerHTML = barHtml;
  const setPv = (pct, note, playedPct) => {
    const bar = document.getElementById('pvbar');
    if (!bar) return;
    bar.classList.toggle('indet', pct === null);
    if (pct !== null) document.getElementById('pvbuf').style.width =
      Math.max(0, Math.min(100, pct)) + '%';
    document.getElementById('pvplayed').style.width =
      Math.max(0, Math.min(100, playedPct ?? pct ?? 0)) + '%';
    if (note !== undefined) document.getElementById('pvnote').textContent = note;
  };
  const failPv = msg => {
    setPv(0, msg);
    const nt = document.getElementById('pvnote');
    if (nt) nt.style.display = '';
    const rt = document.getElementById('pvretry');
    const cc = document.getElementById('pvcancel');
    if (rt) { rt.style.display = ''; rt.onclick = () => preview(fileId, name, size); }
    if (cc) cc.style.display = 'none';
  };
  pvCtrl = new AbortController();
  document.getElementById('pvcancel').onclick = () => {
    if (pvCtrl) pvCtrl.abort();
    const m = el.querySelector('video, audio');
    if (m) { m.pause(); m.removeAttribute('src'); m.load(); }
    failPv('已取消加载，可重试。');
  };
  const isVideo = ['mp4','mov','webm','m4v','mpg','mpeg','3gp'].includes(ext);
  const isAudio = ['mp3','wav','ogg','m4a','aac','flac'].includes(ext);
  if (isVideo || isAudio) {
    if (isAudio || isVideo) {  // 音视频去掉上方进度条，单条放下方
      document.getElementById('pvbar').style.display = 'none';
      document.getElementById('pvnote').style.display = 'none';
    }
    const audioInfo = '<div class="pvaudioinfo"><span class="pvmeta">'
      + '<span>格式：' + esc((ext || '').toUpperCase() || '音频') + '</span>'
      + '<span class="pvbitrate">比特率：—</span>'
      + ((size || (!fileId && info.size)) ? '<span>大小：' + fmt(size || info.size) + '</span>' : '')
      + '</span><span class="pvmenuslot"></span></div>';
    el.insertAdjacentHTML('beforeend', isVideo
      ? '<div class="pvvideoplayer"><video autoplay playsinline style="max-height:70vh;background:#000;border-radius:12px" src="' + url + '"></video>'
        + '<div class="pvaudioplayer pvvideoctrl"><button type="button" class="pvplaybtn" aria-label="播放"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="#fff"/></svg></button><div class="pvaudiobar" role="progressbar" aria-label="视频缓冲与播放进度"><i class="abuf"></i><i class="aplayed"></i></div><span class="pvaudiotime">0:00 / 0:00</span><span class="pvvolwrap"><button type="button" class="pvvolbtn" aria-label="静音" title="静音/恢复"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="pvvolwaves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="pvvolx" d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" style="display:none"/></svg></button><input type="range" class="pvvol" min="0" max="100" value="100" aria-label="音量" title="音量"></span><button type="button" class="pvfsbtn" aria-label="全屏" title="全屏"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>' + '</div>'
      : '<div class="pvaudioplayer">'
        + '<button type="button" class="pvplaybtn" aria-label="播放"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="#fff"/></svg></button>'
        + '<audio autoplay style="display:none" src="' + url + '"></audio>'
        + '<div class="pvaudiobar" role="progressbar" aria-label="音频缓冲与播放进度">'
        + '<i class="abuf"></i><i class="aplayed"></i></div>'
        + '<span class="pvaudiotime">0:00 / 0:00</span>'
        + '<span class="pvvolwrap">' + '<button type="button" class="pvvolbtn" aria-label="静音" title="静音/恢复"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="pvvolwaves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="pvvolx" d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" style="display:none"/></svg></button>' + '<input type="range" class="pvvol" min="0" max="100" value="100" aria-label="音量" title="音量">' + '</span>'  + '</div>' + audioInfo);
    const m = el.querySelector('video, audio');
    if (isAudio) {  // 菜单(取消/重试)挪到信息行同行 + 比特率
      const slot = el.querySelector('.pvmenuslot');
      if (slot) { const cc = document.getElementById('pvcancel');
        const rt = document.getElementById('pvretry');
        if (cc) slot.appendChild(cc); if (rt) slot.appendChild(rt); }
      const bel = el.querySelector('.pvbitrate');
      const bsize = size || (!fileId && info.size) || 0;
      const bupd = () => { if (bel && bsize && m.duration
          && isFinite(m.duration) && m.duration > 0) {
        const kbps = bsize * 8 / m.duration / 1000;
        bel.textContent = '比特率：' + (kbps >= 1000
          ? (kbps / 1000).toFixed(2) + ' Mbps' : Math.round(kbps) + ' kbps'); } };
      ['loadedmetadata','durationchange','canplay'].forEach(ev =>
        m.addEventListener(ev, bupd));
      bupd();
    }
    setPv(null, '正在缓冲…', 0);
    const mediaBar = () => {
      try {
        if (!m.duration) return;
        const buf = m.buffered.length ? Math.min(100,
          m.buffered.end(m.buffered.length - 1) / m.duration * 100) : 0;
        const played = Math.min(100, m.currentTime / m.duration * 100);
        setPv(buf, '已缓冲 ' + Math.round(buf) + '% · 已播放 ' +
          Math.round(played) + '%', played);
        const ab = el.querySelector('.pvaudiobar');
        if (ab) { ab.querySelector('.abuf').style.width = buf + '%';
          ab.querySelector('.aplayed').style.width = played + '%'; }
        const tm = el.querySelector('.pvaudiotime');
        if (tm) { const ft = s => { s = Math.max(0, Math.floor(s || 0));
          return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
          tm.textContent = ft(m.currentTime) + ' / ' + ft(m.duration); }
      } catch (e) {}
    };
    const abEl = el.querySelector('.pvaudiobar');
    if (abEl) abEl.onclick = ev => {  // 点单条合并进度条跳转
      if (!m.duration) return;
      const r = abEl.getBoundingClientRect();
      m.currentTime = Math.max(0, Math.min(1,
        (ev.clientX - r.left) / r.width)) * m.duration;
    };
    const playBtn = el.querySelector('.pvplaybtn');
    if (playBtn) {  // 自带播放/暂停（原生条已去掉）
      const syncBtn = () => { playBtn.innerHTML = m.paused
          ? '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="#fff"/></svg>'
          : '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="4" width="3.5" height="12" rx="1" fill="#fff"/><rect x="11.5" y="4" width="3.5" height="12" rx="1" fill="#fff"/></svg>';
        playBtn.setAttribute('aria-label', m.paused ? '播放' : '暂停'); };
      playBtn.onclick = () => { if (m.paused) m.play().catch(() => {});
        else m.pause(); };
      ['play','pause','ended'].forEach(ev => m.addEventListener(ev, syncBtn));
      syncBtn();
    }
    const fsBtn = el.querySelector('.pvfsbtn');
    if (fsBtn) {  // 全屏（整块播放器进全屏，下方单条仍在）；点视频播放/暂停
      fsBtn.onclick = () => { const w = el.querySelector('.pvvideoplayer');
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (w && w.requestFullscreen) w.requestFullscreen().catch(() => {
          if (m.webkitEnterFullscreen) m.webkitEnterFullscreen(); });
        else if (m.webkitEnterFullscreen) m.webkitEnterFullscreen(); };
      m.addEventListener('click', () => { if (m.paused) m.play().catch(() => {});
        else m.pause(); });
    }
    const volBtn = el.querySelector('.pvvolbtn');
    const volSlider = el.querySelector('.pvvol');
    if (volBtn && volSlider) {  // 音量滑杆 + 静音/恢复（记住上次音量）
      let lastVol = 1;
      try { const sv = parseFloat(localStorage.getItem('pv-volume'));
        if (!isNaN(sv)) { m.volume = Math.max(0, Math.min(1, sv));
          if (m.volume > 0) lastVol = m.volume; } } catch (e) {}
      const syncVol = () => {
        volSlider.value = Math.round((m.muted ? 0 : m.volume) * 100);
        const off = m.muted || m.volume === 0;
        volBtn.querySelector('.pvvolwaves').style.display = off ? 'none' : '';
        volBtn.querySelector('.pvvolx').style.display = off ? '' : 'none';
        volBtn.setAttribute('aria-label', off ? '恢复音量' : '静音');
      };
      volSlider.oninput = () => { m.volume = volSlider.value / 100;
        m.muted = m.volume === 0; if (m.volume > 0) lastVol = m.volume;
        try { localStorage.setItem('pv-volume', String(m.volume)); } catch (e) {}
        syncVol(); };
      volBtn.onclick = () => { if (m.muted || m.volume === 0) {
          m.muted = false; m.volume = lastVol || 1;
        } else { lastVol = m.volume; m.muted = true; }
        try { localStorage.setItem('pv-volume',
          String(m.muted ? 0 : m.volume)); } catch (e) {}
        syncVol(); };
      m.addEventListener('volumechange', syncVol);
      syncVol();
    }
    ['progress','timeupdate','loadedmetadata','canplay','seeked','ended']
      .forEach(ev => m.addEventListener(ev, mediaBar));
    m.addEventListener('error', () => failPv('媒体加载失败，可重试。'), true);
    return;
  }
  try {
    const r = await sapi('/preview' + (fileId ? '?file_id=' + fileId : ''),
      {signal: pvCtrl.signal});
    if (!r.ok) { const d = await r.json().catch(() => ({}));
      throw new Error(d.error || ('HTTP ' + r.status)); }
    const total = Number(r.headers.get('Content-Length')) || 0;
    const reader = r.body.getReader(); const chunks = []; let got = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      setPv(total ? Math.min(100, Math.round(got / total * 100)) : null,
        '已加载 ' + fmt(got) + (total ? ' / ' + fmt(total) : ''));
    }
    const blob = new Blob(chunks,
      {type: r.headers.get('Content-Type') || 'application/octet-stream'});
    setPv(100, '预览已加载（' + fmt(got) + '）');
    document.getElementById('pvcancel').style.display = 'none';
    if (blob.type.startsWith('image/'))
      el.insertAdjacentHTML('beforeend',
        '<img src="' + URL.createObjectURL(blob) + '">');
    else if (blob.type.startsWith('text/'))
      el.insertAdjacentHTML('beforeend',
        '<pre>' + esc(await blob.text()) + '</pre>');
    else window.open(URL.createObjectURL(blob), '_blank');
  } catch (e) {
    if (e.name === 'AbortError') return;
    failPv('预览失败：' + e.message + '，可重试。');
  }
}
load();
</script></body></html>
"""


ICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#60a5fa"/><stop offset=".55" stop-color="#2563eb"/>
<stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>
<rect width="512" height="512" rx="110" fill="url(#g)"/>
<path d="M140 330a74 74 0 0 1 10-147 100 100 0 0 1 191-26 84 84 0 0 1 76 62 67 67 0 0 1-17 133H162a65 65 0 0 1-22-22z" fill="#fff"/>
<path d="M256 215v105M215 282l41 42 41-42" stroke="#2563eb" stroke-width="26" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>"""

SW_JS = """
const CACHE = 'muse-file-space-v1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(clients.claim()); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/s/')) return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});
"""


def main():
    global DATA_DIR, TOKEN
    ap = argparse.ArgumentParser(description="Muse 文件系统（独立参考实现）")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--data", default=os.path.join(os.getcwd(), "data"))
    args = ap.parse_args()

    DATA_DIR = os.path.abspath(args.data)
    for sub in ("blobs", "uploads"):
        os.makedirs(os.path.join(DATA_DIR, sub), exist_ok=True)
    load_meta()

    TOKEN = os.environ.get("FILE_SPACE_TOKEN", "")
    if not TOKEN:
        TOKEN = secrets.token_urlsafe(24)
        print("未设 FILE_SPACE_TOKEN，已随机生成访问口令（只显示这一次）：")
        print("  " + TOKEN)

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print("文件系统已启动：http://%s:%d  数据目录：%s" % (args.host, args.port, DATA_DIR))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
