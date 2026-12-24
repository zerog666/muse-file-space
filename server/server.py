#!/usr/bin/env python3
"""Muse 文件系统 · 独立参考实现（Python 3 标准库，零依赖）。

一套私人文件系统：搜索、我的文件/最近使用/已加星标/回收站/存储空间、
排序、列表/网格、文件夹文件数、顶部新建（上传文件/整个文件夹/新建文件夹/
新建文本）、拖拽/点击/粘贴上传、分片断点续传、去重自动跳过、预览、下载、
多文件/文件夹 ZIP 打包下载（下载进度弹窗可暂停/继续/取消）、重命名、移动/复制、星标、批量操作、完整性检查、
外链分享（随机 token 链接，可设有效期与提取密码，可撤销，打开免登录），
自托管版无协作者权限，只认部署者口令（协作者权限仅 Space 版有），
以及给助手分页读文本的 /api/files/<id>/text 接口（UTF-8/GB18030）。

用法：
    FILE_SPACE_TOKEN=你的口令 python3 server.py [--host 127.0.0.1] [--port 8765] [--data ./data]

- 部署者口令只从环境变量 FILE_SPACE_TOKEN 读；没设则随机生成并在启动时打印一次。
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
import threading
import time
import uuid
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlparse

MAX_TEXT_PAGE = 20000          # getFileText 单次最多返回字符数
CHUNK_HINT = 8 * 1024 * 1024   # 建议分片大小（8 MiB）

DATA_DIR = None
TOKEN = None
LOCK = threading.Lock()
META = None  # {"files": {id: {...}}, "folders": [...], "settings": {...}}
SESSIONS = set()  # 登录会话令牌（内存，重启失效需重新登录）


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000)
    return salt, digest.hex()


def account():
    """账号：settings.auth {username,salt,hash}；未设时默认 admin + 部署口令。"""
    auth = META["settings"].get("auth") or {}
    return auth


def check_login(username, password):
    auth = account()
    if auth.get("hash"):
        if username != auth.get("username"):
            return False
        _, digest = hash_password(password, auth["salt"])
        return secrets.compare_digest(digest, auth["hash"])
    return username == "admin" and bool(TOKEN) and secrets.compare_digest(password, TOKEN)


# ---------- 存储层 ----------

def meta_path():
    return os.path.join(DATA_DIR, "meta.json")


def blob_path(file_id):
    return os.path.join(DATA_DIR, "blobs", file_id)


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
    # 旧版协作者设置（collaborator_access/folder_access/collab_mode）保留在数据里忽略
    for rec in META["files"].values():
        rec.setdefault("starred", False)
        rec.setdefault("last_opened_at", None)
        rec.setdefault("trashed_at", None)
        rec.setdefault("updated_at", rec.get("created_at"))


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
        return "音频"
    if ext in (".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg",
               ".heic"):
        return "图片"
    if ext in (".zip", ".rar", ".7z", ".tar", ".gz", ".xz"):
        return "压缩包"
    if ext in CODE_EXTS:
        return "代码"
    if ext in (".txt", ".md", ".pdf", ".doc", ".docx", ".xls", ".xlsx",
               ".csv", ".ppt", ".pptx", ".epub", ".rtf", ".odt"):
        return "文档"
    return "其他"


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
            "path": "/s/" + token}


def in_share_folder(share, folder):
    """folder 是否在被分享文件夹子树内（含自身）。"""
    root = norm_folder(share.get("folder", ""))
    folder = norm_folder(folder)
    return folder == root or folder.startswith(root + "/")


# ---------- HTTP 层 ----------

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "MuseFileSpace/1.0"

    def log_message(self, fmt, *args):  # 只打一行简短日志，不打口令
        sys_stderr = __import__("sys").stderr
        sys_stderr.write("%s %s\n" % (self.command, self.path.split("?")[0]))

    # --- 工具 ---
    def role(self, query):
        """只认部署者口令，返回 'owner' / None。"""
        auth = self.headers.get("Authorization", "")
        given = auth[7:] if auth.startswith("Bearer ") else query.get("token", [None])[0]
        if given is None:
            return None
        if given in SESSIONS:
            return "owner"
        if TOKEN and secrets.compare_digest(given, TOKEN):
            return "owner"
        return None

    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_bytes(self, body, content_type, filename=None, inline=False):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if filename:
            disp = "inline" if inline else "attachment"
            self.send_header(
                "Content-Disposition",
                "%s; filename*=UTF-8''%s" % (disp, quote(filename)))
        self.end_headers()
        self.wfile.write(body)

    def read_body(self):
        length = int(self.headers.get("Content-Length") or 0)
        self._body_read = True
        return self.rfile.read(length) if length else b""

    def read_json(self):
        raw = self.read_body()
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
                with LOCK:
                    ok = check_login(str(body.get("username", "")),
                                     str(body.get("password", "")))
                if not ok:
                    return self.send_json({"error": "unauthorized：用户名或密码不对"}, 401)
                session = secrets.token_urlsafe(32)
                SESSIONS.add(session)
                return self.send_json({"ok": True, "token": session,
                                       "username": str(body.get("username", ""))})
            role = self.role(query)
            if role is None:
                return self.send_json({"error": "unauthorized：口令不对"}, 401)
            with LOCK:
                self._role = role
                return self.api(method, path, query)
        except BrokenPipeError:
            pass
        except Exception as e:  # 如实报错，不静默
            try:
                self.send_json({"error": "%s: %s" % (type(e).__name__, e)}, 500)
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
        given = self.headers.get("X-Share-Password") or q("pwd")
        if action == "verify" and method == "POST":
            given = str(self.read_json().get("password", ""))
            if not share_password_ok(share, given):
                return self.send_json({"error": "提取密码不对",
                                       "need_password": True}, 401)
            return self.send_json({"ok": True})
        if not share_password_ok(share, given):
            return self.send_json({"error": "需要提取密码",
                                   "need_password": True}, 401)
        info = share_public(token, share)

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
            with open(blob_path(rec["id"]), "rb") as f:
                data = f.read()
            if action == "download":
                return self.send_bytes(data, "application/octet-stream",
                                       filename=rec["name"])
            ctype = mimetypes.guess_type(rec["name"])[0] or "application/octet-stream"
            if ctype.startswith("text/"):
                text, _ = decode_text(data)
                return self.send_bytes(text.encode("utf-8"),
                                       "text/plain; charset=utf-8",
                                       filename=rec["name"], inline=True)
            return self.send_bytes(data, ctype, filename=rec["name"], inline=True)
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
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                for f in META["folders"]:
                    if f == folder or f.startswith(folder + "/"):
                        z.writestr(f + "/", "")
                for rec in recs:
                    if os.path.exists(blob_path(rec["id"])):
                        arc = (rec["folder"] + "/" if rec["folder"] else "") + \
                            os.path.basename(rec["name"])
                        z.write(blob_path(rec["id"]), arc)
            return self.send_bytes(buf.getvalue(), "application/zip",
                                   filename=folder.split("/")[-1] + ".zip")
        return self.send_json({"error": "not found"}, 404)

    def api(self, method, path, query):
        q = lambda k, d="": query.get(k, [d])[0]

        if path == "/api/logout" and method == "POST":
            auth = self.headers.get("Authorization", "")
            given = auth[7:] if auth.startswith("Bearer ") else q("token")
            SESSIONS.discard(given)  # 当前会话失效，需重新登录
            return self.send_json({"ok": True})

        if path == "/api/account" and method == "GET":
            return self.send_json({"username": account().get("username", "admin")})

        if path == "/api/account" and method == "POST":
            body = self.read_json()
            current = str(body.get("current_password", ""))
            username = str(body.get("username", "")).strip()
            new_password = str(body.get("new_password", ""))
            if not check_login(account().get("username", "admin"), current):
                return self.send_json({"error": "当前密码不对"}, 403)
            if not username or len(new_password) < 6:
                return self.send_json(
                    {"error": "用户名必填，新密码至少 6 位"}, 400)
            salt, digest = hash_password(new_password)
            META["settings"]["auth"] = {"username": username,
                                        "salt": salt, "hash": digest}
            save_meta()  # 只存哈希，密码不回显、不明文落盘
            SESSIONS.clear()  # 旧会话失效，用新凭据重新登录
            session = secrets.token_urlsafe(32)
            SESSIONS.add(session)
            return self.send_json({"ok": True, "username": username,
                                   "token": session})

        if path == "/api/shares" and method == "GET":
            items = []
            for token, share in META.get("shares", {}).items():
                _, err = share_state(token)
                item = share_public(token, share) if not err else {
                    "token": token, "kind": share.get("kind"),
                    "name": share.get("name", ""), "size": 0,
                    "created_at": share.get("created_at"),
                    "expires_at": share.get("expires_at") or 0,
                    "has_password": bool(share.get("pwd_hash")),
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
            share = {"kind": kind, "created_at": int(time.time()),
                     "expires_at": int(time.time()) + days * 86400 if days else 0}
            if kind == "file":
                rec = META["files"].get(str(body.get("file_id", "")))
                if not rec or rec["trashed"]:
                    return self.send_json({"error": "文件不存在"}, 404)
                share["file_id"] = rec["id"]
                share["name"] = rec["name"]
            elif kind == "folder":
                folder = norm_folder(body.get("folder", ""))
                probe = {"kind": "folder", "folder": folder}
                if not folder or share_target(probe) is None:
                    return self.send_json({"error": "文件夹不存在"}, 404)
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
            save_meta()
            return self.send_json({"ok": True,
                                   "share": share_public(token, share)})

        m = re.match(r"^/api/shares/([A-Za-z0-9_-]+)$", path)
        if m and method == "DELETE":  # 撤销分享，链接立即失效
            token = m.group(1)
            if token not in META.get("shares", {}):
                return self.send_json({"error": "分享不存在"}, 404)
            del META["shares"][token]
            save_meta()
            return self.send_json({"ok": True})

        if path == "/api/list" and method == "GET":
            folder = norm_folder(q("folder"))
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
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and r["folder"] == folder
                    ]
            sort_files(files, q("sort", "name"))
            details = []
            for f in sorted(subfolders):  # 文件夹永远排在文件前面
                count, size = folder_stats(f)
                details.append({"path": f, "name": f.split("/")[-1],
                                "file_count": count, "size": size})
            return self.send_json({"folder": folder,
                                   "folders": [d["path"] for d in details],
                                   "folder_details": details,
                                   "files": files})

        if path == "/api/search" and method == "GET":  # 只按文件名搜，不搜全文
            needle = q("q").lower()
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and needle in r["name"].lower()
                    ]
            sort_files(files, q("sort", "name"))
            return self.send_json({"files": files})

        if path == "/api/recent" and method == "GET":
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and r.get("last_opened_at")
                    ]
            files.sort(key=lambda r: -r["last_opened_at"])
            return self.send_json({"files": files[:100]})

        if path == "/api/starred" and method == "GET":
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and r.get("starred")
                    ]
            sort_files(files, q("sort", "name"))
            return self.send_json({"files": files})

        if path == "/api/trash" and method == "GET":
            files = [public_rec(r) for r in META["files"].values()
                     if r["trashed"]]
            files.sort(key=lambda r: -(r.get("trashed_at") or 0))
            return self.send_json({"files": files})

        if path == "/api/trash/purge-old" and method == "POST":
            # 一键清理回收站里超过 30 天的；不自动删，必须手动触发
            cutoff = int(time.time()) - 30 * 86400
            purged = []
            for fid, rec in list(META["files"].items()):
                if rec["trashed"] and (rec.get("trashed_at") or 0) < cutoff:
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
                if rec["trashed"]:
                    if os.path.exists(blob_path(fid)):
                        os.remove(blob_path(fid))
                    purged.append(public_rec(rec))
                    del META["files"][fid]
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
            save_meta()
            return self.send_json({"ok": True, "from": src, "to": dst})

        if path == "/api/folders" and method == "POST":
            folder = norm_folder(self.read_json().get("path", ""))
            if not folder:
                return self.send_json({"error": "path required"}, 400)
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
            # 文件夹删除：其中文件进回收站（可恢复），文件夹登记移除
            trashed = 0
            for rec in META["files"].values():
                if (not rec["trashed"]
                        and (rec["folder"] == src
                             or rec["folder"].startswith(src + "/"))):
                    rec["trashed"] = True
                    rec["trashed_at"] = int(time.time())
                    trashed += 1
            META["folders"] = [
                f for f in META["folders"]
                if f != src and not f.startswith(src + "/")]
            save_meta()
            return self.send_json({"ok": True, "path": src,
                                   "trashed_files": trashed})

        if path == "/api/folders/move" and method == "POST":
            body = self.read_json()
            src = norm_folder(body.get("from", ""))
            dst_parent = norm_folder(body.get("to", ""))
            if not src:
                return self.send_json({"error": "from required"}, 400)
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
            save_meta()
            return self.send_json({"ok": True, "from": src, "to": dst,
                                   "moved_files": moved})

        if path == "/api/capacity" and method == "GET":
            used = sum(r["size"] for r in META["files"].values()
                       if True)
            by_type = {}
            for rec in META["files"].values():
                if rec["trashed"]:
                    continue
                t = type_of(rec["name"])
                by_type.setdefault(t, {"bytes": 0, "count": 0})
                by_type[t]["bytes"] += rec["size"]
                by_type[t]["count"] += 1
            largest = sorted(
                (public_rec(r) for r in META["files"].values()
                 if not r["trashed"]),
                key=lambda r: -r["size"])[:10]
            # 重复组：同名+同扩展名+同大小（跨文件夹也算，供清理参考）
            groups = {}
            for rec in META["files"].values():
                if rec["trashed"]:
                    continue
                key = (rec["name"], rec["size"])
                groups.setdefault(key, []).append(public_rec(rec))
            duplicates = [{"name": k[0], "size": k[1], "files": v}
                          for k, v in groups.items() if len(v) > 1]
            return self.send_json({
                "used_bytes": used,
                "file_count": sum(1 for r in META["files"].values()
                                  if True),
                "trashed_count": sum(1 for r in META["files"].values()
                                     if r["trashed"]),
                "by_type": by_type,
                "largest": largest,
                "duplicates": duplicates,
                "quota_bytes": None,  # 自托管无配额上限，取决于磁盘
            })

        if path == "/api/duplicates/cleanup" and method == "POST":
            # 批量清理重复：keep=newest 删旧留新 / keep=oldest 删新留旧，
            # 删除都进回收站，不直接永久删
            keep = self.read_json().get("keep", "newest")
            if keep not in ("newest", "oldest"):
                return self.send_json({"error": "keep 须为 newest/oldest"}, 400)
            groups = {}
            for rec in META["files"].values():
                if not rec["trashed"]:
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
            for rec in META["files"].values():
                p = blob_path(rec["id"])
                if not os.path.exists(p) or sha256_of(p) != rec["sha256"]:
                    bad.append(rec["id"])
            return self.send_json({"checked": len(META["files"]),
                                   "intact": len(META["files"]) - len(bad),
                                   "bad": bad})

        if path == "/api/upload/init" and method == "POST":
            body = self.read_json()
            name = os.path.basename(body.get("name", "")).strip()
            folder = norm_folder(body.get("folder", ""))
            size = int(body.get("size", -1))
            if not name or size < 0:
                return self.send_json({"error": "name/size required"}, 400)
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
                            and m["size"] == size):
                        offset = os.path.getsize(upload_path(m["upload_id"]))
                        return self.send_json({"status": "resumed",
                                               "upload_id": m["upload_id"],
                                               "offset": offset,
                                               "chunk_hint": CHUNK_HINT})
            upload_id = uuid.uuid4().hex
            with open(upload_meta_path(upload_id), "w", encoding="utf-8") as f:
                json.dump({"upload_id": upload_id, "name": name,
                           "folder": folder, "size": size}, f)
            open(upload_path(upload_id), "wb").close()
            return self.send_json({"status": "created",
                                   "upload_id": upload_id, "offset": 0,
                                   "chunk_hint": CHUNK_HINT})

        m = re.match(r"^/api/upload/([0-9a-f]+)$", path)
        if m and method == "PUT":
            upload_id = m.group(1)
            if not os.path.exists(upload_meta_path(upload_id)):
                return self.send_json({"error": "unknown upload"}, 404)
            offset = int(q("offset", "0"))
            current = os.path.getsize(upload_path(upload_id))
            if offset != current:
                self.read_body()
                return self.send_json({"error": "offset mismatch",
                                       "offset": current}, 409)
            data = self.read_body()
            with open(upload_path(upload_id), "ab") as f:
                f.write(data)
            return self.send_json({"offset": current + len(data)})

        m = re.match(r"^/api/upload/([0-9a-f]+)/complete$", path)
        if m and method == "POST":
            upload_id = m.group(1)
            if not os.path.exists(upload_meta_path(upload_id)):
                return self.send_json({"error": "unknown upload"}, 404)
            with open(upload_meta_path(upload_id), encoding="utf-8") as f:
                mta = json.load(f)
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
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})

        m = re.match(r"^/api/upload/([0-9a-f]+)$", path)
        if m and method == "DELETE":  # 丢弃未完成上传
            upload_id = m.group(1)
            for p in (upload_path(upload_id), upload_meta_path(upload_id)):
                if os.path.exists(p):
                    os.remove(p)
            return self.send_json({"ok": True})

        if path == "/api/files" and method == "POST":  # 小文件直传（raw body）
            name = os.path.basename(q("name")).strip()
            folder = norm_folder(q("folder"))
            data = self.read_body()
            if not name:
                return self.send_json({"error": "name required"}, 400)
            dup = find_duplicate(name, folder, len(data))
            if dup:
                return self.send_json({"status": "skipped",
                                       "reason": "duplicate",
                                       "file": public_rec(dup)})
            file_id = uuid.uuid4().hex
            with open(blob_path(file_id), "wb") as f:
                f.write(data)
            rec = {"id": file_id, "name": name, "folder": folder,
                   "size": len(data),
                   "sha256": hashlib.sha256(data).hexdigest(),
                   "trashed": False, "created_at": int(time.time()),
                   "updated_at": int(time.time()), "starred": False,
                   "last_opened_at": None, "trashed_at": None}
            META["files"][file_id] = rec
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})

        if path == "/api/text-files" and method == "POST":  # 新建文本文件
            body = self.read_json()
            name = os.path.basename(body.get("name", "")).strip()
            folder = norm_folder(body.get("folder", ""))
            content = body.get("content", "")
            if not name:
                return self.send_json({"error": "name required"}, 400)
            if name_conflict(name, folder):
                return self.send_json(
                    {"error": "同名文件已存在：%s，不静默覆盖" % name}, 409)
            data = content.encode("utf-8")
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
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})

        if path == "/api/zip" and method == "POST":
            body = self.read_json()
            ids = body.get("ids", [])
            folder = norm_folder(body.get("folder", ""))
            recs = []
            if folder:
                recs = [r for r in META["files"].values()
                        if not r["trashed"]
                        and (r["folder"] == folder
                             or r["folder"].startswith(folder + "/"))]
                zip_name = folder.split("/")[-1] + ".zip"
            else:
                recs = [META["files"][i] for i in ids
                        if i in META["files"]]
                zip_name = "files.zip"
            total = sum(r["size"] for r in recs)
            if total > 512 * 1024 * 1024:
                return self.send_json(
                    {"error": "文件夹超过 512 MB，请分子文件夹打包下载"}, 413)
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                if folder:  # 空文件夹也保留目录结构
                    for f in META["folders"]:
                        if f == folder or f.startswith(folder + "/"):
                                        z.writestr(f + "/", "")
                for rec in recs:
                    if os.path.exists(blob_path(rec["id"])):
                        arc_folder = norm_folder(rec["folder"])
                        arc = (arc_folder + "/" if arc_folder else "") + \
                            os.path.basename(rec["name"])
                        z.write(blob_path(rec["id"]), arc)
            return self.send_bytes(buf.getvalue(), "application/zip",
                                   filename=zip_name)

        m = re.match(r"^/api/files/([0-9a-f]+)(?:/(\w+))?$", path)
        if m:
            file_id, action = m.group(1), m.group(2)
            rec = META["files"].get(file_id)
            if not rec:
                return self.send_json({"error": "no such file"}, 404)
            if action in ("download", "preview", "text") and method == "GET":
                rec["last_opened_at"] = int(time.time())  # 最近使用
                save_meta()
            if action == "detail" and method == "GET":
                d = public_rec(rec)
                d["type"] = type_of(rec["name"])
                return self.send_json({"file": d})
            if action == "download" and method == "GET":
                with open(blob_path(file_id), "rb") as f:
                    data = f.read()
                return self.send_bytes(data, "application/octet-stream",
                                       filename=rec["name"])
            if action == "preview" and method == "GET":
                ctype = mimetypes.guess_type(rec["name"])[0] or "application/octet-stream"
                with open(blob_path(file_id), "rb") as f:
                    data = f.read()
                if ctype.startswith("text/"):
                    text, _ = decode_text(data)
                    return self.send_bytes(text.encode("utf-8"),
                                           "text/plain; charset=utf-8",
                                           filename=rec["name"], inline=True)
                return self.send_bytes(data, ctype, filename=rec["name"],
                                       inline=True)
            if action == "text" and method == "GET":
                offset = max(0, int(q("offset", "0")))
                limit = min(MAX_TEXT_PAGE, max(1, int(q("limit", str(MAX_TEXT_PAGE)))))
                with open(blob_path(file_id), "rb") as f:
                    raw = f.read()
                text, enc = decode_text(raw)
                page = text[offset:offset + limit]
                return self.send_json({
                    "id": file_id, "name": rec["name"], "encoding": enc,
                    "offset": offset, "limit": limit,
                    "total_chars": len(text), "text": page,
                    "next_offset": offset + len(page)
                    if offset + len(page) < len(text) else None,
                })
            if action == "content" and method == "POST":
                content = self.read_json().get("content", "")
                data = content.encode("utf-8")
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
                if name_conflict(rec["name"], dest, exclude_id=file_id):
                    return self.send_json(
                        {"error": "目标已有同名文件：%s，不静默覆盖"
                                  % rec["name"]}, 409)
                rec["folder"] = dest
                rec["updated_at"] = int(time.time())
                save_meta()
                return self.send_json({"ok": True, "file": public_rec(rec)})
            if action is None and method == "DELETE":  # 彻底删除
                if os.path.exists(blob_path(file_id)):
                    os.remove(blob_path(file_id))
                del META["files"][file_id]
                save_meta()
                return self.send_json({"ok": True})

        return self.send_json({"error": "not found"}, 404)


UI_HTML = r"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Muse 文件系统</title>
<style>
:root{--bg:#eef2f7;--card:#fff;--ink:#1f2733;--mut:#7a8699;--line:#e4eaf2;
--blue:#2563eb;--blue2:#3b82f6;--soft:#e3ecfd;--shadow:0 6px 24px rgba(31,58,104,.10)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#12161d;--card:#1c222c;--ink:#e8edf5;
--mut:#93a1b5;--line:#2a333f;--soft:#22365c;--shadow:0 6px 24px rgba(0,0,0,.45)}}
:root[data-theme="dark"]{--bg:#12161d;--card:#1c222c;--ink:#e8edf5;
--mut:#93a1b5;--line:#2a333f;--soft:#22365c;--shadow:0 6px 24px rgba(0,0,0,.45)}
.toprow{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.toprow h1{margin:0;flex:1}
.toprow button{border-radius:999px;padding:7px 14px;font-size:14px}
dialog label{display:block;margin:10px 0;font-size:14px}
dialog input{width:100%;padding:10px 12px;margin-top:5px;border:1px solid var(--line);
border-radius:10px;background:var(--card);color:var(--ink)}
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
margin:0;background:var(--bg);color:var(--ink)}
header{padding:16px 20px 12px;background:var(--card);border-bottom:1px solid var(--line);
position:sticky;top:0;z-index:4}
h1{font-size:19px;margin:0 0 12px;letter-spacing:.02em}
#search{width:100%;padding:12px 18px;border:1px solid var(--line);border-radius:999px;
font-size:15px;background:var(--card);color:var(--ink);box-shadow:var(--shadow);outline:none}
#search:focus{border-color:var(--blue2)}
nav{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}
nav button{border:1px solid transparent;border-radius:999px;background:transparent;
color:var(--ink);padding:7px 16px;cursor:pointer;font-size:14px;white-space:nowrap}
nav button.on{background:var(--soft);color:var(--blue);font-weight:600}
nav .acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-left:auto}
nav button.act{border:1px solid var(--line);background:var(--card);padding:7px 14px}
nav button.act:hover{border-color:var(--blue2);color:var(--blue)}
nav button.act.primary{background:linear-gradient(135deg,var(--blue2),var(--blue));
color:#fff;border:0;font-weight:600;box-shadow:0 4px 14px rgba(37,99,235,.35)}
@media (max-width:640px){nav{gap:6px}nav button{padding:6px 11px;font-size:13px}
nav .acts{margin-left:0;gap:6px}nav button.act{padding:6px 11px}}
button{border:1px solid var(--line);border-radius:10px;background:var(--card);
color:var(--ink);padding:6px 12px;cursor:pointer}
button:hover{border-color:var(--blue2)}
main{max-width:1020px;margin:0 auto;padding:16px 16px 120px}
.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0}
.toolbar select{border:1px solid var(--line);border-radius:10px;padding:6px 8px;
background:var(--card);color:var(--ink)}
#filters,#ttabs{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 12px}
#filters button,#ttabs button{border-radius:999px;padding:5px 14px;font-size:13px}
#filters button.on,#ttabs button.on{background:var(--blue);color:#fff;border-color:var(--blue);font-weight:600}
#ttabs .cnt{display:inline-block;min-width:18px;padding:0 5px;margin-left:6px;border-radius:999px;background:var(--soft);color:var(--mut);font-size:11px;line-height:18px;text-align:center}
#ttabs button.on .cnt{background:rgba(255,255,255,.25);color:#fff}
table{width:100%;border-collapse:separate;border-spacing:0;background:var(--card);
border-radius:16px;overflow:hidden;box-shadow:var(--shadow)}
td,th{padding:11px 14px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}
tbody tr:hover{background:var(--soft)}
.name{word-break:break-all}
.mut{color:var(--mut);font-size:12px}
.tile{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;
border-radius:10px;color:#fff;font-size:11px;font-weight:700;vertical-align:middle;
margin-right:10px;flex:none}
.tile.folder{background:linear-gradient(135deg,#fbbf24,#f59e0b);font-size:17px}
progress{width:160px;vertical-align:middle;accent-color:var(--blue)}
a{color:var(--blue);text-decoration:none;cursor:pointer}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;
word-break:break-all;font-size:14px;box-shadow:var(--shadow);
transition:transform .15s ease,box-shadow .15s ease}
.card:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgba(31,58,104,.16)}
#batch{position:fixed;left:50%;transform:translateX(-50%);bottom:20px;background:var(--card);
color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:9px 18px;
display:none;gap:10px;align-items:center;z-index:6;box-shadow:var(--shadow)}
#drop{border:2px dashed #b9c8dd;border-radius:16px;padding:18px;text-align:center;
background:var(--card);color:var(--mut);margin-bottom:12px}
#drop.over{border-color:var(--blue);background:var(--soft)}
dialog{border:0;border-radius:20px;padding:22px;max-width:90vw;background:var(--card);
color:var(--ink);box-shadow:var(--shadow);animation:pop .18s ease}
dialog::backdrop{background:rgba(18,28,45,.38);backdrop-filter:blur(6px)}
@keyframes pop{from{transform:scale(.96);opacity:0}to{transform:scale(1);opacity:1}}
#menu button{display:block;width:100%;border:0;text-align:left;padding:12px 10px;
background:transparent;font-size:15px;border-radius:10px}
#menu button:hover{background:var(--soft)}
.badge{color:var(--blue);font-size:12px}
.empty{text-align:center;color:var(--mut);padding:56px 20px;background:var(--card);
border-radius:16px;box-shadow:var(--shadow)}
.empty .badge2{display:inline-flex;width:72px;height:72px;border-radius:24px;
align-items:center;justify-content:center;font-size:34px;color:#fff;margin-bottom:14px;
background:linear-gradient(135deg,#60a5fa,#2563eb 55%,#7c3aed)}
/* 后台上传浮动面板：左下角可收起，不占界面、不挡操作 */
#queue{position:fixed;left:18px;bottom:20px;z-index:7;font-size:13px;max-width:min(380px,88vw)}
#qpill{display:none;align-items:center;gap:10px;background:var(--card);
border:1px solid var(--line);border-radius:999px;padding:9px 16px;cursor:pointer;
box-shadow:var(--shadow)}
#qpill .bar{width:110px;height:8px;border-radius:99px;background:var(--line);overflow:hidden}
#qpill .bar i{display:block;height:100%;width:0;border-radius:99px;
background:linear-gradient(90deg,var(--blue2),#7c3aed);transition:width .25s}
#qpanel{display:none;background:var(--card);border:1px solid var(--line);
border-radius:18px;box-shadow:var(--shadow);padding:12px 14px;margin-bottom:10px;
max-height:46vh;overflow:auto}
#qpanel.open{display:block}
#qpanel .qhead{display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:8px}
#qitems div{border-top:1px solid var(--line);padding:8px 0;word-break:break-all}
#toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%) translateY(16px);
background:#1f2733;color:#fff;border-radius:999px;padding:10px 20px;font-size:14px;
opacity:0;pointer-events:none;transition:.25s;z-index:9;box-shadow:var(--shadow)}
#toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
/* 独立登录页：主视觉图 + 登录表单，未登录时整页显示 */
#loginpage{position:fixed;inset:0;z-index:20;display:none;background:var(--bg);overflow:auto}
#loginpage.show{display:block}
.loginwrap{min-height:100%;display:grid;grid-template-columns:1.15fr 1fr;max-width:1180px;margin:0 auto}
.loginhero{padding:56px 48px;display:flex;flex-direction:column;justify-content:center;gap:18px;
background:linear-gradient(150deg,#dbeafe,#eef2f7 55%,#ede9fe)}
:root[data-theme="dark"] .loginhero{background:linear-gradient(150deg,#16263f,#12161d 55%,#241a3d)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .loginhero{background:linear-gradient(150deg,#16263f,#12161d 55%,#241a3d)}}
.loginhero h2{font-size:40px;margin:0;letter-spacing:.02em}
.loginhero p{color:var(--mut);font-size:16px;line-height:1.7;margin:0;max-width:440px}
.loginhero svg{width:100%;max-width:520px;height:auto;filter:drop-shadow(0 18px 34px rgba(37,99,235,.25))}
.loginform{display:flex;align-items:center;justify-content:center;padding:40px 28px;position:relative}
.logincard{width:min(380px,100%);background:var(--card);border:1px solid var(--line);
border-radius:22px;box-shadow:var(--shadow);padding:32px 30px}
.logincard h3{margin:0 0 6px;font-size:24px}
.logincard label{display:block;margin:16px 0 0;font-size:14px}
.logincard input{width:100%;padding:12px 14px;margin-top:6px;border:1px solid var(--line);
border-radius:12px;background:var(--card);color:var(--ink);font-size:15px;outline:none}
.logincard input:focus{border-color:var(--blue2);box-shadow:0 0 0 3px var(--soft)}
#loginok{width:100%;margin-top:22px;background:linear-gradient(135deg,var(--blue2),var(--blue));
color:#fff;border:0;border-radius:12px;padding:13px;font-size:16px;font-weight:600;cursor:pointer;
box-shadow:0 6px 18px rgba(37,99,235,.35)}
#loginerr{color:#dc2626;min-height:18px}
.logintheme{position:absolute;top:18px;right:18px;border-radius:999px;padding:7px 14px;font-size:14px}
@media (max-width:820px){.loginwrap{grid-template-columns:1fr}
.loginhero{padding:36px 24px 8px;align-items:center;text-align:center}
.loginhero h2{font-size:30px}.loginhero svg{max-width:340px}
.loginform{padding:20px 18px 44px}}

</style></head><body>
<header>
<div class="toprow"><h1>Muse 文件系统</h1>
<button id="themebtn" title="日夜模式切换">🌙 深色</button>
<button id="sharesbtn">分享管理</button>
<button id="accountbtn">账号设置</button>
<button id="logoutbtn">退出登录</button></div>
<input id="search" placeholder="在云盘中搜索（按文件名）">
<nav id="nav">
<button data-view="list" class="on">我的文件</button>
<button data-view="recent">最近使用</button>
<button data-view="starred">已加星标</button>
<button data-view="trash">回收站</button>
<button data-view="storage">存储空间</button>
<button data-view="transfers">传输</button>
<span class="acts">
<button class="act primary" onclick="pickFiles()">上传文件</button>
<button class="act" onclick="pickFolder()">上传整个文件夹</button>
<button class="act" onclick="newFolder()">新建文件夹</button>
<button class="act" onclick="newText()">新建文本文件</button>
</span>
</nav>
</header>
<main>
<div class="toolbar">
<span id="crumbs"></span><span style="flex:1"></span>
<label class="mut">排序 <select id="sort">
<option value="name">名称（升序）</option><option value="name_desc">名称（降序）</option>
<option value="size_asc">大小（升序）</option><option value="size_desc">大小（降序）</option>
<option value="date_asc">日期（升序）</option><option value="date_desc">日期（降序）</option>
<option value="type_asc">类型（升序）</option><option value="type_desc">类型（降序）</option>
</select></label>
<button id="viewtoggle">网格</button>
<span class="mut" id="cap"></span>
</div>
<div id="filters"></div>
<div id="drop">把文件拖到这里，或直接粘贴；上传在后台进行，不影响浏览；同名+同扩展名+同大小的重复文件会自动跳过</div>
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
<button onclick="zipSelected()">打包下载</button>
<button onclick="batchStar()">加星标</button>
<button onclick="batchTrash()">删除</button>
<button onclick="clearSel()">取消</button></div>
<dialog id="detail"></dialog>
<dialog id="confirmdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(380px,90vw)">
<h3 id="confirmtitle">确认删除</h3><p id="confirmmsg"></p>
<div style="display:flex;gap:10px;justify-content:flex-end">
<button id="confirmcancel">取消</button>
<button id="confirmok" style="background:#dc2626;color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">删除</button>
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
<label>有效期<select id="sharedays" style="width:100%;padding:10px 12px;margin-top:5px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink)">
<option value="0">永久</option><option value="1">1 天</option>
<option value="7">7 天</option><option value="30">30 天</option></select></label>
<label>提取密码（可空）<input id="sharepwd" placeholder="留空则无需密码"></label>
<div id="shareresult" style="display:none">
<label>分享链接<input id="sharelink" readonly></label>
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
<dialog id="accountdlg" style="position:fixed;inset:0;margin:auto;height:fit-content;width:min(380px,90vw)">
<h3>账号设置</h3>
<label>用户名<input id="accuser" autocomplete="username"></label>
<label>当前密码<input id="acccur" type="password" autocomplete="current-password"></label>
<label>新密码（至少 6 位）<input id="accnew" type="password" autocomplete="new-password"></label>
<p class="mut">改后旧用户名密码失效，用新凭据登录；密码只存哈希。</p>
<div style="display:flex;gap:10px;justify-content:flex-end">
<button id="acclogout" style="margin-right:auto">退出登录</button>
<button id="acccancel">取消</button>
<button id="accok" style="background:var(--blue);color:#fff;border:0;border-radius:10px;padding:9px 18px;font-weight:600">保存</button>
</div></dialog>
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
let folder = '', view = 'list';
let sort = localStorage.getItem('fs_sort') || 'name';
sort = {time:'date_desc',time_asc:'date_asc',size:'size_desc',type:'type_asc'}[sort] || sort;
let grid = localStorage.getItem('fs_grid') === '1';
document.getElementById('sort').value = sort;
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
const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n/1024).toFixed(1) + ' KB'
  : n < 1073741824 ? (n/1048576).toFixed(1) + ' MB' : (n/1073741824).toFixed(2) + ' GB';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when = t => t ? new Date(t * 1000).toLocaleString() : '-';

document.getElementById('nav').addEventListener('click', e => {
  if (e.target.dataset.view) { view = e.target.dataset.view; refresh(); }
});
document.getElementById('sort').addEventListener('change', e => {
  sort = e.target.value; localStorage.setItem('fs_sort', sort); refresh();
});
document.getElementById('viewtoggle').addEventListener('click', () => {
  grid = !grid; localStorage.setItem('fs_grid', grid ? '1' : '0'); refresh();
});
document.getElementById('search').addEventListener('keydown', e => {
  if (e.key === 'Enter') { view = 'search'; refresh(); }
});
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
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200);
}
function pickFiles() { document.getElementById('picker').click(); }
function pickFolder() { document.getElementById('dirpicker').click(); }

async function refresh() {
  document.querySelectorAll('#nav button').forEach(b =>
    b.classList.toggle('on', b.dataset.view === view));
  document.getElementById('viewtoggle').textContent = grid ? '列表' : '网格';
  crumbs();
  if (view === 'transfers') return showTransfers();
  if (view === 'storage') return showStorage();
  let folders = [], files = [];
  if (view === 'list') {
    const d = await (await api('/api/list?folder=' + encodeURIComponent(folder)
      + '&sort=' + sort)).json();
    folders = d.folder_details; files = d.files;
  } else if (view === 'search') {
    const q = document.getElementById('search').value;
    files = (await (await api('/api/search?q=' + encodeURIComponent(q)
      + '&sort=' + sort)).json()).files;
  } else {
    files = (await (await api('/api/' + view + '?sort=' + sort)).json()).files;
  }
  render(folders, files);
  const c = await (await api('/api/capacity')).json();
  document.getElementById('cap').textContent =
    `已用 ${fmt(c.used_bytes)} · ${c.file_count} 个文件`;
  updateBatch();
}
let menuFiles = {};
function ops(f) { menuFiles[f.id] = f;
  return `<button onclick="fileMenu('${f.id}')">⋮</button>`; }
function showMenu(title, items) {
  const dlg = document.getElementById('menu');
  dlg.innerHTML = `<h3>${esc(title)}</h3>` + items.map((it, i) =>
    `<button data-i="${i}">${esc(it[0])}</button>`).join('')
    + '<button data-i="-1">取消</button>';
  dlg.querySelectorAll('button').forEach(b => b.onclick = () => {
    dlg.close(); const i = +b.dataset.i; if (i >= 0) items[i][1](); });
  dlg.showModal();
}
function fileMenu(id) {
  const f = menuFiles[id];
  if (view === 'trash') return showMenu(f.name,
    [['恢复', () => restoreF(id)], ['彻底删除', () => purge(id)]]);
  showMenu(f.name, [
    ['预览', () => preview(id)], ['下载', () => download(id, f.name)],
    ['外链分享', () => shareDialog('file', id, f.name)],
    ['详情', () => detail(id)],
    ['编辑文本', () => editText(id, f.name)],
    ['重命名', () => renameF(id, f.name)], ['移动', () => moveF(id)],
    ['复制', () => copyF(id)],
    [f.starred ? '取消星标' : '加星标', () => starF(id, f.starred ? 0 : 1)],
    ['删除', () => trashFile(id, f.name)]]);
}
function folderMenu(path, name, count) {
  showMenu('文件夹 ' + name, [
    ['打开', () => go(path)], ['打包下载', () => zipFolder(path, name)],
    ['外链分享', () => shareDialog('folder', path, name)],
    ['重命名', () => renameFolder(path, name)],
    ['移动', () => moveFolder(path)],
    ['删除文件夹', () => deleteFolder(path, name, count)]]);
}
async function deleteFolder(path, name, count) {
  const n = count == null ? '' : `，其中 ${count} 个文件`;
  if (!await confirmBox('删除文件夹',
      `确定删除文件夹「${name}」${n}？文件将移入回收站，可恢复。`,
      '移入回收站')) return;
  await api('/api/folders/delete', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({path})});
  if (folder === path || folder.startsWith(path + '/')) folder = '';
  refresh();
}
async function renameFolder(path, old) {
  const name = prompt('重命名文件夹', old); if (!name || name === old) return;
  await api('/api/folders/rename', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({from: path, name})});
  refresh();
}
async function editText(id, name) {
  const d = await (await api(`/api/files/${id}/text?limit=20000`)).json();
  const content = prompt('编辑文本（保存为 UTF-8）', d.text);
  if (content === null) return;
  await api(`/api/files/${id}/content`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({content})});
  refresh();
}
const VIDEO_EXTS = ['mp4','mov','mkv','webm','avi','m4v','wmv','flv','mpg','mpeg','3gp','rmvb'];
const AUDIO_EXTS = ['mp3','wav','flac','ogg','m4a','aac','wma'];
const DOC_EXTS = ['pdf','doc','docx','txt','md','rtf','odt','xls','xlsx','csv','ods','ppt','pptx','odp','epub'];
const IMAGE_EXTS = ['jpg','jpeg','png','gif','webp','svg','bmp','heic'];
const ZIP_EXTS = ['zip','rar','7z','tar','gz','xz'];
const CODE_EXTS = ['py','js','ts','html','css','json','sh','java','c','cpp','go','rs'];
const TYPE_DEFS = [
  ['all', '全部'], ['doc', '文档'], ['image', '图片'],
  ['video', '视频'], ['zip', '压缩包'], ['other', '其他']];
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
  if (c === 'doc' || c === 'sheet' || c === 'slide') return 'doc';
  if (c === 'image') return 'image';
  if (c === 'zip') return 'zip';
  return 'other'; }
const TILE = {video:['#dc2626','视频'],audio:['#8b5cf6','音频'],
  doc:['#ef4444','文档'],sheet:['#22c55e','表格'],slide:['#f97316','演示'],
  image:['#ec4899','图片'],zip:['#eab308','压缩'],
  code:['#16a34a','代码'],other:['#64748b','文件']};
function tile(name) { const t = TILE[classify(name)] || TILE.other;
  const e = extOf(name).slice(0, 4).toUpperCase();
  return `<span class="tile" style="background:${t[0]}">${esc(e || t[1])}</span>`; }
function renderFilters() {
  document.getElementById('filters').innerHTML = TYPE_DEFS.map(([k, label]) =>
    `<button data-type="${k}" class="${typeFilter === k ? 'on' : ''}">${label}</button>`).join('');
  document.querySelectorAll('#filters button').forEach(b => b.onclick = () => {
    typeFilter = b.dataset.type; renderFilters(); render(lastFolders, lastFiles); });
}
function render(folders, files) {
  lastFolders = folders; lastFiles = files;
  if (typeFilter !== 'all') files = files.filter(f => typeOf(f.name) === typeFilter);
  const el = document.getElementById('content');
  let extra = view === 'trash'
    ? '<div class="toolbar"><button onclick="purgeOld()">清理超过 30 天的</button>'
      + '<button onclick="emptyTrash()">清空回收站</button></div>' : '';
  if (!folders.length && !files.length) {
    el.innerHTML = extra + '<div class="empty"><span class="badge2">☁</span><br>这里是空的<br><span class="mut">点顶部「上传文件」，上传在后台进行</span></div>';
    return;
  }
  if (grid) {
    el.innerHTML = extra + '<div class="grid">'
      + folders.map(f => `<div class="card"><span class="tile folder">📁</span><a onclick="go('${esc(f.path)}')">${esc(f.name)}</a>
          <div class="mut">${f.file_count} 个文件 · ${fmt(f.size)}</div>
          <button onclick="folderMenu('${esc(f.path)}','${esc(f.name)}',${f.file_count})">⋮</button></div>`).join('')
      + files.map(f => `<div class="card"><input type="checkbox" class="sel" value="${f.id}" onchange="updateBatch()">
          <div class="name">${tile(f.name)}${f.starred ? '★ ' : ''}${esc(f.name)}</div>
          <div class="mut">${fmt(f.size)} · ${when(f.updated_at)}</div>${ops(f)}</div>`).join('')
      + '</div>';
    return;
  }
  el.innerHTML = extra + `<table><thead><tr>
    <th><input type="checkbox" onchange="toggleAll(this)"></th>
    <th>名称</th><th>大小</th><th>修改时间</th><th>操作</th></tr></thead><tbody>`
    + folders.map(f => `<tr><td></td><td class="name"><span class="tile folder">📁</span><a onclick="go('${esc(f.path)}')">${esc(f.name)}</a>
        <div class="mut">${f.file_count} 个文件</div></td><td>${fmt(f.size)}</td><td></td>
        <td><button onclick="folderMenu('${esc(f.path)}','${esc(f.name)}',${f.file_count})">⋮</button></td></tr>`).join('')
    + files.map(f => `<tr><td><input type="checkbox" class="sel" value="${f.id}" onchange="updateBatch()"></td>
        <td class="name">${tile(f.name)}${f.starred ? '★ ' : ''}${esc(f.name)}<div class="mut">${esc(f.folder || '/')}</div></td>
        <td>${fmt(f.size)}</td><td class="mut">${when(f.updated_at)}</td><td>${ops(f)}</td></tr>`).join('')
    + '</tbody></table>';
}
async function showStorage() {
  const c = await (await api('/api/capacity')).json();
  const types = Object.entries(c.by_type).map(([t, v]) =>
    `<tr><td>${esc(t)}</td><td>${v.count}</td><td>${fmt(v.bytes)}</td></tr>`).join('');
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
function go(f) { folder = f; view = 'list'; refresh(); }
function selected() { return [...document.querySelectorAll('.sel:checked')].map(x => x.value); }
function toggleAll(box) { document.querySelectorAll('.sel').forEach(x => x.checked = box.checked); updateBatch(); }
function updateBatch() {
  const n = selected().length, bar = document.getElementById('batch');
  bar.style.display = n ? 'flex' : 'none';
  document.getElementById('batchn').textContent = '已选 ' + n + ' 个';
}
function clearSel() { document.querySelectorAll('.sel').forEach(x => x.checked = false); updateBatch(); }
async function batchTrash() {
  const ids = selected(); if (!ids.length) return;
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
      `确定删除选中的 ${ids.length} 个文件（共 ${fmt(bytes)}）？文件将移入回收站，可恢复。`,
      '移入回收站')) return;
  let ok = 0, fail = [];
  for (const id of ids) { try { await api(`/api/files/${id}/trash`, {method: 'POST'}); ok++; }
    catch (e) { fail.push(id); } }
  alert(`删除完成：成功 ${ok}，失败 ${fail.length}`); refresh();
}
async function batchStar() {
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
async function moveF(id) {
  const dest = prompt('移动到文件夹（空=根目录）', folder); if (dest === null) return;
  await api(`/api/files/${id}/move`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({folder: dest})});
  refresh();
}
async function moveFolder(path) {
  const dest = prompt('把文件夹「' + path + '」移动到（空=根目录，不能移进自己子文件夹）', '');
  if (dest === null) return;
  await api('/api/folders/move', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({from: path, to: dest})});
  refresh();
}
async function copyF(id) {
  const dest = prompt('复制到文件夹（空=根目录）', folder); if (dest === null) return;
  const d = await (await api(`/api/files/${id}/copy`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({folder: dest})})).json();
  if (d.status === 'skipped') alert('目标已有重复文件，已跳过');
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
  tasks.unshift(t); renderTransfers(); return t;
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
  renderTransfers();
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
  const shown = tasks.filter(t => taskInTab(t, transferTab));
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
  renderTransfers();
}
function cancelTask(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  t.cancelled = true; t.paused = false;
  if (t.onCancel) t.onCancel();
  taskFinish(t, 'cancelled');
}
function clearFinished() {
  for (let i = tasks.length - 1; i >= 0; i--)
    if (!['active', 'waiting', 'paused'].includes(tasks[i].status))
      tasks.splice(i, 1);
  renderTransfers();
}
async function downloadBlob(path, opts, filename) {
  const dlg = document.getElementById('dl'), bar = document.getElementById('dlbar'),
    note = document.getElementById('dlnote'), pauseBtn = document.getElementById('dlpause');
  document.getElementById('dlname').textContent = '下载 ' + filename;
  bar.value = 0; note.textContent = '准备…'; pauseBtn.textContent = '暂停';
  const task = newTask('down', filename, 0);  // 与传输页共用同一任务状态
  const ctrl = new AbortController();
  const syncDlg = () => { pauseBtn.textContent = task.paused ? '继续' : '暂停';
    note.textContent = task.paused ? '已暂停' : '下载中…'; };
  task.onToggle = syncDlg;
  task.onCancel = () => { ctrl.abort(); dlg.close(); };
  pauseBtn.onclick = () => toggleTask(task.id);
  document.getElementById('dlcancel').onclick = () => cancelTask(task.id);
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
async function preview(id) {
  const r = await api(`/api/files/${id}/preview`);
  window.open(URL.createObjectURL(await r.blob()), '_blank');
}
async function zipSelected() {
  const ids = selected(); if (!ids.length) return alert('先勾选文件');
  await downloadBlob('/api/zip', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ids})}, 'files.zip');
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
function enqueue(items) {  // items: [{file, folder}] 后台上传，不占界面
  for (const it of items) { it.task = newTask('up', it.file.name, it.file.size);
    pending.push(it); upTotal += it.file.size; upCount++; }
  updatePill();
  pump();
}
async function pump() {
  while (active < 2 && pending.length) {
    active++;
    uploadOne(pending.shift()).finally(() => { active--; pump();
      updatePill();
      if (!active && !pending.length) {
        const line = document.createElement('div');
        line.textContent = `本批完成：成功 ${doneN}，重复跳过 ${skipN}，失败 ${failN}`;
        queueEl.prepend(line);
        toast(`上传完成：成功 ${doneN}，重复跳过 ${skipN}，失败 ${failN}`);
        doneN = skipN = failN = 0; upTotal = 0; upDone = 0; upCount = 0;
        updatePill(); refresh();
      }});
  }
}
async function uploadOne({file, folder: dest, task}) {
  const line = document.createElement('div');
  line.innerHTML = `${esc(file.name)} <progress max="100" value="0"></progress> <span>准备…</span>
    <button class="tp">暂停</button> <button class="tc">丢弃</button>`;
  queueEl.prepend(line);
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
const drop = document.getElementById('drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over');
  enqueue([...e.dataTransfer.files].map(file => ({file, folder}))); });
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
document.getElementById('logoutbtn').onclick = logout;
document.getElementById('acclogout').onclick = logout;
document.getElementById('accountbtn').onclick = async () => {
  const d = await (await api('/api/account')).json();
  document.getElementById('accuser').value = d.username || 'admin';
  document.getElementById('acccur').value = '';
  document.getElementById('accnew').value = '';
  document.getElementById('accountdlg').showModal();
};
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
    password: document.getElementById('sharepwd').value};
  if (shareTarget.kind === 'file') body.file_id = shareTarget.target;
  else body.folder = shareTarget.target;
  const d = await (await api('/api/shares', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body)})).json();
  const link = location.origin + d.share.path;
  document.getElementById('sharelink').value = link;
  document.getElementById('sharenote').textContent =
    (d.share.expires_at ? '有效期至 ' + when(d.share.expires_at) : '永久有效')
    + (d.share.has_password ? ' · 需提取密码' : ' · 无需密码')
    + ' · 打开无需登录';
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
      · ${s.has_password ? '需提取密码' : '无需密码'} · 创建于 ${when(s.created_at)}</div>
      <input readonly value="${esc(location.origin + s.path)}" style="width:100%;padding:8px 10px;margin:6px 0;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink)">
      <button onclick="copyShare(this)">复制链接</button>
      <button onclick="revokeShare('${s.token}')">撤销链接</button></div>`).join('');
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
renderFilters();
ensureLogin().then(refresh);
</script></body></html>
"""


SHARE_HTML = r"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>外链分享 · Muse 文件系统</title>
<style>
:root{--bg:#eef2f7;--card:#fff;--ink:#1f2733;--mut:#7a8699;--line:#e4eaf2;
--blue:#2563eb;--blue2:#3b82f6;--soft:#e3ecfd;--shadow:0 6px 24px rgba(31,58,104,.10)}
@media (prefers-color-scheme:dark){:root{--bg:#12161d;--card:#1c222c;--ink:#e8edf5;
--mut:#93a1b5;--line:#2a333f;--soft:#22365c;--shadow:0 6px 24px rgba(0,0,0,.45)}}
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
margin:0;background:var(--bg);color:var(--ink)}
main{max-width:860px;margin:0 auto;padding:28px 16px 80px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;
box-shadow:var(--shadow);padding:24px}
h1{font-size:22px;margin:0 0 6px;word-break:break-all}
.mut{color:var(--mut);font-size:13px}
button{border:1px solid var(--line);border-radius:10px;background:var(--card);
color:var(--ink);padding:8px 16px;cursor:pointer;font-size:14px}
button.primary{background:linear-gradient(135deg,var(--blue2),var(--blue));
color:#fff;border:0;font-weight:600}
input{width:100%;padding:12px 14px;margin:10px 0;border:1px solid var(--line);
border-radius:12px;background:var(--card);color:var(--ink);font-size:15px}
table{width:100%;border-collapse:collapse;margin-top:14px}
td,th{padding:11px 10px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}
.name{word-break:break-all}
a{color:var(--blue);text-decoration:none;cursor:pointer}
#preview{margin-top:16px}
#preview img{max-width:100%;border-radius:12px}
#preview pre{white-space:pre-wrap;word-break:break-all;background:var(--bg);
border-radius:12px;padding:16px;max-height:60vh;overflow:auto}
.err{color:#dc2626}
</style></head><body><main>
<div class="card" id="box"><p class="mut">正在打开分享…</p></div>
</main><script>
const token = location.pathname.split('/').filter(Boolean).pop();
let pwd = sessionStorage.getItem('share_pwd_' + token) || '';
let info = null, curFolder = '';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n/1024).toFixed(1) + ' KB'
  : n < 1073741824 ? (n/1048576).toFixed(1) + ' MB' : (n/1073741824).toFixed(2) + ' GB';
async function sapi(path) {
  const r = await fetch('/api/share/' + token + path,
    {headers: pwd ? {'X-Share-Password': pwd} : {}});
  return r;
}
async function load() {
  const box = document.getElementById('box');
  const r = await sapi('');
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && d.need_password) return askPassword('');
  if (!r.ok) { box.innerHTML = '<h1>分享不可用</h1><p class="err">' +
    esc(d.error || '链接失效') + '</p><p class="mut">Muse 文件系统 · 外链分享</p>'; return; }
  info = d;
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
  const r = await fetch('/api/share/' + token + '/verify', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({password: pwd})});
  if (!r.ok) { const d = await r.json().catch(() => ({}));
    return askPassword(d.error || '提取密码不对'); }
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
        <td><button onclick="preview('${f.id}')">预览</button>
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
async function preview(fileId) {
  const r = await sapi('/preview' + (fileId ? '?file_id=' + fileId : ''));
  if (!r.ok) { const d = await r.json().catch(() => ({}));
    alert('预览失败：' + (d.error || r.status)); return; }
  const blob = await r.blob(), el = document.getElementById('preview');
  if (blob.type.startsWith('image/'))
    el.innerHTML = '<img src="' + URL.createObjectURL(blob) + '">';
  else if (blob.type.startsWith('text/'))
    el.innerHTML = '<pre>' + esc(await blob.text()) + '</pre>';
  else window.open(URL.createObjectURL(blob), '_blank');
}
load();
</script></body></html>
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
