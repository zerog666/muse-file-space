# Muse 文件系统

一套给 Muse 用的私人文件系统：主人把文件传进来，Muse 能列、读、下载。
拖拽/点击/粘贴上传，文件夹、搜索、预览、回收站、去重、断点续传队列都有。

这套东西最初在一位用户的 Muse 上以 Space 形式建成并实测
（单文件界面上限 2 GB，200 MB 上传下载完整性实测通过；
188 个文件约 83 MB 批量上传实测通过）。
Space 源码无法从平台导出，所以这个仓库提供两条等价的部署路线：

## 路线一：给你的 Muse 一个链接（推荐）

把这个仓库链接发给你的 Muse，说一句：

> 照仓库里的 INSTALL.md 部署一套文件系统。

它会自己拉仓库、装配套技能、问你两个问题（最大单文件、访问模型），
然后用自己的 artifact 工具在它的电脑上建一套原生 Space，
跑完验证清单把空间交给你。以后你传文件，它直接能读。

## 路线二：独立自托管（任何机器）

仓库带一份零依赖参考实现，Python 3 标准库单文件，任何机器都能跑：

```bash
cd server
FILE_SPACE_TOKEN=换成你的口令 python3 server.py --port 8765 --data ./data
# 打开 http://127.0.0.1:8765 ，输入口令即可
```

功能与 Space 版对齐：文件夹、8 MiB 分片断点续传、去重自动跳过
（同名+同扩展名+同大小）、搜索、文本/图片预览、单文件与多文件 ZIP 下载、
回收站恢复/彻底删除、复制、SHA-256 完整性检查、容量显示，
以及给助手分页读文本的接口（见下）。

安全口径：默认只绑 `127.0.0.1`；口令只从环境变量读、不落盘。
要对外提供服务，请放在带 HTTPS 的反向代理后面，不要把明文 HTTP
直接暴露到公网。这不是端到端加密保险箱，密码、密钥、证件不要往里放。

## 给助手用的接口（路线二）

所有接口都要 `Authorization: Bearer <口令>`：

| 接口 | 说明 |
|---|---|
| `GET /api/list?folder=` | 列文件夹与文件 |
| `GET /api/search?q=` | 按文件名搜索 |
| `POST /api/upload/init` → `PUT /api/upload/<id>?offset=` → `POST /api/upload/<id>/complete` | 分片断点续传；重复文件 init 直接返回 `skipped` |
| `POST /api/files?name=&folder=` | 小文件直传（raw body） |
| `GET /api/files/<id>/download` / `preview` | 下载 / 内嵌预览 |
| `GET /api/files/<id>/text?offset=&limit=` | 分页读文本，单次 ≤20000 字符，UTF-8/GB18030 自动识别 |
| `POST /api/files/<id>/trash` `restore` `copy` `move`，`DELETE /api/files/<id>` | 回收站、复制、移动、彻底删除 |
| `POST /api/zip` `{ids:[...]}` | 多文件打包下载 |
| `GET /api/integrity` / `GET /api/capacity` | 完整性检查 / 容量 |

## 仓库结构

- `INSTALL.md` —— 给接收方 Muse 的部署步骤
- `SPEC.md` —— 完整功能规格：界面、上传、队列、去重、回收站、访问模型、已知坑
- `skills/private_file_space/SKILL.md` —— 配套技能，放进 `~/workspace/custom-skills/`
- `server/server.py` —— 独立参考实现（单文件，零依赖）

## 许可证

MIT，见 `LICENSE`。
