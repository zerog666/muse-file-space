// 零依赖 ZIP 打包（store 模式，不压缩）：文件夹/多文件打包下载用。
// 文件名 UTF-8 标志位，保证中文文件名在各解压工具里不乱码。
// 条目数据可传分片数组（下载的 8 MiB 分片直接拼，不再复制成一整块），
// 目录条目（空文件夹）用 directory: true，保留完整目录结构。

// Slicing-by-8 CRC32：512 MB 打包时逐字节算 CRC 太慢，8 字节一轮快数倍。
const CRC_TABLES = (() => {
  const tables: Uint32Array[] = [new Uint32Array(256)];
  const base = tables[0] as Uint32Array;
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    base[n] = c >>> 0;
  }
  for (let t = 1; t < 8; t += 1) {
    const prev = tables[t - 1] as Uint32Array;
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      table[n] = ((prev[n] as number) >>> 8) ^ (base[(prev[n] as number) & 0xff] as number);
    }
    tables.push(table);
  }
  return tables;
})();

function crc32Update(crc: number, data: Uint8Array): number {
  const t0 = CRC_TABLES[0] as Uint32Array;
  const t1 = CRC_TABLES[1] as Uint32Array;
  const t2 = CRC_TABLES[2] as Uint32Array;
  const t3 = CRC_TABLES[3] as Uint32Array;
  const t4 = CRC_TABLES[4] as Uint32Array;
  const t5 = CRC_TABLES[5] as Uint32Array;
  const t6 = CRC_TABLES[6] as Uint32Array;
  const t7 = CRC_TABLES[7] as Uint32Array;
  let i = 0;
  const end8 = data.length - 7;
  for (; i < end8; i += 8) {
    const word =
      ((data[i] as number) |
        ((data[i + 1] as number) << 8) |
        ((data[i + 2] as number) << 16) |
        ((data[i + 3] as number) << 24)) >>>
      0;
    const x = (crc ^ word) >>> 0;
    crc =
      ((t7[x & 0xff] as number) ^
        (t6[(x >>> 8) & 0xff] as number) ^
        (t5[(x >>> 16) & 0xff] as number) ^
        (t4[x >>> 24] as number) ^
        (t3[data[i + 4] as number] as number) ^
        (t2[data[i + 5] as number] as number) ^
        (t1[data[i + 6] as number] as number) ^
        (t0[data[i + 7] as number] as number)) >>>
      0;
  }
  for (; i < data.length; i += 1) {
    crc = ((t0[(crc ^ (data[i] as number)) & 0xff] as number) ^ (crc >>> 8)) >>> 0;
  }
  return crc;
}

export function crc32(data: Uint8Array | Uint8Array[]): number {
  let crc = 0xffffffff;
  if (Array.isArray(data)) {
    for (const part of data) crc = crc32Update(crc, part);
  } else {
    crc = crc32Update(crc, data);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  path: string;
  /** 文件内容：整块或下载分片数组；目录条目传空数组并置 directory。 */
  data: Uint8Array | Uint8Array[];
  directory?: boolean;
}

function dosDateTime(d: Date): { time: number; date: number } {
  const time =
    ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
  const date =
    (((Math.max(1980, d.getFullYear()) - 1980) & 0x7f) << 9) |
    (((d.getMonth() + 1) & 0xf) << 5) |
    (d.getDate() & 0x1f);
  return { time, date };
}

// 条目路径净化：去掉空段、. 与 .. 段（反斜杠按分隔符），防解压穿越。
export function safeZipEntryPath(path: string): string {
  const parts = path
    .split(/[\\/]+/)
    .map((part) => part.trim())
    .filter((part) => part !== "" && part !== "." && part !== "..");
  return parts.length > 0 ? parts.join("/") : "file";
}

// 返回 ZIP 的组成分片（本地头/文件名/文件分片/中央目录…）而非整块
// Blob：写所选文件时逐片流式写入、分享/默认下载时直接组 File/Blob，
// 都不额外复制一份内容。
export function buildZipParts(entries: ZipEntry[]): BlobPart[] {
  const encoder = new TextEncoder();
  const { time, date } = dosDateTime(new Date());
  const parts: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;

  for (const entry of entries) {
    const isDir = entry.directory === true;
    const cleanPath = safeZipEntryPath(entry.path);
    const nameBytes = encoder.encode(isDir ? `${cleanPath}/` : cleanPath);
    const chunks = isDir ? [] : Array.isArray(entry.data) ? entry.data : [entry.data];
    const size = chunks.reduce((sum, c) => sum + c.length, 0);
    const crc = isDir ? 0 : crc32(chunks);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0x0800, true); // UTF-8 filename flag
    local.setUint16(8, 0, true); // store
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    parts.push(local.buffer, nameBytes as BlobPart, ...(chunks as BlobPart[]));

    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, (3 << 8) | 20, true); // version made by: Unix
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, time, true);
    cen.setUint16(14, date, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, size, true);
    cen.setUint32(24, size, true);
    cen.setUint16(28, nameBytes.length, true);
    // 外部属性：目录 040755 + DOS 目录位，文件 0100644
    cen.setUint32(38, isDir ? (0o40755 << 16) | 0x10 : 0o100644 << 16, true);
    cen.setUint32(42, offset, true);
    central.push(cen.buffer, nameBytes as BlobPart);

    offset += 30 + nameBytes.length + size;
  }

  const centralSize = central.reduce(
    (sum, p) => sum + (p instanceof ArrayBuffer ? p.byteLength : (p as Uint8Array).length),
    0,
  );
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return [...parts, ...central, end.buffer];
}

export function buildZip(entries: ZipEntry[]): Blob {
  return new Blob(buildZipParts(entries), { type: "application/zip" });
}
