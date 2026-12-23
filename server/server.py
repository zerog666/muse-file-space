#!/usr/bin/env python3
"""Muse 文件系统 · 独立参考实现（Python 3 标准库，零依赖）。

一套私人文件系统：文件夹、拖拽/点击上传、分片断点续传、去重自动跳过、
搜索、预览、下载、多文件 ZIP、回收站、复制、完整性检查、容量显示，
以及给助手分页读文本的 /api/files/<id>/text 接口（UTF-8/GB18030）。

用法：
    FILE_SPACE_TOKEN=你的口令 python3 server.py [--host 127.0.0.1] [--port 8765] [--data ./data]

- 主人口令只从环境变量 FILE_SPACE_TOKEN 读；没设则随机生成并在启动时打印一次。
- 可选协作者口令 FILE_SPACE_COLLAB_TOKEN：协作者能做什么由空间内
  「协作者权限」开关决定（全读写/只读/关闭，持久保存）。
  新装默认只读；老部署已有保存设置不变，没有保存设置的升级后按只读。
  平台层给了协作者权限、空间内部守卫却只认主人，是共享云盘打不开的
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
COLLAB_MODES = ("full", "readonly", "off")
LOCK = threading.Lock()
META = None  # {"files": {...}, "folders": [...], "settings": {...}}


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
        META = {"files": {}, "folders": [], "settings": {}}
    META.setdefault("files", {})
    META.setdefault("folders", [])
    META.setdefault("settings", {})
    # 协作者权限开关：新装默认只读，持久保存在 meta.json；
    # 老部署已有保存设置不变，没有保存设置的升级后按只读
    if META["settings"].get("collaborator_access") not in COLLAB_MODES:
        META["settings"]["collaborator_access"] = "readonly"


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
    return {k: rec[k] for k in
            ("id", "name", "folder", "size", "sha256", "trashed", "created_at")}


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
        auth = self.headers.get("Authorization", "")
        cand = auth[7:] if auth.startswith("Bearer ") else query.get("token", [None])[0]
        if cand is None:
            return None
        if TOKEN and secrets.compare_digest(cand, TOKEN):
            return "owner"
        if COLLAB_TOKEN and secrets.compare_digest(cand, COLLAB_TOKEN):
            return "collaborator"
        return None

    def authed(self, query):
        return self.role(query) is not None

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
                return self.send_json({"error": "unauthorized"}, 401)
            if role == "collaborator":
                mode = META["settings"].get("collaborator_access", "readonly")
                deny = None
                if mode == "off":
                    deny = "协作者权限已关闭"
                elif path == "/api/collab-permission" and method != "GET":
                    deny = "只有主人能改协作者权限"
                elif mode == "readonly" and method != "GET" and path != "/api/zip":
                    deny = "协作者权限为只读，不能上传或修改"
                if deny:
                    self.read_body()
                    return self.send_json({"error": deny}, 403)
            with LOCK:
                return self.api(method, path, query, role)
        except BrokenPipeError:
            pass
        except Exception as e:  # 如实报错，不静默
            try:
                self.send_json({"error": "%s: %s" % (type(e).__name__, e)}, 500)
            except Exception:
                pass

    def api(self, method, path, query, role="owner"):
        if path == "/api/collab-permission":
            mode = META["settings"].get("collaborator_access", "readonly")
            if method == "GET":
                return self.send_json({
                    "mode": mode, "role": role,
                    "canManage": role == "owner",
                    "canWrite": role == "owner" or mode == "full"})
            if method == "POST":
                if role != "owner":
                    self.read_body()
                    return self.send_json({"error": "只有主人能改协作者权限"}, 403)
                mode = self.read_json().get("mode")
                if mode not in COLLAB_MODES:
                    return self.send_json({"error": "mode 须为 full/readonly/off"}, 400)
                META["settings"]["collaborator_access"] = mode
                save_meta()
                return self.send_json({"ok": True, "mode": mode, "role": role,
                                       "canManage": True, "canWrite": True})
        q = lambda k, d="": query.get(k, [d])[0]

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
                     if not r["trashed"] and r["folder"] == folder]
            files.sort(key=lambda r: r["name"].lower())
            return self.send_json({"folder": folder,
                                   "folders": sorted(subfolders),
                                   "files": files})

        if path == "/api/search" and method == "GET":
            needle = q("q").lower()
            files = [public_rec(r) for r in META["files"].values()
                     if not r["trashed"] and needle in r["name"].lower()]
            files.sort(key=lambda r: r["name"].lower())
            return self.send_json({"files": files})

        if path == "/api/trash" and method == "GET":
            files = [public_rec(r) for r in META["files"].values() if r["trashed"]]
            files.sort(key=lambda r: r["name"].lower())
            return self.send_json({"files": files})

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

        if path == "/api/capacity" and method == "GET":
            used = sum(r["size"] for r in META["files"].values())
            return self.send_json({
                "used_bytes": used,
                "file_count": len(META["files"]),
                "quota_bytes": None,  # 自托管无配额上限，取决于磁盘
            })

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
                   "trashed": False, "created_at": int(time.time())}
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
                   "trashed": False, "created_at": int(time.time())}
            META["files"][file_id] = rec
            save_meta()
            return self.send_json({"status": "done", "file": public_rec(rec)})

        if path == "/api/zip" and method == "POST":
            ids = self.read_json().get("ids", [])
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                for fid in ids:
                    rec = META["files"].get(fid)
                    if rec and os.path.exists(blob_path(fid)):
                        arc = (rec["folder"] + "/" if rec["folder"] else "") + rec["name"]
                        z.write(blob_path(fid), arc)
            return self.send_bytes(buf.getvalue(), "application/zip",
                                   filename="files.zip")

        m = re.match(r"^/api/files/([0-9a-f]+)(?:/(\w+))?$", path)
        if m:
            file_id, action = m.group(1), m.group(2)
            rec = META["files"].get(file_id)
            if not rec:
                return self.send_json({"error": "no such file"}, 404)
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
            if action == "trash" and method == "POST":
                rec["trashed"] = True
                save_meta()
                return self.send_json({"ok": True})
            if action == "restore" and method == "POST":
                rec["trashed"] = False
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
                               trashed=False, created_at=int(time.time()))
                META["files"][new_id] = new_rec
                save_meta()
                return self.send_json({"status": "done",
                                       "file": public_rec(new_rec)})
            if action == "move" and method == "POST":
                rec["folder"] = norm_folder(self.read_json().get("folder", ""))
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
body{font-family:system-ui,sans-serif;margin:0;background:#f6f7f9;color:#222}
header{display:flex;gap:8px;align-items:center;padding:12px 16px;background:#fff;border-bottom:1px solid #e3e5e8;flex-wrap:wrap}
h1{font-size:18px;margin:0 12px 0 0}
button{border:1px solid #ccd;border-radius:8px;background:#fff;padding:6px 12px;cursor:pointer}
button.primary{background:#2563eb;color:#fff;border-color:#2563eb}
main{max-width:960px;margin:0 auto;padding:16px}
#drop{border:2px dashed #b9c2cc;border-radius:12px;padding:28px;text-align:center;background:#fff;color:#555}
#drop.over{border-color:#2563eb;background:#eff4ff}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden}
td,th{padding:10px 12px;border-bottom:1px solid #eef0f2;text-align:left;font-size:14px}
.name{word-break:break-all}
.mut{color:#888;font-size:12px}
#queue{margin:12px 0;font-size:13px}
#queue div{background:#fff;border:1px solid #e3e5e8;border-radius:8px;padding:8px 12px;margin:6px 0}
progress{width:160px;vertical-align:middle}
a{color:#2563eb;text-decoration:none;cursor:pointer}
</style></head><body>
<header>
<h1>文件系统</h1>
<span id="crumbs"></span>
<span style="flex:1"></span>
<input id="q" placeholder="搜索文件名" size="16">
<button onclick="search()">搜索</button>
<button onclick="newFolder()">新建文件夹</button>
<button onclick="showTrash()">回收站</button>
<button onclick="zipSelected()">打包下载</button>
<span class="mut" id="cap"></span>
<span class="mut" id="collab"></span>
</header>
<main>
<div id="drop">
  <label style="cursor:pointer;display:block">
    把文件拖到这里，或点这里选择（可多选）；也可以直接粘贴
    <input id="picker" type="file" multiple style="display:block;margin:12px auto 0">
  </label>
  <div class="mut">同名+同扩展名+同大小的重复文件会自动跳过</div>
</div>
<div id="queue"></div>
<table><thead><tr><th></th><th>名称</th><th>大小</th><th>操作</th></tr></thead>
<tbody id="rows"></tbody></table>
</main>
<script>
let token = localStorage.getItem('fs_token') || '';
if (!token) { token = prompt('输入访问口令') || ''; localStorage.setItem('fs_token', token); }
let folder = '', mode = 'list';
const H = () => ({'Authorization': 'Bearer ' + token});
async function api(path, opts = {}) {
  opts.headers = Object.assign({}, H(), opts.headers || {});
  const r = await fetch(path, opts);
  if (r.status === 401) { localStorage.removeItem('fs_token'); alert('口令不对，刷新重输'); throw new Error('401'); }
  if (r.status === 403) { const d = await r.clone().json().catch(() => ({})); alert(d.error || '无权限'); }
  return r;
}
const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n/1024).toFixed(1) + ' KB'
  : n < 1073741824 ? (n/1048576).toFixed(1) + ' MB' : (n/1073741824).toFixed(2) + ' GB';
const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function refresh() {
  mode = 'list';
  const d = await (await api('/api/list?folder=' + encodeURIComponent(folder))).json();
  crumbs();
  let html = '';
  for (const f of d.folders)
    html += `<tr><td></td><td class="name">📁 <a onclick="go('${esc(f)}')">${esc(f.split('/').pop())}</a></td><td></td><td></td></tr>`;
  for (const f of d.files) html += row(f, false);
  document.getElementById('rows').innerHTML = html || '<tr><td colspan="4" class="mut">空</td></tr>';
  const c = await (await api('/api/capacity')).json();
  document.getElementById('cap').textContent = `已用 ${fmt(c.used_bytes)} · ${c.file_count} 个文件`;
}
function row(f, inTrash) {
  const ops = inTrash
    ? `<a onclick="act('${f.id}','restore')">恢复</a> <a onclick="purge('${f.id}')">彻底删除</a>`
    : `<a onclick="preview('${f.id}')">预览</a> <a onclick="download('${f.id}')">下载</a>
       <a onclick="copyF('${f.id}')">复制</a> <a onclick="act('${f.id}','trash')">删除</a>`;
  return `<tr><td><input type="checkbox" class="sel" value="${f.id}"></td>
    <td class="name">${esc(f.name)}<div class="mut">${esc(f.folder || '/')}</div></td>
    <td>${fmt(f.size)}</td><td>${ops}</td></tr>`;
}
function crumbs() {
  const parts = folder ? folder.split('/') : [];
  let html = `<a onclick="go('')">根目录</a>`, acc = '';
  for (const p of parts) { acc = acc ? acc + '/' + p : p; html += ` / <a onclick="go('${esc(acc)}')">${esc(p)}</a>`; }
  document.getElementById('crumbs').innerHTML = html;
}
function go(f) { folder = f; refresh(); }
async function search() {
  mode = 'search';
  const d = await (await api('/api/search?q=' + encodeURIComponent(document.getElementById('q').value))).json();
  document.getElementById('rows').innerHTML = d.files.map(f => row(f, false)).join('') || '<tr><td colspan="4" class="mut">没找到</td></tr>';
}
async function showTrash() {
  mode = 'trash';
  const d = await (await api('/api/trash')).json();
  document.getElementById('rows').innerHTML = d.files.map(f => row(f, true)).join('') || '<tr><td colspan="4" class="mut">回收站空</td></tr>';
}
async function newFolder() {
  const name = prompt('文件夹名'); if (!name) return;
  await api('/api/folders', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({path: folder ? folder + '/' + name : name})});
  refresh();
}
async function act(id, what) { await api(`/api/files/${id}/${what}`, {method: 'POST'}); mode === 'trash' ? showTrash() : refresh(); }
async function purge(id) { if (confirm('彻底删除？不可恢复')) { await api(`/api/files/${id}`, {method: 'DELETE'}); showTrash(); } }
async function copyF(id) {
  const dest = prompt('复制到文件夹（空=根目录）', folder); if (dest === null) return;
  const d = await (await api(`/api/files/${id}/copy`, {method: 'POST',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({folder: dest})})).json();
  if (d.status === 'skipped') alert('目标已有重复文件，已跳过');
  refresh();
}
async function download(id) {
  const r = await api(`/api/files/${id}/download`);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = decodeURIComponent((r.headers.get('Content-Disposition') || '').split("''")[1] || 'file');
  a.click();
}
async function preview(id) {
  const r = await api(`/api/files/${id}/preview`);
  window.open(URL.createObjectURL(await r.blob()), '_blank');
}
async function zipSelected() {
  const ids = [...document.querySelectorAll('.sel:checked')].map(x => x.value);
  if (!ids.length) return alert('先勾选文件');
  const r = await api('/api/zip', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ids})});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob()); a.download = 'files.zip'; a.click();
}

// 上传队列：逐个传，8 MiB 分片，失败退避重试，重复自动跳过
const queueEl = document.getElementById('queue');
let uploading = false; const pending = [];
function enqueue(files) { for (const f of files) pending.push(f); pump(); }
async function pump() {
  if (uploading) return; uploading = true;
  while (pending.length) await uploadOne(pending.shift());
  uploading = false; refresh();
}
async function uploadOne(file) {
  const line = document.createElement('div');
  line.innerHTML = `${esc(file.name)} <progress max="100" value="0"></progress> <span>准备…</span>`;
  queueEl.prepend(line);
  const bar = line.querySelector('progress'), note = line.querySelector('span');
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const init = await (await api('/api/upload/init', {method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: file.name, folder, size: file.size})})).json();
      if (init.status === 'skipped') { note.textContent = '重复，已跳过'; bar.value = 100; return; }
      let offset = init.offset; const CH = 8 * 1024 * 1024;
      while (offset < file.size) {
        const chunk = file.slice(offset, offset + CH);
        const r = await api(`/api/upload/${init.upload_id}?offset=${offset}`,
          {method: 'PUT', body: chunk});
        const d = await r.json();
        if (!r.ok) { offset = d.offset ?? offset; continue; }
        offset = d.offset;
        bar.value = file.size ? offset * 100 / file.size : 100;
        note.textContent = fmt(offset) + ' / ' + fmt(file.size);
      }
      const done = await (await api(`/api/upload/${init.upload_id}/complete`, {method: 'POST'})).json();
      note.textContent = done.status === 'skipped' ? '重复，已跳过' : '完成';
      bar.value = 100; return;
    } catch (e) {
      note.textContent = '失败，重试中…';
      await new Promise(r => setTimeout(r, [2000, 5000, 10000][attempt]));
    }
  }
  note.textContent = '失败，已放弃（可重新拖入续传）';
}
const drop = document.getElementById('drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); enqueue(e.dataTransfer.files); });
document.getElementById('picker').addEventListener('change', e => enqueue(e.target.files));
document.addEventListener('paste', e => { if (e.clipboardData.files.length) enqueue(e.clipboardData.files); });
async function collabUI() {
  const d = await (await api('/api/collab-permission')).json().catch(() => null);
  const el = document.getElementById('collab'); if (!d || !el) return;
  const label = {full: '协作者全读写', readonly: '协作者只读', off: '协作者关闭'}[d.mode] || d.mode;
  if (d.canManage) {
    el.innerHTML = '协作者权限 <select id="collabMode">' +
      ['full','readonly','off'].map(m => `<option value="${m}"${m===d.mode?' selected':''}>${{full:'全读写',readonly:'只读',off:'关闭'}[m]}</option>`).join('') + '</select>';
    document.getElementById('collabMode').onchange = async e => {
      await api('/api/collab-permission', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mode: e.target.value})});
    };
  } else el.textContent = label;
}
collabUI();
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
