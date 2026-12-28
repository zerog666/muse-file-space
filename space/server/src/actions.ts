// 文件系统空间 actions。
//
// 访问模型（主人 2026-12-24 拍板「放行 sisi 全读写」+「修掉无身份全读写，
// 助手通道改走主人身份验证」+ 全局/文件夹/文件三级协作者权限）：
// - 只有平台已验证的主人身份（viewer.isOwner）可全读写，不受任何权限设置影响；
//   按 SDK 契约，主人的 Muse 从与主人的对话调用时 isOwner 为真、走同一条；
//   无 viewer 的调用（沙箱/公开链接访客/助手代办任务）一律拒绝，见下。
// - 无 viewer 身份的调用者一律拒绝，绝不把无身份当作主人或其助手。
// - 已验证的分享协作者（peer 本人/其助手、主人助手代操作 local+onBehalfOf）
//   按生效权限放行：full=按平台角色（use/edit 全读写、view 只读），
//   readonly=只能看和下载，off=看不到也打不开（列表/搜索/最近/星标/回收站
//   全部过滤，路径里被关闭的祖先文件夹名也打码）。
// - 生效权限优先级：文件单独设置 > 最近的父文件夹单独设置 > 全局开关。
//   文件夹/文件未单独设置（collaborator_access 为 null）即跟随上级：
//   子文件夹跟随父文件夹、顶层文件夹与根目录文件跟随全局开关（无设置时
//   默认 readonly 只读；主人已保存的设置原样保留）。单独设置优先于全局：
//   全局关闭时单独开放的文件夹/文件
//   协作者仍可访问；全局全读写时单独设为只读/关闭的项按单独设置收紧。
// - 无关人员仍拦截：公开分享链接访客（cloudflare 且非主人）、
//   无协作者身份的非主人 local 调用一律拒绝。
// - 只有已验证主人能改全局开关与每个文件夹/文件的单独设置，协作者改不了。
// 这不是端到端加密保险箱，平台层可见；密码、密钥、证件不要放。
//
// 存储：文件按 8 MiB 分片存 DB 的 blob_store（平台 ctx.blobs 无服务端读接口，
// 助手读文本/完整性校验要在服务端读回字节）；每片记 SHA-256，复制共享分片行。
// 界面单文件上限 2 GB（配置上限，非已证实的平台上限）。
//
// 代码笔记（第二批优化，2026-12-24）：
// - 备注：files.note（≤500 字，空=无备注）；详情可编辑（需写权限），列表/网格
//   显示，searchFiles 同时匹配文件名与备注。搜索先按关键词粗筛、再用
//   levelVisible 过滤，关闭（off）项的备注同样不泄露、不靠命中与否探存在。
// - 在线编辑文本：saveTextFile 整文件替换分片（上限 2 MiB/100 万字符）；
//   冲突靠 baseUpdatedAt 与当前 updatedAt 比对，不一致拒绝覆盖并明示原因；
//   编码识别沿用 decodeText（UTF-8/BOM/UTF-16/GB18030），保存统一写 UTF-8
//   （原为 UTF-8 BOM 时保留 BOM，其余编码保存后转 UTF-8，界面提前提示）。
// - 预览：文本走 getFileText 分页（单次 ≤20000 字符，大文件逐页加载不卡死），
//   图片/PDF 走 downloadChunk 逐片拼回；客户端显示进度、取消在分片/分页之间
//   生效（已发出的单片请求无法中途撤回，结果按令牌丢弃），失败可重试。
//
// 代码笔记（复制选目标/错误码/手机底部栏，2026-12-24）：
// - 复制与移动一致先选目标：copyItems 接收 fileIds/folderIds/targetFolderId，
//   界面先弹树形文件夹选择器（含根目录），确认后才复制，取消不复制；
//   单文件、批量、文件夹复制都走这一条。复制回原位置自动加「副本」后缀，
//   目标已有同名则逐项 skipped 报告、不覆盖；只读/关闭、回收站、未传完、
//   复制进自身或子文件夹同样逐项报告。文件夹整棵复制（共享分片），
//   后代的单独协作者设置与文件备注保留，副本根项跟随目标位置。
// - 错误状态码：在线编辑版本冲突抛 409，只读/无权限抛 403（HttpActionError
//   带 status/statusCode/code，文案保持可读），不再一律包成 500。
// - 手机底部栏：批量操作栏与上传队列面板在窄屏底边抬到离视口底 88px，
//   预留应用底部导航高度，整栏可见可点；桌面（sm 及以上）保持原偏移。
//   多选栏为底部两行圆角大胶囊（约 94% 屏宽、暖米灰大圆角、无分隔线：
//   关闭/已选/总大小/取消全选蓝色链接/打包与下载并列，多选或含文件夹时
//   两者并列、单文件只显示下载；复制/移动/星标/完整性/删除，删除克制
//   砖红在最右），非模态可继续勾选，混选只读禁用加原因。

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, inArray, isNull, like, or } from "drizzle-orm";
import * as schema from "./schema";

const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MiB（存储分片大小，不改）
const DOWNLOAD_RANGE_MAX = 4 * 1024 * 1024; // downloadChunk 单次返回上限 4 MiB：协作者 peer 通道单次响应上限 8388608 字节，8 MiB 分片整片 base64 约 11.2 MB 会超限，子范围取片 base64 约 5.6 MB 留足余量
const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024; // 界面单文件上限 2 GB
const MAX_TEXT_BYTES = 128 * 1024 * 1024; // getFileText 整文件解码上限
const MAX_NOTE_CHARS = 500; // 文件备注上限（字）
const MAX_EDIT_BYTES = 2 * 1024 * 1024; // 在线编辑文本上限 2 MiB，超了下载改完再传
const MAX_EDIT_CHARS = 1_000_000; // 在线编辑字符上限（与界面提示一致）
// 可在线编辑的文本扩展名（与客户端 previewKind 的 TEXT_EXTS 保持一致）
const EDITABLE_TEXT_EXTS = new Set([
  "txt", "md", "markdown", "log", "json", "csv", "tsv", "xml", "html", "htm",
  "css", "js", "ts", "tsx", "jsx", "py", "java", "c", "h", "cpp", "go", "rs",
  "sh", "yml", "yaml", "toml", "ini", "conf", "srt", "ass", "lrc",
]);
const MAX_B64 = 12_000_000; // 8 MiB 分片 base64 约 11.2 MB

type Db = ReturnType<Ctx["db"]>;
type FileRow = typeof schema.files.$inferSelect;
type FolderRow = typeof schema.folders.$inferSelect;
type ChunkRow = typeof schema.chunks.$inferSelect;

// 带 HTTP 状态码的动作错误：冲突 409、只读/无权限 403，干净返回不包 500。
// status/statusCode/code 三个字段都带上，运行时按任一约定都能读到状态码；
// name 保持 "Error"，客户端仍按动作自身文案原样显示。
class HttpActionError extends Error {
  readonly status: number;
  readonly statusCode: number;
  readonly httpStatus: number;
  readonly status_code: number;
  readonly code: string;
  readonly error_code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "Error";
    this.status = status;
    this.statusCode = status;
    this.httpStatus = status;
    this.status_code = status;
    this.code = code;
    this.error_code = code;
  }
}
const forbiddenError = (message: string) => new HttpActionError(403, "forbidden", message);
const conflictError = (message: string) => new HttpActionError(409, "version_conflict", message);

// 平台已验证的协作者角色；不是协作者时返回 null。
// peer = 协作者本人或其助手直接调用；local + onBehalfOf = 主人的助手代协作者操作。
function collaboratorRole(ctx: Ctx): "view" | "use" | "edit" | null {
  const viewer = ctx.viewer;
  if (!viewer) return null;
  if (viewer.source === "peer") return viewer.role;
  if (viewer.source === "local" && viewer.onBehalfOf) return viewer.onBehalfOf.role;
  return null;
}

type CollaboratorAccess = "full" | "readonly" | "off";
// 单独设置：inherit=跟随上级（子文件夹跟随父文件夹、文件跟随所在文件夹、
// 顶层跟随全局开关）；其余为单独设置，优先于上级与全局。
type AccessSetting = "inherit" | CollaboratorAccess;
// 生效权限来自哪一级：self=本项单独设置，folder=父文件夹链，global=全局开关。
type AccessSource = "self" | "folder" | "global";

// 主人保存的全局协作者开关；没存过按默认 readonly（只读）处理，
// 主人已保存的设置原样保留、不被默认覆盖。
async function globalCollaboratorAccess(ctx: Ctx): Promise<CollaboratorAccess> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select({ value: schema.settings.collaboratorAccess })
    .from(schema.settings)
    .where(eq(schema.settings.id, 1))
    .limit(1);
  return row?.value ?? "readonly";
}

// 一次调用的权限上下文：身份（主人/协作者角色）+ 全局开关 + 全部文件夹
// （算生效权限要沿父链上溯）。无身份/无关人员在这里就拦截。
interface AccessCtx {
  isOwner: boolean;
  role: "view" | "use" | "edit" | null;
  global: CollaboratorAccess;
  folders: FolderRow[];
  byId: Map<number, FolderRow>;
}

async function accessContext(ctx: Ctx): Promise<AccessCtx> {
  const viewer = ctx.viewer;
  // 只有平台已验证的主人身份全读写（主人 Muse 从主人对话调用时 isOwner 为真），
  // 不受任何权限设置影响。无 viewer 身份一律拒绝，不当作主人或助手。
  if (!viewer?.isOwner) {
    if (!viewer) {
      throw forbiddenError("无权访问：未验证身份的调用者不能访问这个文件空间。");
    }
    if (collaboratorRole(ctx) === null) {
      // 公开链接访客、无协作者身份者：拦截。
      throw forbiddenError("无权访问：这个文件空间只对主人和已分享的协作者开放。");
    }
  }
  const db = ctx.db<typeof schema>();
  const [global, folders] = await Promise.all([
    globalCollaboratorAccess(ctx),
    allFolders(db),
  ]);
  return {
    isOwner: viewer?.isOwner === true,
    role: collaboratorRole(ctx),
    global,
    folders,
    byId: new Map(folders.map((f) => [f.id, f])),
  };
}

// 文件夹的生效权限：本文件夹单独设置 > 最近的祖先单独设置 > 全局开关。
// folderId 为 null 是根目录，直接跟随全局。
function folderAccess(
  actx: AccessCtx,
  folderId: number | null,
): { level: CollaboratorAccess; source: AccessSource } {
  let cur = folderId !== null ? actx.byId.get(folderId) : undefined;
  let isSelf = true;
  const guard = new Set<number>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    if (cur.collaboratorAccess !== null) {
      return { level: cur.collaboratorAccess, source: isSelf ? "self" : "folder" };
    }
    isSelf = false;
    cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
  }
  return { level: actx.global, source: "global" };
}

// 文件的生效权限：文件单独设置 > 所在文件夹链 > 全局开关。
function fileAccess(
  actx: AccessCtx,
  file: Pick<FileRow, "folderId" | "collaboratorAccess">,
): { level: CollaboratorAccess; source: AccessSource } {
  if (file.collaboratorAccess !== null) {
    return { level: file.collaboratorAccess, source: "self" };
  }
  const fromFolder = folderAccess(actx, file.folderId);
  // 文件视角下，来自文件夹链的都算 folder（根目录文件则直接是 global）。
  return {
    level: fromFolder.level,
    source: fromFolder.source === "global" ? "global" : "folder",
  };
}

// 当前调用者对某个生效权限实际能否写：主人恒可写；协作者要 full 且角色 use/edit。
function canWriteLevel(actx: AccessCtx, level: CollaboratorAccess): boolean {
  if (actx.isOwner) return true;
  return level === "full" && (actx.role === "use" || actx.role === "edit");
}

// 协作者是否看得见这一项（主人恒可见；off 对协作者完全隐藏）。
function levelVisible(actx: AccessCtx, level: CollaboratorAccess): boolean {
  return actx.isOwner || level !== "off";
}

// mode=read：列目录/预览/下载；mode=write：改动。what 是给人看的项名。
// 返回当前调用者实际能否写（touchFile 这类「读时顺手记一笔」用）。
function assertLevel(
  actx: AccessCtx,
  level: CollaboratorAccess,
  mode: "read" | "write",
  what: string,
): { canWrite: boolean } {
  if (actx.isOwner) return { canWrite: true };
  if (level === "off") {
    // 关闭的项对协作者完全隐藏，报错也不带名字，免得靠猜 id 探出文件名。
    throw forbiddenError("无权访问：主人已关闭协作者对这一项的访问。");
  }
  const canWrite = canWriteLevel(actx, level);
  if (mode === "write" && !canWrite) {
    throw forbiddenError(
      level === "readonly"
        ? `无权修改：主人已把${what}的协作者权限设为只读，只能查看和下载。`
        : "无权修改：你在这个文件空间是只读协作者，只能查看和下载。",
    );
  }
  return { canWrite };
}

function assertFolderAccess(
  actx: AccessCtx,
  folderId: number | null,
  mode: "read" | "write",
  what = "这个文件夹",
): { canWrite: boolean } {
  return assertLevel(actx, folderAccess(actx, folderId).level, mode, what);
}

function assertFileAccess(
  actx: AccessCtx,
  file: FileRow,
  mode: "read" | "write",
): { canWrite: boolean } {
  return assertLevel(actx, fileAccess(actx, file).level, mode, `文件「${file.name}」`);
}

// 整棵文件夹树（含后代文件夹与其中文件）协作者是否都有写权限。
// 移动/重命名/删/恢复/彻底删除文件夹会连带影响里面单独设为只读/关闭的项，
// 协作者必须对每一项都有写权限才放行，避免绕过单文件/子文件夹设置。
async function assertFolderTreeWrite(
  ctx: Ctx,
  actx: AccessCtx,
  folderId: number,
): Promise<void> {
  if (actx.isOwner) return;
  const scope = descendantIds(actx.folders, [folderId]);
  for (const id of scope) {
    const folder = actx.byId.get(id);
    if (folder) assertFolderAccess(actx, id, "write", `文件夹「${folder.name}」`);
  }
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({
      name: schema.files.name,
      folderId: schema.files.folderId,
      collaboratorAccess: schema.files.collaboratorAccess,
    })
    .from(schema.files);
  for (const f of rows) {
    if (f.folderId === null || !scope.has(f.folderId)) continue;
    assertLevel(actx, fileAccess(actx, f).level, "write", `文件「${f.name}」`);
  }
}

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : "";
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer as ArrayBuffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function expectedChunkSize(file: FileRow, idx: number): number {
  if (file.size === 0) return 0;
  const start = idx * CHUNK_SIZE;
  return Math.min(CHUNK_SIZE, file.size - start);
}

function chunkCountFor(size: number): number {
  return size === 0 ? 1 : Math.ceil(size / CHUNK_SIZE);
}

async function fetchChunkBytes(ctx: Ctx, chunk: ChunkRow): Promise<Uint8Array> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select({ data: schema.blobStore.data })
    .from(schema.blobStore)
    .where(eq(schema.blobStore.id, chunk.blobId))
    .limit(1);
  if (!row) throw new Error(`分片 ${chunk.idx + 1} 的存储内容缺失`);
  const bytes = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
  if (bytes.length !== chunk.size) {
    throw new Error(`分片 ${chunk.idx + 1} 大小不符：期望 ${chunk.size}，实际 ${bytes.length}`);
  }
  return bytes;
}

// 存一片字节；同 SHA-256+大小已有则共享同一行（复制/相同分片不占双份）
async function storeChunkBytes(db: Db, bytes: Uint8Array, hash: string): Promise<number> {
  const [existing] = await db
    .select({ id: schema.blobStore.id })
    .from(schema.blobStore)
    .where(and(eq(schema.blobStore.sha256, hash), eq(schema.blobStore.size, bytes.length)))
    .limit(1);
  if (existing) return existing.id;
  const [row] = await db
    .insert(schema.blobStore)
    .values({ data: bytes, size: bytes.length, sha256: hash })
    .returning({ id: schema.blobStore.id });
  if (!row) throw new Error("分片落盘失败。");
  return row.id;
}

// 文本编码自动识别：先严格 UTF-8（含 BOM），失败回退 GB18030（兼容 GBK/GB2312）。
// 预览与 getFileText 共用这一套逻辑，GBK txt 不会乱码。
function decodeText(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "UTF-8 (BOM)" };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "UTF-16LE" };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "UTF-16BE" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "UTF-8" };
  } catch {
    return { text: new TextDecoder("gb18030").decode(bytes), encoding: "GB18030" };
  }
}

const fileDto = z.object({
  id: z.number(),
  name: z.string(),
  folderId: z.number().nullable(),
  size: z.number(),
  mime: z.string(),
  ext: z.string(),
  chunkCount: z.number(),
  status: z.enum(["uploading", "ready"]),
  starred: z.boolean(),
  // 文件备注（空字符串=无备注），列表/网格显示、搜索可命中
  note: z.string(),
  // 单独设置（inherit=跟随所在文件夹/全局）、生效权限与来源、当前调用者能否写
  collaboratorAccess: z.enum(["inherit", "full", "readonly", "off"]),
  effectiveAccess: z.enum(["full", "readonly", "off"]),
  effectiveSource: z.enum(["self", "folder", "global"]),
  canWrite: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastOpenedAt: z.string().nullable(),
  trashedAt: z.string().nullable(),
  path: z.string().optional(),
});
const folderDto = z.object({
  id: z.number(),
  name: z.string(),
  parentId: z.number().nullable(),
  starred: z.boolean(),
  // 单独设置（inherit=跟随父文件夹/全局）、生效权限与来源、当前调用者能否写
  collaboratorAccess: z.enum(["inherit", "full", "readonly", "off"]),
  effectiveAccess: z.enum(["full", "readonly", "off"]),
  effectiveSource: z.enum(["self", "folder", "global"]),
  canWrite: z.boolean(),
  fileCount: z.number(),
  totalSize: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  trashedAt: z.string().nullable(),
  path: z.string().optional(),
});

// 存储「按类型占用」分类：与类型筛选同一套口径（图片/音乐/视频/文档/
// 压缩包/其他），另单列技能文件；判定顺序与客户端 typeFilterOf 一致，
// 音乐/视频不再落进「其他」。
export type FileCategory =
  | "image"
  | "audio"
  | "video"
  | "doc"
  | "archive"
  | "skill"
  | "other";
const DOC_EXTS = new Set([
  "txt", "md", "markdown", "log", "json", "csv", "tsv", "xml", "html", "htm",
  "css", "js", "ts", "tsx", "jsx", "py", "java", "c", "h", "cpp", "go", "rs",
  "sh", "yml", "yaml", "toml", "ini", "conf", "srt", "ass", "lrc",
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp",
  "rtf", "epub", "mobi",
]);
const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "avif", "heic", "tiff"]);
const AUDIO_EXTS = new Set([
  "mp3", "wav", "flac", "m4a", "aac", "ogg", "opus", "wma", "ape", "mid", "midi",
]);
const VIDEO_EXTS = new Set([
  "mp4", "mkv", "mov", "avi", "webm", "flv", "m4v", "wmv", "mpg", "mpeg", "3gp", "ts",
]);
const ARCHIVE_EXTS = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "zst"]);
export function categoryOf(name: string, mime: string): FileCategory {
  const ext = extOf(name);
  if (ext === "skill") return "skill";
  if (IMAGE_EXTS.has(ext) || mime.startsWith("image/")) return "image";
  if (AUDIO_EXTS.has(ext) || mime.startsWith("audio/")) return "audio";
  if (VIDEO_EXTS.has(ext) || mime.startsWith("video/")) return "video";
  if (ARCHIVE_EXTS.has(ext)) return "archive";
  if (DOC_EXTS.has(ext) || mime.startsWith("text/") || mime === "application/pdf") return "doc";
  return "other";
}

// 类型筛选（全局）分类：与客户端 typeFilterOf 同一套扩展名/判定顺序，
// 服务端按此列全云盘该类型并算各类型计数，两边口径一致。
// （图片集不含 heic/tiff，与客户端筛选一致；存储统计另算这两类为图片。）
export type FilterType = "image" | "audio" | "video" | "doc" | "archive" | "other";
const FILTER_IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "avif"]);
function filterTypeOf(name: string, mime: string): FilterType {
  const ext = extOf(name);
  if (FILTER_IMAGE_EXTS.has(ext) || mime.startsWith("image/")) return "image";
  if (AUDIO_EXTS.has(ext) || mime.startsWith("audio/")) return "audio";
  if (VIDEO_EXTS.has(ext) || mime.startsWith("video/")) return "video";
  if (ARCHIVE_EXTS.has(ext)) return "archive";
  if (DOC_EXTS.has(ext) || mime.startsWith("text/") || mime === "application/pdf")
    return "doc";
  return "other";
}

function toFileDto(actx: AccessCtx, row: FileRow, path?: string): z.infer<typeof fileDto> {
  const eff = fileAccess(actx, row);
  return {
    id: row.id,
    name: row.name,
    folderId: row.folderId,
    size: row.size,
    mime: row.mime,
    ext: extOf(row.name),
    chunkCount: row.chunkCount,
    status: row.status,
    starred: row.starred,
    note: row.note,
    collaboratorAccess: row.collaboratorAccess ?? "inherit",
    effectiveAccess: eff.level,
    effectiveSource: eff.source,
    canWrite: canWriteLevel(actx, eff.level),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lastOpenedAt: row.lastOpenedAt ? row.lastOpenedAt.toISOString() : null,
    trashedAt: row.trashedAt ? row.trashedAt.toISOString() : null,
    ...(path !== undefined ? { path } : {}),
  };
}

interface FolderStats {
  fileCount: number;
  totalSize: number;
}

function toFolderDto(
  actx: AccessCtx,
  row: FolderRow,
  path?: string,
  stats?: FolderStats,
): z.infer<typeof folderDto> {
  const eff = folderAccess(actx, row.id);
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    starred: row.starred,
    collaboratorAccess: row.collaboratorAccess ?? "inherit",
    effectiveAccess: eff.level,
    effectiveSource: eff.source,
    canWrite: canWriteLevel(actx, eff.level),
    fileCount: stats?.fileCount ?? 0,
    totalSize: stats?.totalSize ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: (row.updatedAt ?? row.createdAt).toISOString(),
    trashedAt: row.trashedAt ? row.trashedAt.toISOString() : null,
    ...(path !== undefined ? { path } : {}),
  };
}

// 每个文件夹（含全部后代）的文件数与总大小，供列表「N 个文件」与详情/排序用。
// 单独被删进回收站的文件不计；被删文件夹内部的文件随文件夹计；
// 对协作者关闭（off）的文件不计，主人看全部。
async function folderStatsMap(
  db: Db,
  actx: AccessCtx,
): Promise<Map<number, FolderStats>> {
  const folders = actx.folders;
  const rows = await db
    .select({
      folderId: schema.files.folderId,
      size: schema.files.size,
      status: schema.files.status,
      trashedAt: schema.files.trashedAt,
      collaboratorAccess: schema.files.collaboratorAccess,
    })
    .from(schema.files);
  const result = new Map<number, FolderStats>();
  for (const folder of folders) {
    const scope = descendantIds(folders, [folder.id]);
    let fileCount = 0;
    let totalSize = 0;
    for (const f of rows) {
      if (f.folderId === null || !scope.has(f.folderId)) continue;
      if (f.trashedAt !== null) continue;
      // 对协作者关闭的文件不计数，免得从文件数/总大小探出隐藏内容
      if (!levelVisible(actx, fileAccess(actx, f).level)) continue;
      fileCount += 1;
      if (f.status === "ready") totalSize += f.size;
    }
    result.set(folder.id, { fileCount, totalSize });
  }
  return result;
}

async function allFolders(db: Db): Promise<FolderRow[]> {
  return db.select().from(schema.folders).orderBy(asc(schema.folders.name));
}

// rootIds 及其全部后代文件夹 id
function descendantIds(folders: FolderRow[], rootIds: number[]): Set<number> {
  const result = new Set<number>(rootIds);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parentId !== null && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id);
        grew = true;
      }
    }
  }
  return result;
}

// 被回收站文件夹罩住的文件夹 id 集合（含被删文件夹本身）
function trashedFolderScope(folders: FolderRow[]): Set<number> {
  const roots = folders.filter((f) => f.trashedAt !== null).map((f) => f.id);
  return descendantIds(folders, roots);
}

// ZIP 条目相对路径净化：逐段去掉空段、. 与 ..，反斜杠按分隔符处理，
// 旧数据里若存了含穿越段的名字，打包时也不会写出解压目录之外。
function safeZipPath(path: string, fallback: string): string {
  const parts = path
    .split(/[\\/]+/)
    .map((part) => part.trim())
    .filter((part) => part !== "" && part !== "." && part !== "..");
  return parts.length > 0 ? parts.join("/") : fallback;
}

// 给当前调用者看的路径：对协作者关闭的祖先文件夹名打码为「…」，
// 单独开放的子项仍能显示位置，但不泄露被关闭文件夹的名字。主人看全路径。
function visibleFolderPath(actx: AccessCtx, folderId: number | null): string {
  if (folderId === null) return "";
  const parts: string[] = [];
  let cur: FolderRow | undefined = actx.byId.get(folderId);
  const guard = new Set<number>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    parts.unshift(
      levelVisible(actx, folderAccess(actx, cur.id).level) ? cur.name : "…",
    );
    cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
  }
  return parts.join("/");
}

async function getFile(db: Db, id: number): Promise<FileRow> {
  const [row] = await db.select().from(schema.files).where(eq(schema.files.id, id)).limit(1);
  if (!row) throw new Error("文件不存在，可能已被彻底删除。");
  return row;
}

async function getFolder(db: Db, id: number): Promise<FolderRow> {
  const [row] = await db.select().from(schema.folders).where(eq(schema.folders.id, id)).limit(1);
  if (!row) throw new Error("文件夹不存在，可能已被彻底删除。");
  return row;
}

async function assertFolderUsable(db: Db, folderId: number | null): Promise<void> {
  if (folderId === null) return;
  const folder = await getFolder(db, folderId);
  if (folder.trashedAt !== null) throw new Error("目标文件夹在回收站里，先恢复再操作。");
}

// 彻底删除文件行与分片行；blob_store 只删没有其他分片引用的（复制文件共享）
async function purgeFiles(ctx: Ctx, fileIds: number[]): Promise<void> {
  if (fileIds.length === 0) return;
  const db = ctx.db<typeof schema>();
  const chunkRows = await db
    .select()
    .from(schema.chunks)
    .where(inArray(schema.chunks.fileId, fileIds));
  const blobIds = [...new Set(chunkRows.map((c) => c.blobId))];
  await db.delete(schema.chunks).where(inArray(schema.chunks.fileId, fileIds));
  await db.delete(schema.files).where(inArray(schema.files.id, fileIds));
  for (const blobId of blobIds) {
    const [ref] = await db
      .select({ id: schema.chunks.id })
      .from(schema.chunks)
      .where(eq(schema.chunks.blobId, blobId))
      .limit(1);
    if (!ref) {
      await db.delete(schema.blobStore).where(eq(schema.blobStore.id, blobId));
    }
  }
}


// base64 编解码（不用 Buffer，本地与共享运行时都可用）
function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  const STEP = 0x8000;
  for (let i = 0; i < bytes.length; i += STEP) {
    bin += String.fromCharCode(...bytes.subarray(i, i + STEP));
  }
  return btoa(bin);
}

// 文件名/文件夹名拒绝路径分隔符与 . / .. 段，防上传名与 ZIP 条目路径穿越。
const safeName = (v: string) =>
  !v.includes("/") && !v.includes("\\") && v !== "." && v !== "..";
const nameField = z
  .string()
  .trim()
  .min(1, "名称不能为空")
  .max(512)
  .refine(safeName, "名称不能包含 / 或 \\，也不能是 . 或 ..");
const folderNameField = z
  .string()
  .trim()
  .min(1, "文件夹名不能为空")
  .max(255)
  .refine(safeName, "文件夹名不能包含 / 或 \\，也不能是 . 或 ..");

// 彻底删除指定文件与文件夹（含后代内容与分片）；purgeItems 与回收站过期清理共用
async function purgeItemsInternal(
  ctx: Ctx,
  fileIdsIn: number[],
  folderIdsIn: number[],
): Promise<{ purgedFiles: number; purgedFolders: number }> {
  const db = ctx.db<typeof schema>();
  const folders = await allFolders(db);
  const folderScope = descendantIds(folders, folderIdsIn);
  const allFiles = await db.select().from(schema.files);
  const fileIds = new Set<number>(fileIdsIn);
  for (const f of allFiles) {
    if (f.folderId !== null && folderScope.has(f.folderId)) fileIds.add(f.id);
  }
  await purgeFiles(ctx, [...fileIds]);
  let purgedFolders = 0;
  for (const id of folderScope) {
    await db.delete(schema.folders).where(eq(schema.folders.id, id));
    purgedFolders += 1;
  }
  return { purgedFiles: fileIds.size, purgedFolders };
}

// 同名冲突时生成不冲突的名字：「原名 (已恢复)」、「原名 (已恢复 2)」…
function uniqueName(name: string, taken: Set<string>, suffix: string): string {
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = `${base} (${suffix})${ext}`;
  for (let n = 2; taken.has(candidate); n += 1) {
    candidate = `${base} (${suffix} ${n})${ext}`;
  }
  return candidate;
}

// 某位置（parentId，null 为根）调用者看得见的文件+文件夹名集合（未删除）。
// 对协作者关闭（off）的同名项不算冲突：移动/恢复/复制照常进行、允许同名
// 并存，响应与「没有这个项」完全一致，不靠同名报错泄露关闭项的存在。
async function siblingNames(
  db: Db,
  actx: AccessCtx,
  parentId: number | null,
): Promise<Set<string>> {
  const fileRows = await db
    .select({
      name: schema.files.name,
      folderId: schema.files.folderId,
      collaboratorAccess: schema.files.collaboratorAccess,
    })
    .from(schema.files)
    .where(
      and(
        parentId === null ? isNull(schema.files.folderId) : eq(schema.files.folderId, parentId),
        isNull(schema.files.trashedAt),
      ),
    );
  const folderRows = actx.folders.filter(
    (f) => f.parentId === parentId && f.trashedAt === null,
  );
  return new Set([
    ...fileRows
      .filter((r) => levelVisible(actx, fileAccess(actx, r).level))
      .map((r) => r.name),
    ...folderRows
      .filter((f) => levelVisible(actx, folderAccess(actx, f.id).level))
      .map((f) => f.name),
  ]);
}


// 复制回原位置时的副本名：「原名 副本」「原名 副本 2」…（文件保留扩展名，
// 文件夹整名后加后缀）。目标是别的位置且已有同名时不走这里，直接跳过不覆盖。
function copyName(name: string, taken: Set<string>, isFolder: boolean): string {
  const dot = isFolder ? -1 : name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = `${base} 副本${ext}`;
  for (let n = 2; taken.has(candidate); n += 1) candidate = `${base} 副本 ${n}${ext}`;
  return candidate;
}

// 复制一个已传完文件到目标文件夹：共享分片行不占双份，备注随副本走，
// 星标不带。preserveAccess 时保留源文件的单独协作者设置（整棵文件夹复制用，
// 免得里面单独关闭/只读的项被复制到全读写位置后暴露）；顶层单文件复制
// 按原口径不带单独设置、跟随目标文件夹。
async function insertFileCopy(
  db: Db,
  src: FileRow,
  targetFolderId: number | null,
  name: string,
  preserveAccess: boolean,
): Promise<FileRow> {
  const [row] = await db
    .insert(schema.files)
    .values({
      name,
      folderId: targetFolderId,
      size: src.size,
      mime: src.mime,
      chunkCount: src.chunkCount,
      status: "ready",
      note: src.note,
      collaboratorAccess: preserveAccess ? src.collaboratorAccess : null,
    })
    .returning();
  if (!row) throw new Error("复制失败。");
  const srcChunks = await db
    .select()
    .from(schema.chunks)
    .where(eq(schema.chunks.fileId, src.id))
    .orderBy(asc(schema.chunks.idx));
  for (const c of srcChunks) {
    await db.insert(schema.chunks).values({
      fileId: row.id,
      idx: c.idx,
      blobId: c.blobId,
      size: c.size,
      sha256: c.sha256,
    });
  }
  return row;
}

// 源文件夹整棵树里未删除的后代文件夹 id（含自身）：回收站里的子文件夹
// 连同其内容不复制（不借复制把已删内容带回来）。
function liveDescendantIds(folders: FolderRow[], rootId: number): Set<number> {
  const result = new Set<number>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (
        f.parentId !== null &&
        result.has(f.parentId) &&
        !result.has(f.id) &&
        f.trashedAt === null
      ) {
        result.add(f.id);
        grew = true;
      }
    }
  }
  return result;
}

// 整棵复制文件夹到目标位置：副本根文件夹跟随目标位置的权限，后代文件夹与
// 文件保留各自的单独协作者设置和备注；回收站里的子项不带过来。
async function copyFolderTree(
  ctx: Ctx,
  actx: AccessCtx,
  src: FolderRow,
  targetParentId: number | null,
  name: string,
): Promise<FolderRow> {
  const db = ctx.db<typeof schema>();
  const [root] = await db
    .insert(schema.folders)
    .values({ name, parentId: targetParentId, updatedAt: new Date() })
    .returning();
  if (!root) throw new Error("复制失败。");
  const visited = new Set<number>([src.id]);
  const walk = async (srcFolder: FolderRow, dstFolderId: number): Promise<void> => {
    const fileRows = await db
      .select()
      .from(schema.files)
      .where(eq(schema.files.folderId, srcFolder.id))
      .orderBy(asc(schema.files.name));
    for (const f of fileRows) {
      if (f.trashedAt !== null || f.status !== "ready") continue;
      await insertFileCopy(db, f, dstFolderId, f.name, true);
    }
    const childFolders = actx.folders.filter(
      (f) => f.parentId === srcFolder.id && f.trashedAt === null && !visited.has(f.id),
    );
    for (const child of childFolders) {
      visited.add(child.id);
      const [dstChild] = await db
        .insert(schema.folders)
        .values({
          name: child.name,
          parentId: dstFolderId,
          collaboratorAccess: child.collaboratorAccess,
          updatedAt: new Date(),
        })
        .returning();
      if (!dstChild) throw new Error("复制失败。");
      await walk(child, dstChild.id);
    }
  };
  await walk(src, root.id);
  return root;
}

export const Actions = {
  listFolder: defineAction({
    description: "列出某个文件夹（folderId 为 null 是根目录）里的子文件夹与文件，含面包屑路径；对协作者关闭的项不出现，全局关闭时单独开放的项仍出现。",
    request: z.object({ folderId: z.number().int().positive().nullable() }),
    response: z.object({
      folder: folderDto.nullable(),
      breadcrumb: z.array(
        z.object({
          id: z.number().nullable(),
          name: z.string(),
          accessible: z.boolean(),
        }),
      ),
      folders: z.array(folderDto),
      files: z.array(fileDto),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      let folder: FolderRow | null = null;
      if (args.folderId !== null) {
        folder = await getFolder(db, args.folderId);
        if (scope.has(folder.id)) throw new Error("这个文件夹在回收站里。");
        // 单独开放的子文件夹在被关闭的父级下也能直接打开；本文件夹关闭则拦截。
        assertFolderAccess(actx, folder.id, "read");
      }
      const breadcrumb: { id: number | null; name: string; accessible: boolean }[] = [
        { id: null, name: "我的文件", accessible: true },
      ];
      if (folder) {
        const chain: FolderRow[] = [];
        let cur: FolderRow | undefined = folder;
        const guard = new Set<number>();
        while (cur && !guard.has(cur.id)) {
          guard.add(cur.id);
          chain.unshift(cur);
          cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
        }
        for (const f of chain) {
          const visible = levelVisible(actx, folderAccess(actx, f.id).level);
          breadcrumb.push({
            id: f.id,
            name: visible ? f.name : "…",
            accessible: visible,
          });
        }
      }
      const childFolders = folders.filter(
        (f) =>
          f.parentId === args.folderId &&
          f.trashedAt === null &&
          levelVisible(actx, folderAccess(actx, f.id).level),
      );
      const fileRows = await db
        .select()
        .from(schema.files)
        .where(
          and(
            args.folderId === null
              ? isNull(schema.files.folderId)
              : eq(schema.files.folderId, args.folderId),
            isNull(schema.files.trashedAt),
          ),
        )
        .orderBy(asc(schema.files.name));
      const stats = await folderStatsMap(db, actx);
      return {
        folder: folder ? toFolderDto(actx, folder, undefined, stats.get(folder.id)) : null,
        breadcrumb,
        folders: childFolders.map((f) => toFolderDto(actx, f, undefined, stats.get(f.id))),
        files: fileRows
          .filter((f) => levelVisible(actx, fileAccess(actx, f).level))
          .map((f) => toFileDto(actx, f)),
      };
    },
  }),

  searchFiles: defineAction({
    description: "按文件名/备注搜索全部未删除的文件（文件夹按名称），返回所在路径；对协作者关闭的项不出现。",
    request: z.object({ query: z.string().trim().min(1).max(200) }),
    response: z.object({ folders: z.array(folderDto), files: z.array(fileDto) }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const q = args.query.toLowerCase();
      const matchedFolders = folders.filter(
        (f) =>
          !scope.has(f.id) &&
          f.name.toLowerCase().includes(q) &&
          levelVisible(actx, folderAccess(actx, f.id).level),
      );
      // 备注搜索：文件名或备注任一命中即返回（LIKE 大小写不敏感口径与原来一致）；
      // 通配符转义防 %/_ 当模式。命中后再按 levelVisible 过滤，关闭项的
      // 文件名与备注都不泄露，也不能靠「搜得到/搜不到」探出它存在。
      const pattern = `%${args.query.replace(/[%_\\]/g, "\\$&")}%`;
      const rows = await db
        .select()
        .from(schema.files)
        .where(
          and(
            or(like(schema.files.name, pattern), like(schema.files.note, pattern)),
            isNull(schema.files.trashedAt),
          ),
        )
        .orderBy(asc(schema.files.name))
        .limit(500);
      const visible = rows.filter(
        (f) =>
          (f.folderId === null || !scope.has(f.folderId)) &&
          levelVisible(actx, fileAccess(actx, f).level),
      );
      const stats = await folderStatsMap(db, actx);
      return {
        folders: matchedFolders.map((f) =>
          toFolderDto(actx, f, visibleFolderPath(actx, f.parentId), stats.get(f.id)),
        ),
        files: visible.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId))),
      };
    },
  }),

  listAllFolders: defineAction({
    description: "列出全部未删除文件夹（id/名称/父级），供移动/复制目标树形选择器与目录树使用。",
    request: z.object({}),
    response: z.object({ folders: z.array(folderDto) }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const stats = await folderStatsMap(db, actx);
      return {
        folders: folders
          .filter(
            (f) =>
              !scope.has(f.id) && levelVisible(actx, folderAccess(actx, f.id).level),
          )
          .map((f) =>
            toFolderDto(actx, f, visibleFolderPath(actx, f.id), stats.get(f.id)),
          ),
      };
    },
  }),

  listByType: defineAction({
    description:
      "类型筛选（全局）：列出全云盘该类型的全部未删除项并带所在路径（根目录为「我的文件」），同时返回各类型全云盘计数；type 为 all 时只回计数。对协作者关闭的项不出现、路径里被关闭的祖先名打码。",
    request: z.object({
      type: z.enum(["all", "folder", "image", "audio", "video", "doc", "archive", "other"]),
    }),
    response: z.object({
      folders: z.array(folderDto),
      files: z.array(fileDto),
      counts: z.object({
        all: z.number(),
        folder: z.number(),
        image: z.number(),
        audio: z.number(),
        video: z.number(),
        doc: z.number(),
        archive: z.number(),
        other: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const scope = trashedFolderScope(actx.folders);
      const visibleFolders = actx.folders.filter(
        (f) => !scope.has(f.id) && levelVisible(actx, folderAccess(actx, f.id).level),
      );
      const rows = await db
        .select()
        .from(schema.files)
        .where(isNull(schema.files.trashedAt))
        .orderBy(asc(schema.files.name));
      const visibleFiles = rows.filter(
        (f) =>
          (f.folderId === null || !scope.has(f.folderId)) &&
          levelVisible(actx, fileAccess(actx, f).level),
      );
      const counts = {
        all: visibleFolders.length + visibleFiles.length,
        folder: visibleFolders.length,
        image: 0,
        audio: 0,
        video: 0,
        doc: 0,
        archive: 0,
        other: 0,
      };
      for (const f of visibleFiles) counts[filterTypeOf(f.name, f.mime)] += 1;
      // 路径根目录显式写「我的文件」，全局列表里每项都看得出在哪
      const pathOf = (folderId: number | null) =>
        visibleFolderPath(actx, folderId) || "我的文件";
      if (args.type === "all") return { folders: [], files: [], counts };
      if (args.type === "folder") {
        const stats = await folderStatsMap(db, actx);
        return {
          folders: visibleFolders.map((f) =>
            toFolderDto(actx, f, pathOf(f.parentId), stats.get(f.id)),
          ),
          files: [],
          counts,
        };
      }
      return {
        folders: [],
        files: visibleFiles
          .filter((f) => filterTypeOf(f.name, f.mime) === args.type)
          .map((f) => toFileDto(actx, f, pathOf(f.folderId))),
        counts,
      };
    },
  }),

  createFolder: defineAction({
    description:
      "在指定父文件夹（null 为根目录）下新建文件夹；同名文件夹已存在时直接返回已有的（上传整个文件夹时逐级建目录靠这个幂等）。",
    request: z.object({
      name: folderNameField,
      parentId: z.number().int().positive().nullable(),
    }),
    response: z.object({ folder: folderDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      await assertFolderUsable(db, args.parentId);
      assertFolderAccess(actx, args.parentId, "write", "目标文件夹");
      const siblings = await db
        .select()
        .from(schema.folders)
        .where(
          and(
            args.parentId === null
              ? isNull(schema.folders.parentId)
              : eq(schema.folders.parentId, args.parentId),
            eq(schema.folders.name, args.name),
            isNull(schema.folders.trashedAt),
          ),
        );
      // 只认看得见的同名文件夹做幂等返回；同名但已关闭的当不存在，
      // 照常新建，不靠报错/返回泄露它的存在。
      const existing = siblings.find((f) =>
        levelVisible(actx, folderAccess(actx, f.id).level),
      );
      if (existing) {
        // 幂等返回已有文件夹前也要确认能写它本身（它可能被单独设为只读/关闭，
        // 上传整个文件夹时不能借幂等绕进去）。
        assertFolderAccess(actx, existing.id, "write", `文件夹「${existing.name}」`);
        return { folder: toFolderDto(actx, existing) };
      }
      const [row] = await db
        .insert(schema.folders)
        .values({ name: args.name, parentId: args.parentId })
        .returning();
      if (!row) throw new Error("新建文件夹失败。");
      ctx.invalidateQueries();
      // 新文件夹默认跟随父文件夹（顶层跟随全局），主人可再单独设置。
      return { folder: toFolderDto(actx, row) };
    },
  }),

  renameItem: defineAction({
    description: "重命名一个文件或文件夹（fileId 与 folderId 二选一）。",
    request: z.object({
      fileId: z.number().int().positive().nullable(),
      folderId: z.number().int().positive().nullable(),
      name: z
        .string()
        .trim()
        .min(1, "名称不能为空")
        .max(512)
        .refine(safeName, "名称不能包含 / 或 \\，也不能是 . 或 .."),
    }),
    response: z.object({ ok: z.boolean(), name: z.string() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      if (args.fileId !== null) {
        const file = await getFile(db, args.fileId);
        assertFileAccess(actx, file, "write");
        if (args.name !== file.name) {
          // 同名冲突只认看得见的项：与已关闭项同名照常改名（允许同名并存），
          // 不靠报错泄露关闭项的存在。
          const siblings = await db
            .select({
              folderId: schema.files.folderId,
              collaboratorAccess: schema.files.collaboratorAccess,
            })
            .from(schema.files)
            .where(
              and(
                file.folderId === null
                  ? isNull(schema.files.folderId)
                  : eq(schema.files.folderId, file.folderId),
                eq(schema.files.name, args.name),
                isNull(schema.files.trashedAt),
              ),
            );
          if (
            siblings.some((r) => levelVisible(actx, fileAccess(actx, r).level))
          ) {
            throw new Error(`同一文件夹里已有同名文件「${args.name}」，没有改名，也没有覆盖它。换个名字再试。`);
          }
          const folderClash = actx.folders.filter(
            (f) =>
              f.parentId === file.folderId &&
              f.name === args.name &&
              f.trashedAt === null &&
              levelVisible(actx, folderAccess(actx, f.id).level),
          );
          if (folderClash.length > 0) {
            throw new Error(`同一位置已有同名文件夹「${args.name}」，没有改名。换个名字再试。`);
          }
        }
        await db
          .update(schema.files)
          .set({ name: args.name, updatedAt: new Date() })
          .where(eq(schema.files.id, args.fileId));
      } else if (args.folderId !== null) {
        if (args.name.length > 255) throw new Error("文件夹名最长 255 个字符。");
        const folder = await getFolder(db, args.folderId);
        assertFolderAccess(actx, folder.id, "write", `文件夹「${folder.name}」`);
        // 重命名文件夹会改变其中每一项的路径：里面单独设为只读/关闭的
        // 文件或子文件夹也不能被连带改名，须整棵树都有写权限。
        // 失败原因不带后代项名字，避免探出关闭项。
        try {
          await assertFolderTreeWrite(ctx, actx, folder.id);
        } catch {
          throw forbiddenError(
            "无权修改：这个文件夹里有协作者只读或已关闭的项，不能重命名整个文件夹。",
          );
        }
        if (args.name !== folder.name) {
          // 同名冲突只认看得见的项（同文件重命名口径）。
          const siblings = actx.folders.filter(
            (f) =>
              f.parentId === folder.parentId &&
              f.name === args.name &&
              f.trashedAt === null &&
              f.id !== folder.id &&
              levelVisible(actx, folderAccess(actx, f.id).level),
          );
          if (siblings.length > 0) {
            throw new Error(`同一位置已有同名文件夹「${args.name}」，没有改名，也没有覆盖它。换个名字再试。`);
          }
          const fileClashRows = await db
            .select({
              folderId: schema.files.folderId,
              collaboratorAccess: schema.files.collaboratorAccess,
            })
            .from(schema.files)
            .where(
              and(
                folder.parentId === null
                  ? isNull(schema.files.folderId)
                  : eq(schema.files.folderId, folder.parentId),
                eq(schema.files.name, args.name),
                isNull(schema.files.trashedAt),
              ),
            );
          if (
            fileClashRows.some((r) =>
              levelVisible(actx, fileAccess(actx, r).level),
            )
          ) {
            throw new Error(`同一位置已有同名文件「${args.name}」，没有改名。换个名字再试。`);
          }
        }
        await db
          .update(schema.folders)
          .set({ name: args.name, updatedAt: new Date() })
          .where(eq(schema.folders.id, args.folderId));
      } else {
        throw new Error("没有指定要重命名的文件或文件夹。");
      }
      ctx.invalidateQueries();
      return { ok: true, name: args.name };
    },
  }),

  // 批量重命名（基础版界面：前缀+序号、保留扩展名、预览可手动排序）：
  // 界面算好每项的新名整批送来，服务端逐项校验（写权限/文件夹整棵树/
  // 同位置重名只认看得见的项、不覆盖），先全部改成临时名再落新名，
  // 这样重排编号时新名正好是批内另一项的旧名也不会互相顶撞；
  // 失败逐项报告，成功的照常生效。
  batchRenameItems: defineAction({
    description:
      "批量重命名文件与文件夹：每项给出 fileId/folderId 与新名，逐项校验不覆盖同名项，返回逐项成功/失败报告。",
    request: z.object({
      items: z
        .array(
          z.object({
            fileId: z.number().int().positive().nullable(),
            folderId: z.number().int().positive().nullable(),
            name: z
              .string()
              .trim()
              .min(1, "名称不能为空")
              .max(512)
              .refine(safeName, "名称不能包含 / 或 \\，也不能是 . 或 .."),
          }),
        )
        .min(1)
        .max(500),
    }),
    response: z.object({
      renamed: z.number(),
      results: z.array(
        z.object({
          oldName: z.string(),
          newName: z.string(),
          ok: z.boolean(),
          reason: z.string().optional(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      interface Plan {
        index: number;
        kind: "file" | "folder";
        id: number;
        oldName: string;
        newName: string;
        parentId: number | null;
        ok: boolean;
        reason?: string;
        tempName?: string;
      }
      const plans: Plan[] = [];
      const seenKeys = new Set<string>();
      // 同名冲突比对要全部文件的名字/位置/权限（同 assertFolderTreeWrite 口径）
      const allFileRows = await db
        .select({
          id: schema.files.id,
          name: schema.files.name,
          folderId: schema.files.folderId,
          collaboratorAccess: schema.files.collaboratorAccess,
          trashedAt: schema.files.trashedAt,
        })
        .from(schema.files);
      const fileById = new Map(allFileRows.map((r) => [r.id, r]));

      for (let index = 0; index < args.items.length; index += 1) {
        const item = args.items[index] as (typeof args.items)[number];
        const kind = item.fileId !== null ? "file" : "folder";
        const id = item.fileId ?? item.folderId ?? 0;
        const plan: Plan = {
          index,
          kind,
          id,
          oldName: "",
          newName: item.name,
          parentId: null,
          ok: false,
        };
        plans.push(plan);
        if (item.fileId === null && item.folderId === null) {
          plan.reason = "没有指定要重命名的文件或文件夹。";
          continue;
        }
        const key = `${kind}:${id}`;
        if (seenKeys.has(key)) {
          plan.reason = "同一项在这一批里出现了两次，只改第一次。";
          continue;
        }
        seenKeys.add(key);
        try {
          if (kind === "file") {
            const row = fileById.get(id);
            if (!row) throw new Error("文件不存在，可能已被彻底删除。");
            // 关闭项不回名字，免得靠猜 id 探出文件名（同 renameItem 口径）
            if (levelVisible(actx, fileAccess(actx, row).level)) plan.oldName = row.name;
            const file = await getFile(db, id);
            assertFileAccess(actx, file, "write");
            if (file.trashedAt !== null) throw new Error("这个文件在回收站里，先恢复再重命名。");
            plan.parentId = file.folderId;
          } else {
            const folder = actx.byId.get(id);
            if (!folder) throw new Error("文件夹不存在，可能已被彻底删除。");
            if (levelVisible(actx, folderAccess(actx, folder.id).level)) {
              plan.oldName = folder.name;
            }
            if (item.name.length > 255) throw new Error("文件夹名最长 255 个字符。");
            assertFolderAccess(actx, folder.id, "write", `文件夹「${folder.name}」`);
            // 同 renameItem：整棵树都有写权限才改，失败原因不带后代项名字
            try {
              await assertFolderTreeWrite(ctx, actx, folder.id);
            } catch {
              throw forbiddenError(
                "无权修改：这个文件夹里有协作者只读或已关闭的项，不能重命名整个文件夹。",
              );
            }
            if (folder.trashedAt !== null) {
              throw new Error("这个文件夹在回收站里，先恢复再重命名。");
            }
            plan.parentId = folder.parentId;
          }
          plan.ok = true;
        } catch (err) {
          plan.reason = err instanceof Error ? err.message : "重命名失败。";
        }
      }

      // 批内同位置重名：同父级、同新名（文件与文件夹互撞也算）整组不改
      const batchFileIds = new Set(plans.filter((p) => p.kind === "file").map((p) => p.id));
      const batchFolderIds = new Set(plans.filter((p) => p.kind === "folder").map((p) => p.id));
      const byParentName = new Map<string, Plan[]>();
      for (const plan of plans) {
        if (!plan.ok || plan.newName === plan.oldName) continue;
        const groupKey = `${plan.parentId ?? "root"} ${plan.newName}`;
        const group = byParentName.get(groupKey) ?? [];
        group.push(plan);
        byParentName.set(groupKey, group);
      }
      for (const group of byParentName.values()) {
        if (group.length < 2) continue;
        for (const plan of group) {
          plan.ok = false;
          plan.reason = `这一批里有 ${group.length} 项要改成同名「${plan.newName}」，没有改名。`;
        }
      }

      // 与批外同位置已有项重名：只认看得见的项，不覆盖（同 renameItem 口径）
      for (const plan of plans) {
        if (!plan.ok || plan.newName === plan.oldName) continue;
        const folderClash = actx.folders.some(
          (f) =>
            f.parentId === plan.parentId &&
            f.name === plan.newName &&
            f.trashedAt === null &&
            !batchFolderIds.has(f.id) &&
            levelVisible(actx, folderAccess(actx, f.id).level),
        );
        const fileClash = allFileRows.some(
          (r) =>
            r.folderId === plan.parentId &&
            r.name === plan.newName &&
            r.trashedAt === null &&
            !batchFileIds.has(r.id) &&
            levelVisible(actx, fileAccess(actx, r).level),
        );
        if (folderClash || fileClash) {
          plan.ok = false;
          plan.reason = `同一位置已有同名${folderClash ? "文件夹" : "文件"}「${plan.newName}」，没有改名，也没有覆盖它。`;
        }
      }

      // 两阶段落名：先改临时名（避开批内旧名互撞），再改新名；
      // 第二阶段失败尽量改回旧名，逐项报告。
      const takenNames = new Set<string>([
        ...actx.folders.map((f) => f.name),
        ...allFileRows.map((r) => r.name),
        ...plans.map((p) => p.newName),
      ]);
      const stamp = Date.now().toString(36);
      let renamed = 0;
      const applyName = async (plan: Plan, name: string) => {
        if (plan.kind === "file") {
          await db
            .update(schema.files)
            .set({ name, updatedAt: new Date() })
            .where(eq(schema.files.id, plan.id));
        } else {
          await db
            .update(schema.folders)
            .set({ name, updatedAt: new Date() })
            .where(eq(schema.folders.id, plan.id));
        }
      };
      for (const plan of plans) {
        if (!plan.ok || plan.newName === plan.oldName) continue;
        let tempName = `.批量重命名临时-${plan.kind}${plan.id}-${stamp}`;
        let suffix = 0;
        while (takenNames.has(tempName)) {
          suffix += 1;
          tempName = `.批量重命名临时-${plan.kind}${plan.id}-${stamp}-${suffix}`;
        }
        takenNames.add(tempName);
        try {
          await applyName(plan, tempName);
          plan.tempName = tempName;
        } catch (err) {
          plan.ok = false;
          plan.reason = err instanceof Error ? err.message : "重命名失败。";
        }
      }
      for (const plan of plans) {
        if (!plan.ok) continue;
        if (plan.newName === plan.oldName) {
          plan.reason = "名称未变";
          continue;
        }
        if (!plan.tempName) continue;
        try {
          await applyName(plan, plan.newName);
          renamed += 1;
        } catch (err) {
          plan.ok = false;
          plan.reason = err instanceof Error ? err.message : "重命名失败。";
          try {
            await applyName(plan, plan.oldName);
          } catch {
            plan.reason += `；且没能改回旧名，现在叫「${plan.tempName}」。`;
          }
        }
      }
      if (renamed > 0) ctx.invalidateQueries();
      return {
        renamed,
        results: plans.map((p) => ({
          oldName: p.oldName,
          newName: p.newName,
          ok: p.ok,
          ...(p.reason ? { reason: p.reason } : {}),
        })),
      };
    },
  }),

  setStarred: defineAction({
    description: "给文件与文件夹加星标或取消星标（星标页集中显示）。",
    request: z.object({
      fileIds: z.array(z.number().int().positive()).max(1000),
      folderIds: z.array(z.number().int().positive()).max(1000),
      starred: z.boolean(),
    }),
    response: z.object({ updated: z.number() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        assertFolderAccess(actx, id, "write", `文件夹「${folder.name}」`);
      }
      let updated = 0;
      if (args.fileIds.length > 0) {
        await db
          .update(schema.files)
          .set({ starred: args.starred })
          .where(inArray(schema.files.id, args.fileIds));
        updated += args.fileIds.length;
      }
      if (args.folderIds.length > 0) {
        await db
          .update(schema.folders)
          .set({ starred: args.starred })
          .where(inArray(schema.folders.id, args.folderIds));
        updated += args.folderIds.length;
      }
      ctx.invalidateQueries();
      return { updated };
    },
  }),

  touchFile: defineAction({
    description: "记录文件被打开（预览/下载），供「最近使用」排序。",
    request: z.object({ fileId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      const { canWrite } = assertFileAccess(actx, file, "read");
      // 只读协作者预览/下载不记最近使用，也不报错。
      if (!canWrite) return { ok: true };
      await db
        .update(schema.files)
        .set({ lastOpenedAt: new Date() })
        .where(eq(schema.files.id, args.fileId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listRecent: defineAction({
    description: "最近使用：按最近打开（没打开过按更新）倒序列出未删除的已传完文件，含所在路径。",
    request: z.object({ limit: z.number().int().min(1).max(500).default(100) }),
    response: z.object({ files: z.array(fileDto) }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const rows = await db
        .select()
        .from(schema.files)
        .where(and(eq(schema.files.status, "ready"), isNull(schema.files.trashedAt)))
        .orderBy(desc(schema.files.updatedAt));
      const visible = rows
        .filter(
          (f) =>
            (f.folderId === null || !scope.has(f.folderId)) &&
            levelVisible(actx, fileAccess(actx, f).level),
        )
        .sort((a, b) => {
          const ta = (a.lastOpenedAt ?? a.updatedAt).getTime();
          const tb = (b.lastOpenedAt ?? b.updatedAt).getTime();
          return tb - ta;
        })
        .slice(0, args.limit);
      return {
        files: visible.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId))),
      };
    },
  }),

  listStarred: defineAction({
    description: "已加星标：列出全部星标文件与文件夹（未删除），含所在路径与文件夹文件数。",
    request: z.object({}),
    response: z.object({ folders: z.array(folderDto), files: z.array(fileDto) }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const stats = await folderStatsMap(db, actx);
      const starredFolders = folders.filter(
        (f) =>
          f.starred &&
          !scope.has(f.id) &&
          levelVisible(actx, folderAccess(actx, f.id).level),
      );
      const rows = await db
        .select()
        .from(schema.files)
        .where(
          and(
            eq(schema.files.status, "ready"),
            isNull(schema.files.trashedAt),
            eq(schema.files.starred, true),
          ),
        )
        .orderBy(desc(schema.files.updatedAt));
      const visible = rows.filter(
        (f) =>
          (f.folderId === null || !scope.has(f.folderId)) &&
          levelVisible(actx, fileAccess(actx, f).level),
      );
      return {
        folders: starredFolders.map((f) =>
          toFolderDto(actx, f, visibleFolderPath(actx, f.parentId), stats.get(f.id)),
        ),
        files: visible.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId))),
      };
    },
  }),

  moveItems: defineAction({
    description:
      "把文件与文件夹移动到目标文件夹（null 为根目录）；文件夹不能移进自己或子文件夹（环路检查）；目标已有同名时该项跳过不覆盖，逐个报告 moved/skipped 与原因。",
    request: z.object({
      fileIds: z.array(z.number().int().positive()).max(1000),
      folderIds: z.array(z.number().int().positive()).max(1000),
      targetFolderId: z.number().int().positive().nullable(),
    }),
    response: z.object({
      movedFiles: z.number(),
      movedFolders: z.number(),
      results: z.array(
        z.object({
          name: z.string(),
          kind: z.enum(["file", "folder"]),
          status: z.enum(["moved", "skipped"]),
          reason: z.string().nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      await assertFolderUsable(db, args.targetFolderId);
      assertFolderAccess(actx, args.targetFolderId, "write", "目标文件夹");
      const folders = actx.folders;
      const results: {
        name: string;
        kind: "file" | "folder";
        status: "moved" | "skipped";
        reason: string | null;
      }[] = [];
      let movedFiles = 0;
      let movedFolders = 0;
      const taken = await siblingNames(db, actx, args.targetFolderId);
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        if (!canWriteLevel(actx, folderAccess(actx, id).level)) {
          results.push({
            name: levelVisible(actx, folderAccess(actx, id).level)
              ? folder.name
              : "（无权访问的文件夹）",
            kind: "folder",
            status: "skipped",
            reason: "协作者权限只读或已关闭，不能移动",
          });
          continue;
        }
        // 移动文件夹会连带搬走里面每一项：单独设为只读/关闭的文件或
        // 子文件夹不能借移动祖先文件夹绕过直接移动的限制，须整棵树
        // 都有写权限。跳过原因不带后代项名字，避免探出关闭项。
        try {
          await assertFolderTreeWrite(ctx, actx, id);
        } catch {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "协作者权限只读或已关闭，不能移动",
          });
          continue;
        }
        if (folder.trashedAt !== null) {
          results.push({ name: folder.name, kind: "folder", status: "skipped", reason: "在回收站里" });
          continue;
        }
        if (args.targetFolderId !== null && descendantIds(folders, [id]).has(args.targetFolderId)) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "不能移进它自己或它的子文件夹",
          });
          continue;
        }
        if (folder.parentId === args.targetFolderId) {
          results.push({ name: folder.name, kind: "folder", status: "skipped", reason: "已经在这个位置" });
          continue;
        }
        if (taken.has(folder.name)) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "目标位置已有同名项，没有覆盖",
          });
          continue;
        }
        await db
          .update(schema.folders)
          .set({ parentId: args.targetFolderId, updatedAt: new Date() })
          .where(eq(schema.folders.id, id));
        taken.add(folder.name);
        movedFolders += 1;
        results.push({ name: folder.name, kind: "folder", status: "moved", reason: null });
      }
      for (const id of args.fileIds) {
        const file = await getFile(db, id);
        if (!canWriteLevel(actx, fileAccess(actx, file).level)) {
          results.push({
            name: levelVisible(actx, fileAccess(actx, file).level)
              ? file.name
              : "（无权访问的文件）",
            kind: "file",
            status: "skipped",
            reason: "协作者权限只读或已关闭，不能移动",
          });
          continue;
        }
        if (file.trashedAt !== null) {
          results.push({ name: file.name, kind: "file", status: "skipped", reason: "在回收站里" });
          continue;
        }
        if (file.folderId === args.targetFolderId) {
          results.push({ name: file.name, kind: "file", status: "skipped", reason: "已经在这个位置" });
          continue;
        }
        if (taken.has(file.name)) {
          results.push({
            name: file.name,
            kind: "file",
            status: "skipped",
            reason: "目标位置已有同名项，没有覆盖",
          });
          continue;
        }
        await db
          .update(schema.files)
          .set({ folderId: args.targetFolderId, updatedAt: new Date() })
          .where(eq(schema.files.id, id));
        taken.add(file.name);
        movedFiles += 1;
        results.push({ name: file.name, kind: "file", status: "moved", reason: null });
      }
      ctx.invalidateQueries();
      return { movedFiles, movedFolders, results };
    },
  }),

  trashItems: defineAction({
    description: "把文件与文件夹移入回收站（未传完的上传直接清理）；回收站里可恢复或彻底删除。",
    request: z.object({
      fileIds: z.array(z.number().int().positive()).max(1000),
      folderIds: z.array(z.number().int().positive()).max(1000),
    }),
    response: z.object({ trashed: z.number() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        await assertFolderTreeWrite(ctx, actx, id);
      }
      const now = new Date();
      let trashed = 0;
      const purgeIds: number[] = [];
      for (const id of args.fileIds) {
        const file = await getFile(db, id);
        if (file.trashedAt !== null) continue;
        if (file.status === "uploading") {
          purgeIds.push(id);
        } else {
          await db
            .update(schema.files)
            .set({ trashedAt: now })
            .where(eq(schema.files.id, id));
        }
        trashed += 1;
      }
      await purgeFiles(ctx, purgeIds);
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        if (folder.trashedAt !== null) continue;
        await db.update(schema.folders).set({ trashedAt: now }).where(eq(schema.folders.id, id));
        trashed += 1;
      }
      ctx.invalidateQueries();
      return { trashed };
    },
  }),

  listTrash: defineAction({
    description: "列出回收站顶层的文件与文件夹（被删文件夹内部的内容随文件夹一起显示/恢复）。",
    request: z.object({}),
    response: z.object({ folders: z.array(folderDto), files: z.array(fileDto) }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const topFolders = folders.filter(
        (f) =>
          f.trashedAt !== null &&
          (f.parentId === null || !scope.has(f.parentId)) &&
          levelVisible(actx, folderAccess(actx, f.id).level),
      );
      const rows = await db
        .select()
        .from(schema.files)
        .where(eq(schema.files.status, "ready"))
        .orderBy(asc(schema.files.name));
      const topFiles = rows.filter(
        (f) =>
          f.trashedAt !== null &&
          (f.folderId === null || !scope.has(f.folderId)) &&
          levelVisible(actx, fileAccess(actx, f).level),
      );
      const stats = await folderStatsMap(db, actx);
      return {
        folders: topFolders.map((f) =>
          toFolderDto(actx, f, visibleFolderPath(actx, f.parentId), stats.get(f.id)),
        ),
        files: topFiles.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId))),
      };
    },
  }),

  restoreItems: defineAction({
    description:
      "从回收站恢复文件与文件夹；原位置已有同名时恢复项自动改名为「原名 (已恢复)」不覆盖，并在结果里逐个说明；原文件夹还在回收站时文件恢复到根目录。",
    request: z.object({
      fileIds: z.array(z.number().int().positive()).max(1000),
      folderIds: z.array(z.number().int().positive()).max(1000),
    }),
    response: z.object({
      restored: z.number(),
      renamed: z.array(z.object({ from: z.string(), to: z.string() })),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        await assertFolderTreeWrite(ctx, actx, id);
      }
      let restored = 0;
      const renamed: { from: string; to: string }[] = [];
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        if (folder.trashedAt === null) continue;
        // 父文件夹还在回收站（或已不存在）时恢复到根目录
        let parentId = folder.parentId;
        if (parentId !== null) {
          const foldersNow = await allFolders(db);
          const scopeNow = trashedFolderScope(foldersNow);
          if (scopeNow.has(parentId) || !foldersNow.some((f) => f.id === parentId)) {
            parentId = null;
          }
        }
        assertFolderAccess(actx, parentId, "write", "恢复到的文件夹");
        const taken = await siblingNames(db, actx, parentId);
        const name = uniqueName(folder.name, taken, "已恢复");
        if (name !== folder.name) renamed.push({ from: folder.name, to: name });
        await db
          .update(schema.folders)
          .set({ trashedAt: null, parentId, name, updatedAt: new Date() })
          .where(eq(schema.folders.id, id));
        restored += 1;
      }
      const folders = await allFolders(db);
      const scope = trashedFolderScope(folders);
      for (const id of args.fileIds) {
        const file = await getFile(db, id);
        if (file.trashedAt === null) continue;
        const folderId =
          file.folderId !== null && scope.has(file.folderId) ? null : file.folderId;
        assertFolderAccess(actx, folderId, "write", "恢复到的文件夹");
        const taken = await siblingNames(db, actx, folderId);
        const name = uniqueName(file.name, taken, "已恢复");
        if (name !== file.name) renamed.push({ from: file.name, to: name });
        await db
          .update(schema.files)
          .set({ trashedAt: null, folderId, name })
          .where(eq(schema.files.id, id));
        restored += 1;
      }
      ctx.invalidateQueries();
      return { restored, renamed };
    },
  }),

  purgeItems: defineAction({
    description: "彻底删除回收站里的文件与文件夹（含其全部内容与分片），不可恢复。",
    request: z.object({
      fileIds: z.array(z.number().int().positive()).max(1000),
      folderIds: z.array(z.number().int().positive()).max(1000),
    }),
    response: z.object({ purgedFiles: z.number(), purgedFolders: z.number() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        await assertFolderTreeWrite(ctx, actx, id);
      }
      const result = await purgeItemsInternal(ctx, args.fileIds, args.folderIds);
      ctx.invalidateQueries();
      return result;
    },
  }),

  purgeExpiredTrash: defineAction({
    description:
      "清理回收站里删除超过 30 天的文件与文件夹（彻底删除，不可恢复）；30 天内的一律不动，不会自动删。",
    request: z.object({}),
    response: z.object({ purgedFiles: z.number(), purgedFolders: z.number() }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const expiredFolders = folders
        .filter(
          (f) =>
            f.trashedAt !== null &&
            f.trashedAt.getTime() < cutoff &&
            (f.parentId === null || !scope.has(f.parentId)),
        )
        .map((f) => f.id);
      const rows = await db.select().from(schema.files);
      const expiredFiles = rows
        .filter(
          (f) =>
            f.trashedAt !== null &&
            f.trashedAt.getTime() < cutoff &&
            (f.folderId === null || !scope.has(f.folderId)) &&
            canWriteLevel(actx, fileAccess(actx, f).level),
        )
        .map((f) => f.id);
      // 协作者只能清理自己整棵树都有写权限的过期文件夹；主人全清。
      const writableFolders: number[] = [];
      for (const id of expiredFolders) {
        try {
          await assertFolderTreeWrite(ctx, actx, id);
          writableFolders.push(id);
        } catch {
          // 里面有只读/关闭的项，留给主人处理
        }
      }
      const result = await purgeItemsInternal(ctx, expiredFiles, writableFolders);
      ctx.invalidateQueries();
      return result;
    },
  }),

  setFileNote: defineAction({
    description: "设置或清空一个文件的备注（≤500 字，空字符串清空）；需对该文件有写权限。备注在列表/网格显示，搜索可按备注命中。",
    request: z.object({
      fileId: z.number().int().positive(),
      note: z.string().trim().max(MAX_NOTE_CHARS, `备注最多 ${MAX_NOTE_CHARS} 字`),
    }),
    response: z.object({ file: fileDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      // 备注是写操作：只读/关闭口径与改名一致（关闭项报错不带文件名）。
      assertFileAccess(actx, file, "write");
      const [row] = await db
        .update(schema.files)
        .set({ note: args.note })
        .where(eq(schema.files.id, file.id))
        .returning();
      if (!row) throw new Error("保存备注失败。");
      // 不动 updatedAt：改备注不是改文件内容，不该影响按修改日期排序与编辑冲突判定。
      ctx.invalidateQueries();
      return { file: toFileDto(actx, row) };
    },
  }),

  saveTextFile: defineAction({
    description:
      "在线编辑保存文本文件（≤2 MiB/100 万字符）：baseUpdatedAt 须与文件当前修改时间一致，否则报冲突拒绝覆盖；保存统一写 UTF-8（原 UTF-8 BOM 保留 BOM）。",
    request: z.object({
      fileId: z.number().int().positive(),
      text: z.string().max(MAX_EDIT_CHARS, `在线编辑最多 ${MAX_EDIT_CHARS} 字符，请下载修改后再上传`),
      baseUpdatedAt: z.string().max(64),
      encoding: z.string().max(32).default(""),
    }),
    response: z.object({ file: fileDto, encoding: z.string() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status !== "ready") throw new Error("文件还没传完，不能在线编辑。");
      if (file.trashedAt !== null) throw new Error("文件在回收站里，先恢复再编辑。");
      if (!EDITABLE_TEXT_EXTS.has(extOf(file.name)) && !file.mime.startsWith("text/")) {
        throw new Error("这个类型不支持在线编辑（只支持文本文件）。");
      }
      // 冲突判定：打开预览时记下的修改时间与当前不一致，说明别处已改过，
      // 拒绝覆盖，草稿留在界面上由用户决定重新加载还是另存。
      if (file.updatedAt.toISOString() !== args.baseUpdatedAt) {
        throw conflictError(
          "保存冲突：文件已在别处被修改，你的草稿没有覆盖原文。请重新加载查看最新内容，再决定是否重改。",
        );
      }
      const body = new TextEncoder().encode(args.text);
      const keepBom = args.encoding.includes("BOM");
      const bytes = keepBom
        ? new Uint8Array([0xef, 0xbb, 0xbf, ...body])
        : body;
      if (bytes.length > MAX_EDIT_BYTES) {
        throw new Error("编辑后超过在线编辑上限 2 MiB，请下载修改后再上传。");
      }
      // 整文件替换分片：先存新分片行（同内容共享 blob），再删旧分片行、
      // 挂新行、更新文件行，最后清理无人引用的旧 blob（与 purgeFiles 同口径）。
      const oldChunks = await db
        .select()
        .from(schema.chunks)
        .where(eq(schema.chunks.fileId, file.id));
      const oldBlobIds = [...new Set(oldChunks.map((c) => c.blobId))];
      const chunkCount = chunkCountFor(bytes.length);
      const newChunks: { idx: number; blobId: number; size: number; sha256: string }[] = [];
      for (let idx = 0; idx < chunkCount; idx += 1) {
        const part = bytes.subarray(idx * CHUNK_SIZE, Math.min(bytes.length, (idx + 1) * CHUNK_SIZE));
        const hash = await sha256Hex(part);
        const blobId = await storeChunkBytes(db, part, hash);
        newChunks.push({ idx, blobId, size: part.length, sha256: hash });
      }
      await db.delete(schema.chunks).where(eq(schema.chunks.fileId, file.id));
      for (const c of newChunks) {
        await db.insert(schema.chunks).values({ fileId: file.id, ...c });
      }
      const [row] = await db
        .update(schema.files)
        .set({ size: bytes.length, chunkCount, updatedAt: new Date() })
        .where(eq(schema.files.id, file.id))
        .returning();
      if (!row) throw new Error("保存失败。");
      for (const blobId of oldBlobIds) {
        const [ref] = await db
          .select({ id: schema.chunks.id })
          .from(schema.chunks)
          .where(eq(schema.chunks.blobId, blobId))
          .limit(1);
        if (!ref) await db.delete(schema.blobStore).where(eq(schema.blobStore.id, blobId));
      }
      ctx.invalidateQueries();
      return { file: toFileDto(actx, row), encoding: keepBom ? "UTF-8 (BOM)" : "UTF-8" };
    },
  }),

  copyItems: defineAction({
    description:
      "把文件与文件夹复制到目标文件夹（null 为根目录，界面先弹树形选择器确认目标后才调用）；文件夹整棵复制且共享分片存储；复制回原位置自动加「副本」后缀，目标已有同名、只读/已关闭、在回收站、未传完或复制进自身/子文件夹时该项跳过不覆盖，逐个报告 copied/skipped 与原因。",
    request: z.object({
      fileIds: z.array(z.number().int().positive()).max(1000),
      folderIds: z.array(z.number().int().positive()).max(1000),
      targetFolderId: z.number().int().positive().nullable(),
    }),
    response: z.object({
      copiedFiles: z.number(),
      copiedFolders: z.number(),
      results: z.array(
        z.object({
          name: z.string(),
          kind: z.enum(["file", "folder"]),
          status: z.enum(["copied", "skipped"]),
          reason: z.string().nullable(),
          newName: z.string().nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      await assertFolderUsable(db, args.targetFolderId);
      // 目标位置只读/关闭：整批拒绝并回 403（与移动一致），不逐项假装跳过。
      assertFolderAccess(actx, args.targetFolderId, "write", "目标文件夹");
      const results: {
        name: string;
        kind: "file" | "folder";
        status: "copied" | "skipped";
        reason: string | null;
        newName: string | null;
      }[] = [];
      let copiedFiles = 0;
      let copiedFolders = 0;
      const taken = await siblingNames(db, actx, args.targetFolderId);
      // 已成功整棵复制的文件夹范围：同时选中的后代项不再重复复制，逐项说明。
      const copiedScopes: Set<number>[] = [];
      const inCopiedScope = (folderId: number | null) =>
        folderId !== null && copiedScopes.some((scope) => scope.has(folderId));

      for (const id of [...new Set(args.folderIds)]) {
        const folder = actx.byId.get(id);
        if (!folder) {
          results.push({
            name: "（不存在的文件夹）",
            kind: "folder",
            status: "skipped",
            reason: "文件夹不存在，可能已被彻底删除",
            newName: null,
          });
          continue;
        }
        if (inCopiedScope(folder.parentId) || copiedScopes.some((scope) => scope.has(id))) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "已随上级文件夹一起复制",
            newName: null,
          });
          continue;
        }
        if (!canWriteLevel(actx, folderAccess(actx, id).level)) {
          results.push({
            name: levelVisible(actx, folderAccess(actx, id).level)
              ? folder.name
              : "（无权访问的文件夹）",
            kind: "folder",
            status: "skipped",
            reason: "协作者权限只读或已关闭，不能复制",
            newName: null,
          });
          continue;
        }
        // 整棵复制会把后代带到新位置：里面单独只读/关闭的项不能借复制
        // 祖先文件夹绕过设置，须整棵树都有写权限（主人不受限，但后代的
        // 单独设置会在副本里保留，不会因复制暴露）。
        try {
          await assertFolderTreeWrite(ctx, actx, id);
        } catch {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "协作者权限只读或已关闭，不能复制",
            newName: null,
          });
          continue;
        }
        if (folder.trashedAt !== null) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "在回收站里，先恢复再复制",
            newName: null,
          });
          continue;
        }
        if (
          args.targetFolderId !== null &&
          descendantIds(actx.folders, [id]).has(args.targetFolderId)
        ) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "不能复制进它自己或它的子文件夹",
            newName: null,
          });
          continue;
        }
        const liveScope = liveDescendantIds(actx.folders, id);
        const treeFiles = await db
          .select({
            folderId: schema.files.folderId,
            status: schema.files.status,
            trashedAt: schema.files.trashedAt,
          })
          .from(schema.files);
        if (
          treeFiles.some(
            (f) =>
              f.folderId !== null &&
              liveScope.has(f.folderId) &&
              f.trashedAt === null &&
              f.status !== "ready",
          )
        ) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "里面有还没传完的文件，传完再复制",
            newName: null,
          });
          continue;
        }
        let name = folder.name;
        if (folder.parentId === args.targetFolderId) {
          name = copyName(folder.name, taken, true);
        } else if (taken.has(folder.name)) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "目标位置已有同名项，没有覆盖",
            newName: null,
          });
          continue;
        }
        await copyFolderTree(ctx, actx, folder, args.targetFolderId, name);
        taken.add(name);
        copiedScopes.push(liveScope);
        copiedFolders += 1;
        results.push({
          name: folder.name,
          kind: "folder",
          status: "copied",
          reason: null,
          newName: name,
        });
      }

      for (const id of [...new Set(args.fileIds)]) {
        const [src] = await db
          .select()
          .from(schema.files)
          .where(eq(schema.files.id, id))
          .limit(1);
        if (!src) {
          results.push({
            name: "（不存在的文件）",
            kind: "file",
            status: "skipped",
            reason: "文件不存在，可能已被彻底删除",
            newName: null,
          });
          continue;
        }
        if (inCopiedScope(src.folderId)) {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "已随上级文件夹一起复制",
            newName: null,
          });
          continue;
        }
        // 复制要求源文件与所在文件夹都可写：只读文件不能靠复制变出一份
        // 可写副本绕过设置（原 copyFile 口径不变）。
        if (
          !canWriteLevel(actx, fileAccess(actx, src).level) ||
          !canWriteLevel(actx, folderAccess(actx, src.folderId).level)
        ) {
          results.push({
            name: levelVisible(actx, fileAccess(actx, src).level)
              ? src.name
              : "（无权访问的文件）",
            kind: "file",
            status: "skipped",
            reason: "协作者权限只读或已关闭，不能复制",
            newName: null,
          });
          continue;
        }
        if (src.trashedAt !== null) {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "在回收站里，先恢复再复制",
            newName: null,
          });
          continue;
        }
        if (src.status !== "ready") {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "文件还没传完，不能复制",
            newName: null,
          });
          continue;
        }
        let name = src.name;
        if (src.folderId === args.targetFolderId) {
          name = copyName(src.name, taken, false);
        } else if (taken.has(src.name)) {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "目标位置已有同名项，没有覆盖",
            newName: null,
          });
          continue;
        }
        await insertFileCopy(db, src, args.targetFolderId, name, false);
        taken.add(name);
        copiedFiles += 1;
        results.push({
          name: src.name,
          kind: "file",
          status: "copied",
          reason: null,
          newName: name,
        });
      }
      if (copiedFiles + copiedFolders > 0) ctx.invalidateQueries();
      return { copiedFiles, copiedFolders, results };
    },
  }),

  copyFile: defineAction({
    description:
      "复制一个已传完的文件到目标文件夹（targetFolderId 省略时复制回原位置并加「副本」后缀，null 为根目录；共享分片存储，不占双份空间）。批量或文件夹复制用 copyItems。",
    request: z.object({
      fileId: z.number().int().positive(),
      targetFolderId: z.number().int().positive().nullable().optional(),
    }),
    response: z.object({ file: fileDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const src = await getFile(db, args.fileId);
      const targetFolderId =
        args.targetFolderId === undefined ? src.folderId : args.targetFolderId;
      // 复制要求源文件本身可写：只读文件不能靠复制变出一份可写副本绕过设置。
      assertFileAccess(actx, src, "write");
      assertFolderAccess(actx, src.folderId, "write", "文件所在文件夹");
      await assertFolderUsable(db, targetFolderId);
      assertFolderAccess(actx, targetFolderId, "write", "目标文件夹");
      if (src.status !== "ready") throw new Error("文件还没传完，不能复制。");
      if (src.trashedAt !== null && args.targetFolderId !== undefined) {
        throw new Error("文件在回收站里，先恢复再复制。");
      }
      const taken = await siblingNames(db, actx, targetFolderId);
      let name = src.name;
      if (targetFolderId === src.folderId) {
        name = copyName(src.name, taken, false);
      } else if (taken.has(src.name)) {
        throw conflictError("目标位置已有同名项，没有覆盖。换个目标文件夹再试。");
      }
      const row = await insertFileCopy(db, src, targetFolderId, name, false);
      if (src.trashedAt !== null && args.targetFolderId === undefined) {
        // 兼容旧调用：未指定目标时回收站文件的副本仍留在回收站。
        await db
          .update(schema.files)
          .set({ trashedAt: src.trashedAt })
          .where(eq(schema.files.id, row.id));
        row.trashedAt = src.trashedAt;
      }
      ctx.invalidateQueries();
      // 副本不带源文件的单独设置，默认跟随目标文件夹。
      return { file: toFileDto(actx, row) };
    },
  }),

  initUpload: defineAction({
    description:
      "开始或续传一个分片上传：同名+同大小的已传完文件直接返回 skipped（去重自动跳过）；同名同大小的未传完上传返回已收到的分片序号供断点续传。单文件界面上限 2 GB，分片 8 MiB。",
    request: z.object({
      name: nameField,
      size: z.number().int().min(0).max(MAX_FILE_SIZE),
      mime: z.string().max(200).default("application/octet-stream"),
      folderId: z.number().int().positive().nullable(),
    }),
    response: z.object({
      status: z.enum(["ok", "skipped"]),
      fileId: z.number().nullable(),
      existingChunks: z.array(z.number()),
      chunkSize: z.number(),
      reason: z.string().nullable(),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      await assertFolderUsable(db, args.folderId);
      assertFolderAccess(actx, args.folderId, "write", "目标文件夹");
      const sameNameSize = await db
        .select()
        .from(schema.files)
        .where(and(eq(schema.files.name, args.name), eq(schema.files.size, args.size)));
      // 去重只认协作者看得见的同名文件：被关闭的同名文件不挡上传，也不泄露存在。
      const readyDup = sameNameSize.find(
        (f) =>
          f.status === "ready" &&
          f.trashedAt === null &&
          levelVisible(actx, fileAccess(actx, f).level),
      );
      if (readyDup) {
        return {
          status: "skipped" as const,
          fileId: null,
          existingChunks: [],
          chunkSize: CHUNK_SIZE,
          reason: `已有同名同大小文件（${args.name}），自动跳过`,
        };
      }
      const resume = sameNameSize.find(
        (f) =>
          f.status === "uploading" &&
          f.folderId === args.folderId &&
          canWriteLevel(actx, fileAccess(actx, f).level),
      );
      if (resume) {
        const existing = await db
          .select({ idx: schema.chunks.idx })
          .from(schema.chunks)
          .where(eq(schema.chunks.fileId, resume.id));
        return {
          status: "ok" as const,
          fileId: resume.id,
          existingChunks: existing.map((c) => c.idx).sort((a, b) => a - b),
          chunkSize: CHUNK_SIZE,
          reason: null,
        };
      }
      const [row] = await db
        .insert(schema.files)
        .values({
          name: args.name,
          folderId: args.folderId,
          size: args.size,
          mime: args.mime || "application/octet-stream",
          chunkCount: chunkCountFor(args.size),
          status: "uploading",
        })
        .returning();
      if (!row) throw new Error("创建上传任务失败。");
      ctx.invalidateQueries();
      return {
        status: "ok" as const,
        fileId: row.id,
        existingChunks: [],
        chunkSize: CHUNK_SIZE,
        reason: null,
      };
    },
  }),

  uploadChunk: defineAction({
    description: "上传一个 8 MiB 分片（base64），服务端校验大小与 SHA-256 后落盘；重复传同一分片会覆盖。",
    request: z.object({
      fileId: z.number().int().positive(),
      idx: z.number().int().min(0).max(255),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      dataBase64: z.string().max(MAX_B64),
    }),
    response: z.object({ ok: z.boolean(), receivedChunks: z.number() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status !== "uploading") throw new Error("这个文件已传完或已清理，不能再传分片。");
      if (args.idx >= file.chunkCount) throw new Error("分片序号超出文件分片总数。");
      const bytes = b64ToBytes(args.dataBase64);
      const expected = expectedChunkSize(file, args.idx);
      if (bytes.length !== expected) {
        throw new Error(`分片大小不符：期望 ${expected} 字节，收到 ${bytes.length} 字节。`);
      }
      const hash = await sha256Hex(bytes);
      if (hash !== args.sha256) throw new Error("分片 SHA-256 校验不通过，请重传这一片。");
      const blobId = await storeChunkBytes(db, bytes, hash);
      await db
        .delete(schema.chunks)
        .where(and(eq(schema.chunks.fileId, file.id), eq(schema.chunks.idx, args.idx)));
      await db.insert(schema.chunks).values({
        fileId: file.id,
        idx: args.idx,
        blobId,
        size: bytes.length,
        sha256: hash,
      });
      const received = await db
        .select({ idx: schema.chunks.idx })
        .from(schema.chunks)
        .where(eq(schema.chunks.fileId, file.id));
      return { ok: true, receivedChunks: received.length };
    },
  }),

  completeUpload: defineAction({
    description: "分片全部传完后调用：核对分片数量与总大小，标记文件可用。",
    request: z.object({ fileId: z.number().int().positive() }),
    response: z.object({ file: fileDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status === "ready") return { file: toFileDto(actx, file) };
      const chunkRows = await db
        .select()
        .from(schema.chunks)
        .where(eq(schema.chunks.fileId, file.id))
        .orderBy(asc(schema.chunks.idx));
      if (chunkRows.length !== file.chunkCount) {
        throw new Error(`分片不齐：应有 ${file.chunkCount} 片，实际 ${chunkRows.length} 片。`);
      }
      let total = 0;
      for (const c of chunkRows) {
        if (c.size !== expectedChunkSize(file, c.idx)) {
          throw new Error(`分片 ${c.idx + 1} 大小不符，无法完成上传。`);
        }
        total += c.size;
      }
      if (total !== file.size) throw new Error("分片总大小与文件大小不符，无法完成上传。");
      const [row] = await db
        .update(schema.files)
        .set({ status: "ready", updatedAt: new Date() })
        .where(eq(schema.files.id, file.id))
        .returning();
      if (!row) throw new Error("完成上传失败。");
      ctx.invalidateQueries();
      return { file: toFileDto(actx, row) };
    },
  }),

  abortUpload: defineAction({
    description: "放弃一个未传完的上传，清理其已传分片与记录。",
    request: z.object({ fileId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status !== "uploading") throw new Error("文件已传完，不能按放弃上传清理；请移入回收站。");
      await purgeFiles(ctx, [file.id]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  directUpload: defineAction({
    description:
      "小文件（≤8 MiB）直传，一次传完；同名+同大小已存在时返回 skipped 自动跳过。失败时客户端自动改走分片上传。",
    request: z.object({
      name: nameField,
      size: z.number().int().min(0).max(CHUNK_SIZE),
      mime: z.string().max(200).default("application/octet-stream"),
      folderId: z.number().int().positive().nullable(),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      dataBase64: z.string().max(MAX_B64),
    }),
    response: z.object({
      status: z.enum(["ok", "skipped"]),
      fileId: z.number().nullable(),
      reason: z.string().nullable(),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      await assertFolderUsable(db, args.folderId);
      assertFolderAccess(actx, args.folderId, "write", "目标文件夹");
      const sameNameSize = await db
        .select()
        .from(schema.files)
        .where(and(eq(schema.files.name, args.name), eq(schema.files.size, args.size)));
      if (
        sameNameSize.some(
          (f) =>
            f.status === "ready" &&
            f.trashedAt === null &&
            levelVisible(actx, fileAccess(actx, f).level),
        )
      ) {
        return {
          status: "skipped" as const,
          fileId: null,
          reason: `已有同名同大小文件（${args.name}），自动跳过`,
        };
      }
      const bytes = b64ToBytes(args.dataBase64);
      if (bytes.length !== args.size) {
        throw new Error(`文件大小不符：声明 ${args.size} 字节，收到 ${bytes.length} 字节。`);
      }
      const hash = await sha256Hex(bytes);
      if (hash !== args.sha256) throw new Error("文件 SHA-256 校验不通过，请重试。");
      const [row] = await db
        .insert(schema.files)
        .values({
          name: args.name,
          folderId: args.folderId,
          size: args.size,
          mime: args.mime || "application/octet-stream",
          chunkCount: 1,
          status: "uploading",
        })
        .returning();
      if (!row) throw new Error("创建文件记录失败。");
      try {
        const blobId = await storeChunkBytes(db, bytes, hash);
        await db.insert(schema.chunks).values({
          fileId: row.id,
          idx: 0,
          blobId,
          size: bytes.length,
          sha256: hash,
        });
        await db
          .update(schema.files)
          .set({ status: "ready", updatedAt: new Date() })
          .where(eq(schema.files.id, row.id));
      } catch (err) {
        await purgeFiles(ctx, [row.id]).catch(() => undefined);
        throw err;
      }
      ctx.invalidateQueries();
      return { status: "ok" as const, fileId: row.id, reason: null };
    },
  }),

  getFileMeta: defineAction({
    description: "取文件元数据与每个分片的大小/SHA-256，供下载时按序拼回并逐片校验完整性。",
    request: z.object({ fileId: z.number().int().positive() }),
    response: z.object({
      file: fileDto,
      chunks: z.array(z.object({ idx: z.number(), size: z.number(), sha256: z.string() })),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready") throw new Error("文件还没传完。");
      const chunkRows = await db
        .select()
        .from(schema.chunks)
        .where(eq(schema.chunks.fileId, file.id))
        .orderBy(asc(schema.chunks.idx));
      return {
        file: toFileDto(actx, file),
        chunks: chunkRows.map((c) => ({ idx: c.idx, size: c.size, sha256: c.sha256 })),
      };
    },
  }),

  downloadChunk: defineAction({
    description:
      "按序号下载一个分片的子范围（base64）：可选 offset/length 指定片内偏移与长度，单次返回原始字节不超过 4 MiB（不传 length 也按 4 MiB 封顶，8 MiB 分片须分两次取），服务端先对整片校验 SHA-256 再切子范围返回；size/length 为本次返回字节数，chunkSize 为整片大小，sha256 为整片哈希，逐段拼回即完整分片。",
    request: z.object({
      fileId: z.number().int().positive(),
      idx: z.number().int().min(0).max(255),
      offset: z.number().int().min(0).max(CHUNK_SIZE).optional(),
      length: z.number().int().min(1).max(DOWNLOAD_RANGE_MAX).optional(),
    }),
    response: z.object({
      idx: z.number(),
      size: z.number(),
      offset: z.number(),
      length: z.number(),
      chunkSize: z.number(),
      sha256: z.string(),
      dataBase64: z.string(),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready") throw new Error("文件还没传完。");
      const [chunk] = await db
        .select()
        .from(schema.chunks)
        .where(and(eq(schema.chunks.fileId, file.id), eq(schema.chunks.idx, args.idx)))
        .limit(1);
      if (!chunk) throw new Error(`分片 ${args.idx + 1} 不存在，文件不完整。`);
      const offset = args.offset ?? 0;
      if (offset > chunk.size) {
        throw new Error(`分片 ${args.idx + 1} 子范围偏移超出分片大小。`);
      }
      const bytes = await fetchChunkBytes(ctx, chunk);
      const hash = await sha256Hex(bytes);
      if (hash !== chunk.sha256) {
        throw new Error(`分片 ${args.idx + 1} 完整性校验失败，存储内容已损坏。`);
      }
      // 单次返回封顶 4 MiB：length 未传或传满都只切这么多，调用方按 offset 续取。
      const length = Math.min(args.length ?? DOWNLOAD_RANGE_MAX, DOWNLOAD_RANGE_MAX, chunk.size - offset);
      const part = bytes.subarray(offset, offset + length);
      return {
        idx: chunk.idx,
        size: part.length,
        offset,
        length: part.length,
        chunkSize: chunk.size,
        sha256: chunk.sha256,
        dataBase64: bytesToB64(part),
      };
    },
  }),

  getBlobUrl: defineAction({
    description: "预览地址：分片存 DB 无直达 URL，恒返回 null，客户端用 downloadChunk 拼回后内嵌预览图片/PDF。",
    request: z.object({ fileId: z.number().int().positive() }),
    response: z.object({ url: z.string().nullable(), mime: z.string() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready") throw new Error("文件还没传完。");
      return { url: null, mime: file.mime };
    },
  }),

  getFileText: defineAction({
    description:
      "助手分页读文本文件：按文件 id 与字符 offset/limit 读取，单次最多 20000 字符，UTF-8/GB18030 自动识别编码（GBK 小说不乱码）。返回 nextOffset 为 null 表示读完。",
    request: z.object({
      fileId: z.number().int().positive(),
      offset: z.number().int().min(0).default(0),
      limit: z.number().int().min(1).max(20000).default(20000),
    }),
    response: z.object({
      name: z.string(),
      text: z.string(),
      offset: z.number(),
      nextOffset: z.number().nullable(),
      totalChars: z.number(),
      encoding: z.string(),
      // 在线编辑用：打开预览时的修改时间（保存冲突判定基准）与当前能否写
      updatedAt: z.string(),
      canWrite: z.boolean(),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready") throw new Error("文件还没传完。");
      if (file.size > MAX_TEXT_BYTES) {
        throw new Error("文件超过 128 MiB，文本分页读取不支持，请先下载。");
      }
      const chunkRows = await db
        .select()
        .from(schema.chunks)
        .where(eq(schema.chunks.fileId, file.id))
        .orderBy(asc(schema.chunks.idx));
      if (chunkRows.length !== file.chunkCount) throw new Error("文件分片不齐，无法读取。");
      const bytes = new Uint8Array(file.size);
      let pos = 0;
      for (const chunk of chunkRows) {
        const part = await fetchChunkBytes(ctx, chunk);
        bytes.set(part, pos);
        pos += part.length;
      }
      const { text, encoding } = decodeText(bytes);
      const limit = Math.min(args.limit, 20000);
      const slice = text.slice(args.offset, args.offset + limit);
      const next = args.offset + slice.length;
      return {
        name: file.name,
        text: slice,
        offset: args.offset,
        nextOffset: next < text.length ? next : null,
        totalChars: text.length,
        encoding,
        updatedAt: file.updatedAt.toISOString(),
        canWrite: canWriteLevel(actx, fileAccess(actx, file).level),
      };
    },
  }),

  listDescendants: defineAction({
    description:
      "展开选中的文件与文件夹为全部已传完文件清单，路径以所选文件夹为根保留目录结构，并返回目录清单（含空文件夹）与总大小，供打包 ZIP 下载（客户端据总大小拦截超 512 MB）与完整性检查。",
    request: z.object({
      fileIds: z.array(z.number().int().positive()).max(1000),
      folderIds: z.array(z.number().int().positive()).max(1000),
    }),
    response: z.object({
      files: z.array(fileDto),
      directories: z.array(z.string()),
      totalSize: z.number(),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const roots = new Set(args.folderIds);
      const folderScope = descendantIds(folders, args.folderIds);
      // 打包相对路径：从最外层被选中的文件夹起算（选了父文件夹时子文件夹
      // 保持原位，不另起一根）；对协作者关闭的祖先名打码为「…」不泄露。
      const relativeFolderPath = (folderId: number): string => {
        const chain: FolderRow[] = [];
        let cur: FolderRow | undefined = actx.byId.get(folderId);
        const guard = new Set<number>();
        while (cur && !guard.has(cur.id)) {
          guard.add(cur.id);
          chain.unshift(cur);
          cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
        }
        // chain 自根向叶排列，第一个被选中的即最外层被选根
        let start = chain.findIndex((f) => roots.has(f.id));
        if (start < 0) start = 0;
        return chain
          .slice(start)
          .map((f) => (levelVisible(actx, folderAccess(actx, f.id).level) ? f.name : "…"))
          .join("/");
      };
      const rows = await db
        .select()
        .from(schema.files)
        .where(and(eq(schema.files.status, "ready"), isNull(schema.files.trashedAt)))
        .orderBy(asc(schema.files.name));
      const wanted = new Set(args.fileIds);
      const result: z.infer<typeof fileDto>[] = [];
      let totalSize = 0;
      for (const f of rows) {
        if (f.folderId !== null && scope.has(f.folderId)) continue;
        // 对协作者关闭的文件不进打包/完整性清单；单独开放的照常包含。
        if (!levelVisible(actx, fileAccess(actx, f).level)) continue;
        if (wanted.has(f.id)) {
          result.push(toFileDto(actx, f, safeZipPath(f.name, `file-${f.id}`)));
          totalSize += f.size;
        } else if (f.folderId !== null && folderScope.has(f.folderId)) {
          result.push(
            toFileDto(
              actx,
              f,
              safeZipPath(`${relativeFolderPath(f.folderId)}/${f.name}`, `file-${f.id}`),
            ),
          );
          totalSize += f.size;
        }
      }
      result.sort((a, b) => ((a.path ?? a.name) < (b.path ?? b.name) ? -1 : 1));
      // 目录清单（含空文件夹）：只列当前调用者可见的文件夹，
      // 关闭的空文件夹不列，免得泄露名字；关闭文件夹里单独开放的文件
      // 路径中已打码，解压时目录会随文件路径自动建出。
      const directories = [
        ...new Set(
          [...folderScope]
            .filter((id) => !scope.has(id))
            .filter((id) => levelVisible(actx, folderAccess(actx, id).level))
            .map((id) => safeZipPath(relativeFolderPath(id), `folder-${id}`)),
        ),
      ].sort();
      return { files: result, directories, totalSize };
    },
  }),

  integrityCheck: defineAction({
    description: "逐片校验一个文件的完整性（大小 + SHA-256），报告是否完好与失败原因。",
    request: z.object({ fileId: z.number().int().positive() }),
    response: z.object({
      fileId: z.number(),
      name: z.string(),
      ok: z.boolean(),
      checkedChunks: z.number(),
      totalChunks: z.number(),
      detail: z.string(),
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      const base = { fileId: file.id, name: file.name, totalChunks: file.chunkCount };
      if (file.status !== "ready") {
        return { ...base, ok: false, checkedChunks: 0, detail: "文件还没传完" };
      }
      const chunkRows = await db
        .select()
        .from(schema.chunks)
        .where(eq(schema.chunks.fileId, file.id))
        .orderBy(asc(schema.chunks.idx));
      if (chunkRows.length !== file.chunkCount) {
        return {
          ...base,
          ok: false,
          checkedChunks: chunkRows.length,
          detail: `分片缺失：应有 ${file.chunkCount} 片，实际 ${chunkRows.length} 片`,
        };
      }
      let checked = 0;
      for (const chunk of chunkRows) {
        try {
          const bytes = await fetchChunkBytes(ctx, chunk);
          const hash = await sha256Hex(bytes);
          if (hash !== chunk.sha256) {
            return { ...base, ok: false, checkedChunks: checked, detail: `分片 ${chunk.idx + 1} SHA-256 不符` };
          }
          checked += 1;
        } catch (err) {
          return {
            ...base,
            ok: false,
            checkedChunks: checked,
            detail: err instanceof Error ? err.message : "校验出错",
          };
        }
      }
      return { ...base, ok: true, checkedChunks: checked, detail: "完好" };
    },
  }),

  capacity: defineAction({
    description:
      "容量面板数据：实测已用空间（按实际存储分片去重计算）、文件数、回收站占用、按类型占用（图片/音乐/视频/文档/压缩包/技能/其他，逻辑大小不含回收站，logicalBytes 为其合计）；总配额平台未公布，quotaKnown 为 false，不编数字。",
    request: z.object({}),
    response: z.object({
      usedBytes: z.number(),
      logicalBytes: z.number(),
      fileCount: z.number(),
      folderCount: z.number(),
      trashFileCount: z.number(),
      trashBytes: z.number(),
      uploadingCount: z.number(),
      quotaKnown: z.boolean(),
      maxFileSize: z.number(),
      chunkSize: z.number(),
      trashExpiredCount: z.number(),
      byType: z.array(
        z.object({
          category: z.enum([
            "image",
            "audio",
            "video",
            "doc",
            "archive",
            "skill",
            "other",
          ]),
          count: z.number(),
          bytes: z.number(),
        }),
      ),
      largestFiles: z.array(fileDto),
    }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const allFileRows = await db.select().from(schema.files);
      // 协作者的容量统计只算看得见的项，关闭的内容不从数字里泄露；主人看全部。
      const fileRows = allFileRows.filter((f) =>
        levelVisible(actx, fileAccess(actx, f).level),
      );
      const visibleFileIds = new Set(fileRows.map((f) => f.id));
      const chunkRows = await db.select().from(schema.chunks);
      const distinct = new Map<number, number>();
      for (const c of chunkRows) {
        if (!visibleFileIds.has(c.fileId)) continue;
        if (!distinct.has(c.blobId)) distinct.set(c.blobId, c.size);
      }
      const usedBytes = [...distinct.values()].reduce((a, b) => a + b, 0);
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const ready = fileRows.filter((f) => f.status === "ready");
      const inTrash = (f: FileRow) =>
        f.trashedAt !== null || (f.folderId !== null && scope.has(f.folderId));
      const trashFiles = ready.filter(inTrash);
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      // 过期数按「点清理真能清掉的」算：协作者只算自己有写权限的项。
      let trashExpiredCount = trashFiles.filter(
        (f) =>
          f.trashedAt !== null &&
          f.trashedAt.getTime() < cutoff &&
          canWriteLevel(actx, fileAccess(actx, f).level),
      ).length;
      for (const f of folders) {
        if (f.trashedAt === null || f.trashedAt.getTime() >= cutoff) continue;
        try {
          await assertFolderTreeWrite(ctx, actx, f.id);
          trashExpiredCount += 1;
        } catch {
          // 里面有只读/关闭的项，不算进协作者能清理的数
        }
      }
      const live = ready.filter((f) => !inTrash(f));
      const byTypeMap = new Map<FileCategory, { count: number; bytes: number }>();
      for (const f of live) {
        const cat = categoryOf(f.name, f.mime);
        const cur = byTypeMap.get(cat) ?? { count: 0, bytes: 0 };
        cur.count += 1;
        cur.bytes += f.size;
        byTypeMap.set(cat, cur);
      }
      const byType = (
        ["image", "audio", "video", "doc", "archive", "skill", "other"] as FileCategory[]
      ).map(
        (category) => ({
          category,
          count: byTypeMap.get(category)?.count ?? 0,
          bytes: byTypeMap.get(category)?.bytes ?? 0,
        }),
      );
      const largestFiles = [...live]
        .sort((a, b) => b.size - a.size)
        .slice(0, 10)
        .map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId)));
      return {
        usedBytes,
        // 与 byType 同口径：只算未删除文件（不含回收站），
        // 客户端百分比以此为分母，各类型合计约 100%。
        logicalBytes: live.reduce((a, f) => a + f.size, 0),
        fileCount: ready.filter((f) => !inTrash(f)).length,
        folderCount: folders.filter(
          (f) => !scope.has(f.id) && levelVisible(actx, folderAccess(actx, f.id).level),
        ).length,
        trashFileCount: trashFiles.length,
        trashBytes: trashFiles.reduce((a, f) => a + f.size, 0),
        uploadingCount: fileRows.filter((f) => f.status === "uploading").length,
        quotaKnown: false,
        maxFileSize: MAX_FILE_SIZE,
        chunkSize: CHUNK_SIZE,
        trashExpiredCount,
        byType,
        largestFiles,
      };
    },
  }),

  duplicates: defineAction({
    description: "列出同名+同大小的重复文件组（未删除、已传完），供存储空间页批量清理。",
    request: z.object({}),
    response: z.object({
      groups: z.array(
        z.object({ name: z.string(), size: z.number(), files: z.array(fileDto) }),
      ),
    }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const rows = await db
        .select()
        .from(schema.files)
        .where(and(eq(schema.files.status, "ready"), isNull(schema.files.trashedAt)))
        .orderBy(asc(schema.files.createdAt));
      const map = new Map<string, FileRow[]>();
      for (const f of rows) {
        if (f.folderId !== null && scope.has(f.folderId)) continue;
        if (!levelVisible(actx, fileAccess(actx, f).level)) continue;
        const key = `${f.name}\n${f.size}`;
        const arr = map.get(key) ?? [];
        arr.push(f);
        map.set(key, arr);
      }
      const groups = [...map.values()]
        .filter((arr) => arr.length > 1)
        .map((arr) => {
          const first = arr[0] as FileRow;
          return {
            name: first.name,
            size: first.size,
            files: arr.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId))),
          };
        });
      return { groups };
    },
  }),

  dedupeCleanup: defineAction({
    description: "批量清理重复文件：每组同名+同大小保留最旧或最新一份，其余移入回收站（可恢复）。",
    request: z.object({ keep: z.enum(["oldest", "newest"]) }),
    response: z.object({ trashed: z.number(), groups: z.number() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      const folders = actx.folders;
      const scope = trashedFolderScope(folders);
      const rows = await db
        .select()
        .from(schema.files)
        .where(and(eq(schema.files.status, "ready"), isNull(schema.files.trashedAt)))
        .orderBy(asc(schema.files.createdAt), asc(schema.files.id));
      const map = new Map<string, FileRow[]>();
      for (const f of rows) {
        if (f.folderId !== null && scope.has(f.folderId)) continue;
        if (!levelVisible(actx, fileAccess(actx, f).level)) continue;
        const key = `${f.name}\n${f.size}`;
        const arr = map.get(key) ?? [];
        arr.push(f);
        map.set(key, arr);
      }
      const now = new Date();
      let trashed = 0;
      let groups = 0;
      for (const arr of map.values()) {
        if (arr.length < 2) continue;
        const keepRow = args.keep === "oldest" ? arr[0] : arr[arr.length - 1];
        let groupTrashed = 0;
        for (const f of arr) {
          if (keepRow && f.id === keepRow.id) continue;
          // 只读/关闭的副本协作者动不了，跳过留给主人。
          if (!canWriteLevel(actx, fileAccess(actx, f).level)) continue;
          await db.update(schema.files).set({ trashedAt: now }).where(eq(schema.files.id, f.id));
          trashed += 1;
          groupTrashed += 1;
        }
        if (groupTrashed > 0) groups += 1;
      }
      ctx.invalidateQueries();
      return { trashed, groups };
    },
  }),

  getAccessSettings: defineAction({
    description:
      "读取全局协作者权限开关当前状态（full 全读写/readonly 只读/off 关闭）、当前调用者能否修改、按全局开关能否写（根目录口径；单独设置的文件夹/文件以各自生效权限为准），以及是否有单独开放的文件夹/文件。",
    request: z.object({}),
    response: z.object({
      collaboratorAccess: z.enum(["full", "readonly", "off"]),
      canManage: z.boolean(),
      canWrite: z.boolean(),
      hasOpenOverrides: z.boolean(),
    }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db<typeof schema>();
      // 是否有单独开放（全读写/只读）的文件夹或文件：全局关闭时协作者靠它们进来。
      const openFiles = await db
        .select({ id: schema.files.id })
        .from(schema.files)
        .where(inArray(schema.files.collaboratorAccess, ["full", "readonly"]))
        .limit(1);
      const hasOpenOverrides =
        openFiles.length > 0 ||
        actx.folders.some(
          (f) => f.collaboratorAccess === "full" || f.collaboratorAccess === "readonly",
        );
      // 协作者能看当前状态（关闭时也看得到原因），但改不了开关。
      return {
        collaboratorAccess: actx.global,
        canManage: actx.isOwner,
        canWrite: canWriteLevel(actx, actx.global),
        hasOpenOverrides,
      };
    },
  }),

  setAccessSettings: defineAction({
    description:
      "主人设置全局协作者权限开关：full 全读写（按平台角色）、readonly 只读、off 关闭；未单独设置的文件夹/文件跟随它，单独设置优先于它。保存后立即生效。",
    request: z.object({
      collaboratorAccess: z.enum(["full", "readonly", "off"]),
    }),
    response: z.object({
      collaboratorAccess: z.enum(["full", "readonly", "off"]),
      canManage: z.boolean(),
      canWrite: z.boolean(),
      hasOpenOverrides: z.boolean(),
    }),
    async handler(ctx, args) {
      const viewer = ctx.viewer;
      // 只有已验证主人能改；协作者（含可编辑）与无身份调用者都不能改。
      if (!viewer?.isOwner) {
        throw forbiddenError("无权修改：协作者权限只能由主人设置。");
      }
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({
          id: 1,
          collaboratorAccess: args.collaboratorAccess,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.settings.id,
          set: { collaboratorAccess: args.collaboratorAccess, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      const folders = await allFolders(db);
      const openFiles = await db
        .select({ id: schema.files.id })
        .from(schema.files)
        .where(inArray(schema.files.collaboratorAccess, ["full", "readonly"]))
        .limit(1);
      return {
        collaboratorAccess: args.collaboratorAccess,
        canManage: true,
        canWrite: true,
        hasOpenOverrides:
          openFiles.length > 0 ||
          folders.some(
            (f) => f.collaboratorAccess === "full" || f.collaboratorAccess === "readonly",
          ),
      };
    },
  }),

  setItemAccess: defineAction({
    description:
      "主人给单个文件夹或文件单独设置协作者权限（fileId 与 folderId 二选一）：inherit 跟随上级（子文件夹跟随父文件夹、文件跟随所在文件夹、顶层跟随全局开关），full 全读写，readonly 只读，off 关闭（协作者看不到也打不开）；单独设置优先于父文件夹与全局开关，只有主人能改。",
    request: z.object({
      fileId: z.number().int().positive().nullable(),
      folderId: z.number().int().positive().nullable(),
      collaboratorAccess: z.enum(["inherit", "full", "readonly", "off"]),
    }),
    response: z.object({
      collaboratorAccess: z.enum(["inherit", "full", "readonly", "off"]),
      effectiveAccess: z.enum(["full", "readonly", "off"]),
      effectiveSource: z.enum(["self", "folder", "global"]),
    }),
    async handler(ctx, args) {
      // 只有已验证主人能改单独设置；协作者（含可编辑）与无身份调用者都不能改。
      if (!ctx.viewer?.isOwner) {
        throw forbiddenError("无权修改：文件夹与文件的协作者权限只能由主人设置。");
      }
      if ((args.fileId === null) === (args.folderId === null)) {
        throw new Error("没有指定要设置权限的文件或文件夹。");
      }
      const db = ctx.db<typeof schema>();
      const setting: AccessSetting = args.collaboratorAccess;
      const value: CollaboratorAccess | null = setting === "inherit" ? null : setting;
      if (args.fileId !== null) {
        await getFile(db, args.fileId);
        await db
          .update(schema.files)
          .set({ collaboratorAccess: value })
          .where(eq(schema.files.id, args.fileId));
      } else if (args.folderId !== null) {
        await getFolder(db, args.folderId);
        await db
          .update(schema.folders)
          .set({ collaboratorAccess: value })
          .where(eq(schema.folders.id, args.folderId));
      }
      ctx.invalidateQueries();
      // 改完重新算生效权限与来源，回给界面显示「当前生效」。
      const actx = await accessContext(ctx);
      const eff =
        args.fileId !== null
          ? fileAccess(actx, await getFile(db, args.fileId))
          : folderAccess(actx, args.folderId);
      return {
        collaboratorAccess: args.collaboratorAccess,
        effectiveAccess: eff.level,
        effectiveSource: eff.source,
      };
    },
  }),
} satisfies ActionsModule;
