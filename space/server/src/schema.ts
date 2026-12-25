// 文件系统空间 schema：文件夹 + 文件 + 8 MiB 分片。
// 分片字节存 blob_store.data（SQLite BLOB）：平台 ctx.blobs 没有服务端读接口，
// 助手分页读文本/完整性校验必须在服务端读回字节，所以分片落 DB。
// 复制文件共享 blob_store 行，彻底删除时按引用计数清理；
// 相同内容的分片（同 SHA-256+大小）也共享一行。

import { customType, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const byteBlob = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType() {
    return "blob";
  },
  toDriver(value: Uint8Array): Uint8Array {
    return value;
  },
  fromDriver(value: Uint8Array): Uint8Array {
    return value instanceof Uint8Array ? value : new Uint8Array(value as ArrayBuffer);
  },
});

export const folders = sqliteTable("folders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  parentId: integer("parent_id"),
  starred: integer("starred", { mode: "boolean" }).notNull().default(false),
  // 单独协作者权限：null=跟随父文件夹（顶层跟随全局开关），
  // full/readonly/off 为单独设置，优先于父文件夹与全局；只有主人能改。
  collaboratorAccess: text("collaborator_access", {
    enum: ["full", "readonly", "off"],
  }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
  trashedAt: integer("trashed_at", { mode: "timestamp_ms" }),
});

export const files = sqliteTable("files", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  folderId: integer("folder_id"),
  size: integer("size").notNull(),
  mime: text("mime").notNull().default("application/octet-stream"),
  chunkCount: integer("chunk_count").notNull(),
  // uploading = 分片未传完（可断点续传）；ready = 完整可用
  status: text("status", { enum: ["uploading", "ready"] })
    .notNull()
    .default("uploading"),
  starred: integer("starred", { mode: "boolean" }).notNull().default(false),
  // 文件备注（主人/可写协作者在详情里编辑，≤500 字）：列表/网格显示，
  // 搜索同时匹配文件名与备注；空字符串=无备注。备注随文件走，复制时带上。
  note: text("note").notNull().default(""),
  // 单独协作者权限：null=跟随所在文件夹（根目录文件跟随全局开关），
  // full/readonly/off 为单独设置，优先于文件夹与全局；只有主人能改。
  collaboratorAccess: text("collaborator_access", {
    enum: ["full", "readonly", "off"],
  }),
  // 最近使用排序依据：预览/下载时更新；为空时按 updatedAt
  lastOpenedAt: integer("last_opened_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  trashedAt: integer("trashed_at", { mode: "timestamp_ms" }),
});

export const blobStore = sqliteTable(
  "blob_store",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    data: byteBlob("data").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("blob_store_sha_size").on(table.sha256, table.size)],
);

// 单行权限设置（id 恒为 1）：主人可开关协作者全读写/只读/关闭。
// 无行时按默认「readonly」（只读）处理；主人已保存的设置原样保留。
export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  collaboratorAccess: text("collaborator_access", {
    enum: ["full", "readonly", "off"],
  })
    .notNull()
    .default("readonly"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

export const chunks = sqliteTable(
  "chunks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    fileId: integer("file_id").notNull(),
    idx: integer("idx").notNull(),
    blobId: integer("blob_id").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
  },
  (table) => [uniqueIndex("chunks_file_idx").on(table.fileId, table.idx)],
);
