// 下载保存到本机的两条路（平台判断以移动端优先；分享保存已按
// 主人令整套取消，不再有系统分享菜单入口）：
// 1) 桌面浏览器且支持 File System Access API（电脑版 Chrome/Edge
//    等）：点下载先弹「另存为」选位置和文件名，下载校验完再逐片
//    流式写入所选文件，不额外拼一份整块 Blob 占内存；用户取消
//    选择就不下载、不报错；调用失败（非取消）回落第 2 条直接下载
//    并给出可见提示，绝不能点了没反应。
// 2) 移动端（Android/iPhone/iPad 等移动 UA、iPadOS 桌面 UA 伪装、
//    或触屏为主输入）与无另存为的桌面浏览器：移动端一律不走
//    File System Access API——手机 WebView/浏览器里
//    showSaveFilePicker 即使存在也可能调不起来、甚至以 AbortError
//    失败被误判成用户取消，点了没反应。点下载不弹确认卡，直接
//    逐片下载校验，完成后触发系统/浏览器默认下载（a[download]）；
//    主人手机实测媒体文件落 DCIM、其他文件落 Download，完成
//    提示按类型写明存储位置（见 App 的 downloadWhereHint）；
//    App 内无法确认落盘，不得声称已保存成功。
// 分片取回、校验、进度、暂停/取消不在这里，仍走 App 的下载引擎。

// showSaveFilePicker 的最小类型（DOM lib 未完整收录该 API）
export interface SaveWritableLike {
  write(data: BlobPart): Promise<void>;
  close(): Promise<void>;
  abort?(reason?: unknown): Promise<void>;
}
export interface SaveFileHandleLike {
  name: string;
  createWritable(): Promise<SaveWritableLike>;
}
type ShowSaveFilePicker = (options?: {
  suggestedName?: string;
}) => Promise<SaveFileHandleLike>;

function getShowSaveFilePicker(): ShowSaveFilePicker | null {
  if (typeof window === "undefined") return null;
  const fn = (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker;
  return typeof fn === "function" ? (fn as ShowSaveFilePicker) : null;
}

// 是否移动端（手机/平板）：移动 UA 优先，其次 userAgentData.mobile，
// 再认 iPadOS 的桌面 UA 伪装（Macintosh + 多点触控），最后看主输入
// 是否触屏（粗指针 + 无悬停 + 有触控点）。带触摸屏的桌面笔记本
// 主指针仍是细指针/可悬停，不会被误判成移动端，另存为照常可用。
export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (
    /Android|iPhone|iPad|iPod|Windows Phone|webOS|BlackBerry|Opera Mini|IEMobile|Mobile|Mobi/i.test(
      ua,
    )
  ) {
    return true;
  }
  const uaData = (
    navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  ).userAgentData;
  if (uaData?.mobile === true) return true;
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  if (
    navigator.maxTouchPoints > 0 &&
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  ) {
    try {
      if (
        window.matchMedia("(pointer: coarse)").matches &&
        window.matchMedia("(hover: none)").matches
      ) {
        return true;
      }
    } catch {
      // matchMedia 不可用时只靠 UA 判断，不影响桌面路径
    }
  }
  return false;
}

// 只有桌面浏览器才弹「另存为」：移动端即使暴露了
// showSaveFilePicker 也不用它（见文件头说明）。
export function shouldUseSaveFilePicker(): boolean {
  return !isMobileDevice() && getShowSaveFilePicker() !== null;
}

export function isAbortError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: unknown }).name === "AbortError"
  );
}

export type PickSaveResult =
  | { kind: "picked"; handle: SaveFileHandleLike }
  | { kind: "cancelled" }
  | { kind: "unsupported" }
  | { kind: "failed"; error: unknown };

// 弹「另存为」选保存位置（仅桌面浏览器）。必须在用户点按的当下
// 调用（瞬时激活），所以下载开始前就选好，句柄留到下载校验完再
// 写入；只传 suggestedName，不传 types，避免 mime 与扩展名对不上
// 时选择器直接抛错。移动端在这里再拦一道：直接返回 unsupported，
// 绝不调用 showSaveFilePicker，调用方直接下载走默认下载。
// 用户取消（AbortError）单独返回，调用方静默不下载、不报错；
// 其他失败（如沙箱 iframe 拦截）返回 failed，调用方必须回落
// 直接下载并给出可见提示，不能点了没反应。
export async function pickSaveFile(suggestedName: string): Promise<PickSaveResult> {
  if (isMobileDevice()) return { kind: "unsupported" };
  const picker = getShowSaveFilePicker();
  if (!picker) return { kind: "unsupported" };
  try {
    const handle = await picker({
      suggestedName: suggestedName.replace(/[/\\]/g, "_") || "file",
    });
    return { kind: "picked", handle };
  } catch (err) {
    if (isAbortError(err)) return { kind: "cancelled" };
    return { kind: "failed", error: err };
  }
}

// 把已下载校验好的分片逐片写入所选文件：每片单独 write，
// 不先拼整块 Blob，大文件不额外多占一份内存。
// createWritable 到这一刻才调用：下载失败/取消时所选的已有文件
// 不会被截断；写入中途失败 abort 丢弃临时副本，原文件保持原样。
export async function writePartsToHandle(
  handle: SaveFileHandleLike,
  parts: readonly BlobPart[],
): Promise<void> {
  const writable = await handle.createWritable();
  try {
    for (const part of parts) {
      await writable.write(part);
    }
    await writable.close();
  } catch (err) {
    try {
      await writable.abort?.(err);
    } catch {
      // abort 本身失败不掩盖原始写入错误
    }
    throw err;
  }
}

// ---------- 系统/浏览器默认下载 ----------
// parts 直接组 Blob（引用分片、不复制内容），a[download] 尝试触发
// 系统下载器/浏览器默认下载。调用方无法确认落盘、不得声称已
// 保存成功，只按类型提示存储位置（媒体 DCIM/相册、其他
// Download）。
export function defaultDownload(
  parts: readonly BlobPart[],
  name: string,
  mime: string,
): void {
  const url = URL.createObjectURL(new Blob(parts as BlobPart[], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
