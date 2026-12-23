# Muse 文件系统

一套给 Muse 用的私人文件系统，参考 Google Drive 的完整网盘体验：
主人把文件传进来，Muse 能列、读、下载；协作者经主人放行也能全读写。

![文件系统界面](docs/screenshots/home.jpg)

> 截图为 Space 版实际界面（搜索、我的文件/回收站/存储空间、排序、
> 列表/网格切换、文件夹文件数、悬浮「+ 新建」）。
> 回收站、存储空间、最近使用、已加星标等其余页面的截图暂缺，
> 欢迎补图；功能说明以 SPEC.md 为准，不靠截图证明。

## 功能一览

- **导航**：我的文件 / 最近使用 / 已加星标 / 回收站 / 存储空间
- **搜索**：顶部「在云盘中搜索」，只按文件名搜，不搜全文
- **排序**：名称（默认，文件夹在前）/ 最新在前 / 最早在前 / 大小，状态记住
- **视图**：列表/网格切换，状态记住；完整文件名不截断
- **文件夹**：新建、进入、面包屑、移动（环路检查）、递归文件数与大小
- **悬浮「+ 新建」**：上传文件、上传整个文件夹、新建文件夹、新建文本文件
- **上传**：拖拽/点击/粘贴，8 MiB 分片断点续传，2 路并发队列逐个显示状态，
  失败退避重试（2/5/10 秒、最多 3 次），可手动丢弃；
  同名+同扩展名+同大小重复自动跳过不弹窗，队列注明、批量汇总
- **文件操作**：预览（文本自动识别 UTF-8/GB18030、图片、PDF）、下载、
  多文件 ZIP、重命名（同名冲突明说不覆盖、改扩展名提醒）、移动、复制、
  星标、文件详情（大小/时间/类型）
- **批量**：全选 + 底部操作栏（打包下载/加星标/删除），逐个报告成功失败
- **回收站**：恢复（同名自动改名「(已恢复)」并报告）、彻底删除、
  超过 30 天一键清理（不自动删）
- **存储空间**：实测已用、按类型占用、最大的文件、
  重复清理删旧/删新（经回收站）
- **完整性**：逐个 SHA-256 校验并报告完好数
- **协作者权限开关**：全读写 / 只读 / 关闭，默认全读写，持久保存
- **助手读取**：`getFileText` 分页读文本（单次 ≤20000 字符，UTF-8/GB18030）
- 分类标签**不做**（与文件夹是两套组织逻辑，见 SPEC）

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

功能与 Space 版对齐（见上「功能一览」）：自托管版同样有排序、星标、
最近使用、存储统计、协作者权限开关等。差异明说：自托管版没有
Space 平台的协作者身份体系，协作者用单独口令
`FILE_SPACE_COLLAB_TOKEN` 登录，权限由开关控制；2 GB 是 Space 版
界面上限，自托管版上限取决于磁盘。

```bash
FILE_SPACE_TOKEN=主人口令 FILE_SPACE_COLLAB_TOKEN=协作者口令 \
  python3 server.py --port 8765 --data ./data
```

安全口径：默认只绑 `127.0.0.1`；口令只从环境变量读、不落盘。
要对外提供服务，请放在带 HTTPS 的反向代理后面，不要把明文 HTTP
直接暴露到公网。这不是端到端加密保险箱，密码、密钥、证件不要往里放。

## 给助手用的接口（路线二）

所有接口都要 `Authorization: Bearer <口令>`：

| 接口 | 说明 |
|---|---|
| `GET /api/list?folder=&sort=name\|time\|time_asc\|size` | 列文件夹（含递归文件数）与文件 |
| `GET /api/search?q=&sort=` | 按文件名搜索 |
| `GET /api/recent` / `GET /api/starred` | 最近使用 / 已加星标 |
| `GET /api/trash`，`POST /api/trash/purge-old` | 回收站 / 清理超过 30 天 |
| `GET /api/settings`，`POST /api/settings` | 协作者权限开关（仅主人可改） |
| `POST /api/text-files` | 新建文本文件 |
| `POST /api/folders`，`POST /api/folders/move` | 新建 / 移动文件夹（环路检查） |
| `POST /api/duplicates/cleanup` `{keep:newest\|oldest}` | 重复清理（经回收站） |
| `POST /api/upload/init` → `PUT /api/upload/<id>?offset=` → `POST /api/upload/<id>/complete` | 分片断点续传；重复文件 init 直接返回 `skipped` |
| `POST /api/files?name=&folder=` | 小文件直传（raw body） |
| `GET /api/files/<id>/download` / `preview` | 下载 / 内嵌预览 |
| `GET /api/files/<id>/text?offset=&limit=` | 分页读文本，单次 ≤20000 字符，UTF-8/GB18030 自动识别 |
| `POST /api/files/<id>/trash` `restore` `copy` `move` `rename` `star` `touch`，`GET /api/files/<id>/detail`，`DELETE /api/files/<id>` | 回收站（恢复同名自动改名）、复制、移动、重命名（冲突 409）、星标、详情、彻底删除 |
| `POST /api/zip` `{ids:[...]}` | 多文件打包下载 |
| `GET /api/integrity` / `GET /api/capacity` | 完整性检查 / 容量 |

## 仓库结构

- `INSTALL.md` —— 给接收方 Muse 的部署步骤
- `SPEC.md` —— 完整功能规格：界面、上传、队列、去重、回收站、访问模型、已知坑
- `skills/private_file_space/SKILL.md` —— 配套技能，放进 `~/workspace/custom-skills/`
- `server/server.py` —— 独立参考实现（单文件，零依赖）
- `docs/screenshots/` —— 界面截图

## 许可证

MIT，见 `LICENSE`。
