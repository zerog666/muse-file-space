#!/usr/bin/env python3
"""Muse 文件系统 · 独立参考实现（Python 3 标准库，零依赖）。

一套私人文件系统：搜索、我的文件/最近使用/已加星标/回收站/存储空间、
排序、列表/网格、文件夹文件数、悬浮新建（上传文件/整个文件夹/新建文件夹/
新建文本）、拖拽/点击/粘贴上传、分片断点续传、去重自动跳过、预览、下载、
多文件/文件夹 ZIP 打包下载（下载进度弹窗可暂停/继续/取消）、重命名、移动/复制、星标、批量操作、完整性检查，
协作者权限可按全局/文件夹/单文件三级单独授权（单文件 > 文件夹 > 全局），
以及给助手分页读文本的 /api/files/<id>/text 接口（UTF-8/GB18030）。

用法：
    FILE_SPACE_TOKEN=你的口令 python3 server.py [--host 127.0.0.1] [--port 8765] [--data ./data]

- 部署者口令只从环境变量 FILE_SPACE_TOKEN 读；没设则随机生成并在启动时打印一次。
- 可选协作者口令 FILE_SPACE_COLLAB_TOKEN：协作者能做什么由空间内
  「协作者权限」开关决定（全读写/只读/关闭，持久保存）。
  新装默认只读；老部署已有保存设置不变，没有保存设置的升级后按只读。
  平台层给了协作者权限、空间内部守卫却只认部署者，是共享云盘打不开的
  常见坑；拒绝时返回 403 并带真实原因，不要伪装成网络错误。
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
COLLAB_TOKEN = None
LOCK = threading.Lock()
META = None  # {"files": {id: {...}}, "folders": [...], "settings": {...}}
COLLAB_MODES = ("full", "readonly", "off")  # 全读写 / 只读 / 关闭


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
    # 协作者权限开关：新装默认只读，持久保存在 meta.json；
    # 老部署已有保存设置不变，没有保存设置的升级后按只读
    if META["settings"].get("collaborator_access") not in COLLAB_MODES:
        META["settings"]["collaborator_access"] = "readonly"
    # 老数据兜底：星标/最近/回收站时间等新字段
    META["settings"].setdefault("folder_access", {})
    for rec in META["files"].values():
        rec.setdefault("collab_mode", "inherit")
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
        "collab_mode": rec.get("collab_mode", "inherit"),
        "effective_collab_mode": effective_file_mode(rec),
    }


def effective_folder_mode(path):
    """文件夹协作者权限：自身 > 最近祖先 > 全局。"""
    access = META["settings"].get("folder_access", {})
    cur = norm_folder(path)
    while True:
        mode = access.get(cur)
        if mode in COLLAB_MODES:
            return mode
        if not cur:
            break
        cur = cur.rsplit("/", 1)[0] if "/" in cur else ""
    return META["settings"].get("collaborator_access", "readonly")


def effective_file_mode(rec):
    """单文件协作者权限：单文件 > 文件夹 > 全局。"""
    mode = rec.get("collab_mode", "inherit")
    if mode in COLLAB_MODES:
        return mode
    return effective_folder_mode(rec.get("folder", ""))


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


# ---------- HTTP 层 ----------

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "MuseFileSpace/1.0"

    def log_message(self, fmt, *args):  # 只打一行简短日志，不打口令
        sys_stderr = __import__("sys").stderr
        sys_stderr.write("%s %s\n" % (self.command, self.path.split("?")[0]))

    # --- 工具 ---
    def role(self, query):
        """返回 'owner' / 'collaborator' / None。"""
        auth = self.headers.get("Authorization", "")
        given = auth[7:] if auth.startswith("Bearer ") else query.get("token", [None])[0]
        if given is None:
            return None
        if secrets.compare_digest(given, TOKEN):
            return "owner"
        if COLLAB_TOKEN and secrets.compare_digest(given, COLLAB_TOKEN):
            return "collaborator"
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
            if not path.startswith("/api/"):
                return self.send_json({"error": "not found"}, 404)
            role = self.role(query)
            if role is None:
                return self.send_json({"error": "unauthorized：口令不对"}, 401)
            with LOCK:
                # 协作者守卫与空间内权限开关一致；拒绝返回 403+真实原因，
                # 不要伪装成网络错误（共享云盘打不开的常见坑）。
                if role == "collaborator":
                    # 全局关闭且无单独放行时整体拒绝；有文件夹/单文件
                    # 单独授权时由各接口按有效档位判定
                    mode = META["settings"]["collaborator_access"]
                    has_override = bool(
                        META["settings"].get("folder_access")) or any(
                        r.get("collab_mode") in COLLAB_MODES
                        for r in META["files"].values())
                    if mode == "off" and not has_override:
                        return self.send_json(
                            {"error": "forbidden：协作者权限已关闭"}, 403)
                self._role = role
                return self.api(method, path, query)
        except BrokenPipeError:
            pass
        except Exception as e:  # 如实报错，不静默
            try:
                self.send_json({"error": "%s: %s" % (type(e).__name__, e)}, 500)
            except Exception:
                pass

    # --- 协作者权限判定（单文件 > 文件夹 > 全局）---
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

    def deny(self, mode, write=False):
        if self._role != "collaborator":
            return None
        if mode == "off" or (write and mode != "full"):
            self.drain_body()
        if mode == "off":
            self.send_json({"error": "forbidden：协作者权限已关闭"}, 403)
            return True
        if write and mode != "full":
            self.send_json(
                {"error": "forbidden：协作者为只读，不能修改"}, 403)
            return True
        return None

    def visible(self, rec):
        return (self._role != "collaborator"
                or effective_file_mode(rec) != "off")

    def api(self, method, path, query):
        q = lambda k, d="": query.get(k, [d])[0]

        if path == "/api/list" and method == "GET":
            folder = norm_folder(q("folder"))
            if folder:
                denied = self.deny(effective_folder_mode(folder))
                if denied:
                    return denied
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
                     and self.visible(r)]
            sort_files(files, q("sort", "name"))
            details = []
            for f in sorted(subfolders):  # 文件夹永远排在文件前面
                if (self._role == "collaborator"
                        and effective_folder_mode(f) == "off"):
                    continue
                count, size = folder_stats(f)
                details.append({"path": f, "name": f.split("/")[-1],
                                "file_count": count, "size": size,
                                "collab_mode": META["settings"].get(
                                    "folder_access", {}).get(f, "inherit"),
                                "effective_collab_mode":
                                    effective_folder_mode(f)})
            return self.send_json({"folder": folder,
                                   "folders": [d["path"] for d in details],
                                   "folder_details": details,
                                   "files": files})

        if path == "/api/search" and method == "GET":  # 只按文件名搜，不搜全文
            needle = q("q").lower()
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and needle in r["name"].lower()
                     and self.visible(r)]
            sort_files(files, q("sort", "name"))
            return self.send_json({"files": files})

        if path == "/api/recent" and method == "GET":
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and r.get("last_opened_at")
                     and self.visible(r)]
            files.sort(key=lambda r: -r["last_opened_at"])
            return self.send_json({"files": files[:100]})

        if path == "/api/starred" and method == "GET":
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and r.get("starred")
                     and self.visible(r)]
            sort_files(files, q("sort", "name"))
            return self.send_json({"files": files})

        if path == "/api/trash" and method == "GET":
            files = [public_rec(r) for r in META["files"].values()
                     if r["trashed"] and self.visible(r)]
            files.sort(key=lambda r: -(r.get("trashed_at") or 0))
            return self.send_json({"files": files})

        if path == "/api/trash/purge-old" and method == "POST":
            if self._role != "owner":
                self.drain_body()
                return self.send_json(
                    {"error": "forbidden：只有部署者能彻底清理回收站"}, 403)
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
            if self._role != "owner":
                self.drain_body()
                return self.send_json(
                    {"error": "forbidden：只有部署者能清空回收站"}, 403)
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

        if path == "/api/settings" and method == "GET":
            return self.send_json({
                "collaborator_access": META["settings"]["collaborator_access"],
                "role": self._role,
                "folder_access": META["settings"].get("folder_access", {}),
                "collaborator_token_set": bool(COLLAB_TOKEN)})

        if path == "/api/settings" and method == "POST":
            if self._role != "owner":
                self.drain_body()
                return self.send_json(
                    {"error": "forbidden：只有部署者能改协作者权限"}, 403)
            mode = self.read_json().get("collaborator_access")
            if mode not in COLLAB_MODES:
                return self.send_json(
                    {"error": "collaborator_access 须为 full/readonly/off"}, 400)
            META["settings"]["collaborator_access"] = mode
            save_meta()  # 持久保存，重启不丢
            return self.send_json({"ok": True, "collaborator_access": mode})

        if path == "/api/folders/access" and method == "POST":
            if self._role != "owner":
                self.drain_body()
                return self.send_json(
                    {"error": "forbidden：只有部署者能改协作者权限"}, 403)
            body = self.read_json()
            folder = norm_folder(body.get("path", ""))
            mode = body.get("mode", "inherit")
            if not folder or mode not in COLLAB_MODES + ("inherit",):
                return self.send_json(
                    {"error": "path 必填，mode 须为 inherit/full/readonly/off"},
                    400)
            access = META["settings"].setdefault("folder_access", {})
            if mode == "inherit":
                access.pop(folder, None)
            else:
                access[folder] = mode
            save_meta()
            return self.send_json({"ok": True, "path": folder, "mode": mode,
                                   "effective_collab_mode":
                                       effective_folder_mode(folder)})

        if path == "/api/folders/rename" and method == "POST":
            body = self.read_json()
            src = norm_folder(body.get("from", ""))
            name = os.path.basename(body.get("name", "")).strip()
            if not src or not name:
                return self.send_json({"error": "from/name required"}, 400)
            denied = self.deny(effective_folder_mode(src), write=True)
            if denied:
                return denied
            parent = src.rsplit("/", 1)[0] if "/" in src else ""
            dst = (parent + "/" if parent else "") + name
            if dst != src and dst in META["folders"]:
                return self.send_json(
                    {"error": "目标已存在同名文件夹：%s" % dst}, 409)
            META["folders"] = [
                dst + f[len(src):] if f == src or f.startswith(src + "/") else f
                for f in META["folders"]]
            access = META["settings"].setdefault("folder_access", {})
            for key in list(access):
                if key == src or key.startswith(src + "/"):
                    access[dst + key[len(src):]] = access.pop(key)
            for rec in META["files"].values():
                if rec["folder"] == src or rec["folder"].startswith(src + "/"):
                    rec["folder"] = dst + rec["folder"][len(src):]
            save_meta()
            return self.send_json({"ok": True, "from": src, "to": dst})

        if path == "/api/folders" and method == "POST":
            folder = norm_folder(self.read_json().get("path", ""))
            if not folder:
                return self.send_json({"error": "path required"}, 400)
            denied = self.deny(effective_folder_mode(folder), write=True)
            if denied:
                return denied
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
            denied = self.deny(effective_folder_mode(src), write=True)
            if denied:
                return denied
            # 文件夹删除：其中文件进回收站（可恢复），文件夹登记移除；
            # 协作者看不到（单独关闭）的文件不删，文件夹会因其存在而保留
            trashed = 0
            for rec in META["files"].values():
                if (not rec["trashed"] and self.visible(rec)
                        and (rec["folder"] == src
                             or rec["folder"].startswith(src + "/"))):
                    rec["trashed"] = True
                    rec["trashed_at"] = int(time.time())
                    trashed += 1
            META["folders"] = [
                f for f in META["folders"]
                if f != src and not f.startswith(src + "/")]
            access = META["settings"].setdefault("folder_access", {})
            for key in list(access):
                if key == src or key.startswith(src + "/"):
                    del access[key]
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
            denied = (self.deny(effective_folder_mode(src), write=True)
                      or self.deny(effective_folder_mode(dst_parent),
                                   write=True))
            if denied:
                return denied
            META["folders"] = [
                dst + f[len(src):] if f == src or f.startswith(src + "/") else f
                for f in META["folders"]]
            access = META["settings"].setdefault("folder_access", {})
            for key in list(access):
                if key == src or key.startswith(src + "/"):
                    access[dst + key[len(src):]] = access.pop(key)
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
                       if self.visible(r))
            by_type = {}
            for rec in META["files"].values():
                if rec["trashed"] or not self.visible(rec):
                    continue
                t = type_of(rec["name"])
                by_type.setdefault(t, {"bytes": 0, "count": 0})
                by_type[t]["bytes"] += rec["size"]
                by_type[t]["count"] += 1
            largest = sorted(
                (public_rec(r) for r in META["files"].values()
                 if not r["trashed"] and self.visible(r)),
                key=lambda r: -r["size"])[:10]
            # 重复组：同名+同扩展名+同大小（跨文件夹也算，供清理参考）
            groups = {}
            for rec in META["files"].values():
                if rec["trashed"] or not self.visible(rec):
                    continue
                key = (rec["name"], rec["size"])
                groups.setdefault(key, []).append(public_rec(rec))
            duplicates = [{"name": k[0], "size": k[1], "files": v}
                          for k, v in groups.items() if len(v) > 1]
            return self.send_json({
                "used_bytes": used,
                "file_count": sum(1 for r in META["files"].values()
                                  if self.visible(r)),
                "trashed_count": sum(1 for r in META["files"].values()
                                     if r["trashed"] and self.visible(r)),
                "by_type": by_type,
                "largest": largest,
                "duplicates": duplicates,
                "quota_bytes": None,  # 自托管无配额上限，取决于磁盘
            })

        if path == "/api/duplicates/cleanup" and method == "POST":
            denied = self.deny(
                META["settings"]["collaborator_access"], write=True)
            if denied:
                return denied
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
            denied = self.deny(effective_folder_mode(folder), write=True)
            if denied:
                return denied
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
                   "last_opened_at": None, "trashed_at": None,
                   "collab_mode": "inherit"}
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
            denied = self.deny(effective_folder_mode(folder), write=True)
            if denied:
                return denied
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
                   "last_opened_at": None, "trashed_at": None,
                   "collab_mode": "inherit"}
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
            denied = self.deny(effective_folder_mode(folder), write=True)
            if denied:
                return denied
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
                   "trashed_at": None, "collab_mode": "inherit"}
            META["files"][file_id] = rec
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})

        if path == "/api/zip" and method == "POST":
            body = self.read_json()
            ids = body.get("ids", [])
            folder = norm_folder(body.get("folder", ""))
            recs = []
            if folder:
                denied = self.deny(effective_folder_mode(folder))
                if denied:
                    return denied
                recs = [r for r in META["files"].values()
                        if not r["trashed"] and self.visible(r)
                        and (r["folder"] == folder
                             or r["folder"].startswith(folder + "/"))]
                zip_name = folder.split("/")[-1] + ".zip"
            else:
                recs = [META["files"][i] for i in ids
                        if i in META["files"] and self.visible(META["files"][i])]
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
                            if (self._role == "collaborator"
                                    and effective_folder_mode(f) == "off"):
                                continue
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
            if action == "access" and method == "POST":
                if self._role != "owner":
                    self.drain_body()
                    return self.send_json(
                        {"error": "forbidden：只有部署者能改协作者权限"}, 403)
                mode = self.read_json().get("mode", "inherit")
                if mode not in COLLAB_MODES + ("inherit",):
                    return self.send_json(
                        {"error": "mode 须为 inherit/full/readonly/off"}, 400)
                rec["collab_mode"] = mode
                save_meta()
                return self.send_json({"ok": True, "file": public_rec(rec)})
            write_actions = ("trash", "restore", "rename", "star", "copy",
                             "move", "content")
            if action in write_actions or (action is None
                                           and method == "DELETE"):
                if action is None and self._role != "owner":
                    return self.send_json(
                        {"error": "forbidden：只有部署者能彻底删除"}, 403)
                denied = self.deny(effective_file_mode(rec), write=True)
                if denied:
                    return denied
            elif action != "touch":
                denied = self.deny(effective_file_mode(rec))
                if denied:
                    return denied
            if action in ("download", "preview", "text") and method == "GET":
                if (self._role == "owner"
                        or effective_file_mode(rec) == "full"):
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
                denied = self.deny(effective_folder_mode(folder), write=True)
                if denied:
                    return denied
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
                denied = self.deny(effective_folder_mode(dest), write=True)
                if denied:
                    return denied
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
<title>文件系统</title>
<style>
:root{--bg:#eef2f7;--card:#fff;--ink:#1f2733;--mut:#7a8699;--line:#e4eaf2;
--blue:#2563eb;--blue2:#3b82f6;--soft:#e3ecfd;--shadow:0 6px 24px rgba(31,58,104,.10)}
@media (prefers-color-scheme:dark){:root{--bg:#12161d;--card:#1c222c;--ink:#e8edf5;
--mut:#93a1b5;--line:#2a333f;--soft:#22365c;--shadow:0 6px 24px rgba(0,0,0,.45)}}
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
margin:0;background:var(--bg);color:var(--ink)}
header{padding:16px 20px 12px;background:var(--card);border-bottom:1px solid var(--line);
position:sticky;top:0;z-index:4}
h1{font-size:19px;margin:0 0 12px;letter-spacing:.02em}
#search{width:100%;padding:12px 18px;border:1px solid var(--line);border-radius:999px;
font-size:15px;background:var(--card);color:var(--ink);box-shadow:var(--shadow);outline:none}
#search:focus{border-color:var(--blue2)}
nav{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
nav button{border:1px solid transparent;border-radius:999px;background:transparent;
color:var(--ink);padding:7px 16px;cursor:pointer;font-size:14px}
nav button.on{background:var(--soft);color:var(--blue);font-weight:600}
button{border:1px solid var(--line);border-radius:10px;background:var(--card);
color:var(--ink);padding:6px 12px;cursor:pointer}
button:hover{border-color:var(--blue2)}
main{max-width:1020px;margin:0 auto;padding:16px 16px 120px}
.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0}
.toolbar select{border:1px solid var(--line);border-radius:10px;padding:6px 8px;
background:var(--card);color:var(--ink)}
.collabcard{display:flex;align-items:center;gap:8px;background:var(--card);
border:1px solid var(--line);border-radius:14px;padding:6px 10px;box-shadow:var(--shadow)}
.seg{display:flex;background:var(--bg);border-radius:999px;padding:3px}
.seg button{border:0;background:transparent;border-radius:999px;padding:5px 13px;font-size:13px}
.seg button.on{background:var(--blue);color:#fff;font-weight:600;box-shadow:0 2px 8px rgba(37,99,235,.35)}
#filters{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 12px}
#filters button{border-radius:999px;padding:5px 14px;font-size:13px}
#filters button.on{background:var(--blue);color:#fff;border-color:var(--blue);font-weight:600}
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
#fab{position:fixed;right:22px;bottom:88px;background:linear-gradient(135deg,var(--blue2),var(--blue));
color:#fff;border:0;border-radius:18px;padding:15px 24px;font-size:16px;font-weight:600;
box-shadow:0 10px 26px rgba(37,99,235,.4);z-index:6}
#fabmenu{position:fixed;right:22px;bottom:156px;background:var(--card);
border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow);
padding:8px;display:none;z-index:6;min-width:190px}
#fabmenu button{display:block;width:100%;border:0;text-align:left;padding:11px 14px;
background:transparent;border-radius:10px;font-size:14px}
#fabmenu button:hover{background:var(--soft)}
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
</style></head><body>
<header>
<h1>文件系统</h1>
<input id="search" placeholder="在云盘中搜索（按文件名）">
<nav id="nav">
<button data-view="list" class="on">我的文件</button>
<button data-view="recent">最近使用</button>
<button data-view="starred">已加星标</button>
<button data-view="trash">回收站</button>
<button data-view="storage">存储空间</button>
</nav>
</header>
<main>
<div class="toolbar">
<span id="crumbs"></span><span style="flex:1"></span>
<span class="collabcard"><span class="mut">协作者权限</span>
<span class="seg" id="collabseg">
<button data-mode="full">全读写</button><button data-mode="readonly">只读</button><button data-mode="off">关闭</button>
</span></span>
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
<button id="fab">+ 新建</button>
<div id="fabmenu">
<button onclick="pickFiles()">上传文件</button>
<button onclick="pickFolder()">上传整个文件夹</button>
<button onclick="newFolder()">新建文件夹</button>
<button onclick="newText()">新建文本文件</button>
</div>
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
<script>
let token = localStorage.getItem('fs_token') || '';
if (!token) { token = prompt('输入访问口令') || ''; localStorage.setItem('fs_token', token); }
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
document.getElementById('collabseg').addEventListener('click', async e => {
  const mode = e.target.dataset && e.target.dataset.mode; if (!mode) return;
  await api('/api/settings', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({collaborator_access: mode})});
  toast('协作者权限已保存');
  refresh();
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
document.getElementById('fab').addEventListener('click', () => {
  const m = document.getElementById('fabmenu');
  m.style.display = m.style.display === 'block' ? 'none' : 'block';
});
function pickFiles() { document.getElementById('fabmenu').style.display = 'none';
  document.getElementById('picker').click(); }
function pickFolder() { document.getElementById('fabmenu').style.display = 'none';
  document.getElementById('dirpicker').click(); }

async function refresh() {
  document.querySelectorAll('#nav button').forEach(b =>
    b.classList.toggle('on', b.dataset.view === view));
  document.getElementById('viewtoggle').textContent = grid ? '列表' : '网格';
  crumbs();
  const s = await (await api('/api/settings')).json();
  document.querySelectorAll('#collabseg button').forEach(b =>
    b.classList.toggle('on', b.dataset.mode === s.collaborator_access));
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
const modeName = m => ({full:'全读写',readonly:'只读',off:'关闭',inherit:'跟随'})[m] || m;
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
function accessMenu(kind, target, current) {
  showMenu('协作者权限（当前：' + modeName(current) + '）',
    [['跟随', () => setAccess(kind, target, 'inherit')],
     ['全读写', () => setAccess(kind, target, 'full')],
     ['只读', () => setAccess(kind, target, 'readonly')],
     ['关闭', () => setAccess(kind, target, 'off')]]);
}
async function setAccess(kind, target, mode) {
  if (kind === 'file')
    await api(`/api/files/${target}/access`, {method: 'POST',
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mode})});
  else
    await api('/api/folders/access', {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({path: target, mode})});
  refresh();
}
function fileMenu(id) {
  const f = menuFiles[id];
  if (view === 'trash') return showMenu(f.name,
    [['恢复', () => restoreF(id)], ['彻底删除', () => purge(id)]]);
  showMenu(f.name, [
    ['预览', () => preview(id)], ['下载', () => download(id, f.name)],
    ['详情', () => detail(id)],
    ['协作者权限：' + modeName(f.collab_mode) +
      '（生效 ' + modeName(f.effective_collab_mode) + '）',
     () => accessMenu('file', id, f.collab_mode)],
    ['编辑文本', () => editText(id, f.name)],
    ['重命名', () => renameF(id, f.name)], ['移动', () => moveF(id)],
    ['复制', () => copyF(id)],
    [f.starred ? '取消星标' : '加星标', () => starF(id, f.starred ? 0 : 1)],
    ['删除', () => trashFile(id, f.name)]]);
}
function folderMenu(path, name, mode, eff, count) {
  showMenu('文件夹 ' + name, [
    ['打开', () => go(path)], ['打包下载', () => zipFolder(path, name)],
    ['协作者权限：' + modeName(mode) + '（生效 ' + modeName(eff) + '）',
     () => accessMenu('folder', path, mode)],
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
    el.innerHTML = extra + '<div class="empty"><span class="badge2">☁</span><br>这里是空的<br><span class="mut">点右下角「+ 新建」上传文件，上传在后台进行</span></div>';
    return;
  }
  if (grid) {
    el.innerHTML = extra + '<div class="grid">'
      + folders.map(f => `<div class="card"><span class="tile folder">📁</span><a onclick="go('${esc(f.path)}')">${esc(f.name)}</a>
          <div class="mut">${f.file_count} 个文件 · ${fmt(f.size)}</div>
          <span class="badge">协作者${modeName(f.effective_collab_mode)}</span>
          <button onclick="folderMenu('${esc(f.path)}','${esc(f.name)}','${f.collab_mode}','${f.effective_collab_mode}',${f.file_count})">⋮</button></div>`).join('')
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
        <div class="mut">${f.file_count} 个文件 · <span class="badge">协作者${modeName(f.effective_collab_mode)}</span></div></td><td>${fmt(f.size)}</td><td></td>
        <td><button onclick="folderMenu('${esc(f.path)}','${esc(f.name)}','${f.collab_mode}','${f.effective_collab_mode}',${f.file_count})">⋮</button></td></tr>`).join('')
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
  document.getElementById('fabmenu').style.display = 'none';
  const name = prompt('文件夹名'); if (!name) return;
  await api('/api/folders', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({path: folder ? folder + '/' + name : name})});
  view = 'list'; refresh();
}
async function newText() {
  document.getElementById('fabmenu').style.display = 'none';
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
async function downloadBlob(path, opts, filename) {
  const dlg = document.getElementById('dl'), bar = document.getElementById('dlbar'),
    note = document.getElementById('dlnote'), pauseBtn = document.getElementById('dlpause');
  document.getElementById('dlname').textContent = '下载 ' + filename;
  bar.value = 0; note.textContent = '准备…'; pauseBtn.textContent = '暂停';
  let paused = false, cancelled = false;
  const ctrl = new AbortController();
  pauseBtn.onclick = () => { paused = !paused;
    pauseBtn.textContent = paused ? '继续' : '暂停';
    note.textContent = paused ? '已暂停' : '下载中…'; };
  document.getElementById('dlcancel').onclick = () => {
    cancelled = true; ctrl.abort(); dlg.close(); };
  dlg.showModal();
  try {
    const r = await api(path, Object.assign({}, opts, {signal: ctrl.signal}));
    const total = +r.headers.get('Content-Length') || 0;
    const reader = r.body.getReader(), chunks = []; let got = 0;
    while (true) {
      while (paused && !cancelled) await new Promise(res => setTimeout(res, 200));
      if (cancelled) return;
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      bar.value = total ? got * 100 / total : 0;
      note.textContent = fmt(got) + (total ? ' / ' + fmt(total) : '');
    }
    if (cancelled) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(chunks)); a.download = filename; a.click();
    note.textContent = '完成';
  } catch (e) { if (!cancelled) note.textContent = '失败：' + e.message; }
  finally { if (!cancelled) setTimeout(() => dlg.close(), 600); }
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
  for (const it of items) { pending.push(it); upTotal += it.file.size; upCount++; }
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
async function uploadOne({file, folder: dest}) {
  const line = document.createElement('div');
  line.innerHTML = `${esc(file.name)} <progress max="100" value="0"></progress> <span>准备…</span>
    <button>丢弃</button>`;
  queueEl.prepend(line);
  const bar = line.querySelector('progress'), note = line.querySelector('span');
  let dropped = false, uploadId = null, counted = 0;
  const countBytes = n => { upDone += n - counted; counted = n; updatePill(); };
  line.querySelector('button').onclick = async () => {
    dropped = true;
    if (uploadId) fetch('/api/upload/' + uploadId, {method: 'DELETE', headers: H()});
    note.textContent = '已丢弃';
  };
  for (let attempt = 0; attempt < 3 && !dropped; attempt++) {
    try {
      const init = await (await api('/api/upload/init', {method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: file.name, folder: dest, size: file.size})})).json();
      if (init.status === 'skipped') { note.textContent = '重复，已跳过'; bar.value = 100; countBytes(file.size); skipN++; return; }
      uploadId = init.upload_id;
      let offset = init.offset; const CH = 8 * 1024 * 1024;
      while (offset < file.size && !dropped) {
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
      if (dropped) return;
      const done = await (await api(`/api/upload/${uploadId}/complete`, {method: 'POST'})).json();
      countBytes(file.size);
      if (done.status === 'skipped') { note.textContent = '重复，已跳过'; skipN++; }
      else { note.textContent = '完成'; doneN++; }
      bar.value = 100; return;
    } catch (e) {
      if (attempt < 2) { note.textContent = '失败，排队重试…';
        await new Promise(r => setTimeout(r, [2000, 5000, 10000][attempt])); }
    }
  }
  if (!dropped) { note.textContent = '失败'; failN++;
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
renderFilters();
refresh();
</script></body></html>
"""


def main():
    global DATA_DIR, TOKEN, COLLAB_TOKEN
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
    COLLAB_TOKEN = os.environ.get("FILE_SPACE_COLLAB_TOKEN", "") or None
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
