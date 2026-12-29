// 下载保存到本机的三条路（平台判断以移动端优先）：
// 1) 桌面浏览器且支持 File System Access API（电脑版 Chrome/Edge
//    等）：点下载先弹「另存为」选位置和文件名，下载校验完再逐片
//    流式写入所选文件，不额外拼一份整块 Blob 占内存；用户取消
//    选择就不下载、不报错；调用失败（非取消）回落直接下载
//    并给出可见提示，绝不能点了没反应。
// 2) 移动端（Android/iPhone/iPad 等移动 UA、iPadOS 桌面 UA 伪装、
//    或触屏为主输入）：一律不走 File System Access API——手机
//    WebView/浏览器里 showSaveFilePicker 即使存在也可能调不
//    起来、甚至以 AbortError 失败被误判成用户取消，点了没反应。
//    点下载不弹确认卡，直接逐片下载校验，完成后按宿主分流
//    （见 mobileDownloadHost）：
//    - 手机浏览器（主人 2026-12-29 令去掉选择那一步）：不先试
//      分享、不弹「下载完成/分享保存/尝试直接下载」保存卡，
//      直接走第 3 条 a[download]，由浏览器自己弹「选择下载
//      位置」（勾了不再显示就直接落盘）；
//    - App 内嵌 WebView（不分主人/协作者）：统一走系统分享
//      保存（navigator.share 带 files）：主人 2026-12-28 实测
//      各家空间 App 内手机直达 a[download] 导出不稳定（系统
//      提示「导出失败」、文件没落盘），分享保存此前实测能
//      落盘。2026-12-29 主人协作者入口实测 txt 分享不支持后
//      回落直达同样没落盘，故分享被文件类型拒绝时不再自动
//      回落直达，改换能分享的包装依次再试：改 MIME 为
//      application/octet-stream 分享原文件名、不行打包 ZIP
//      分享；webp 先转 PNG 分享、不行 ZIP 包装原图（见 App
//      的 deliverDownload 分享链）。分享接口根本不存在、或
//      包装全被拒、或下载耗时久手势过期时，由 App 出保存卡
//      让用户选重试分享/尝试直接下载/复制内容等，绝不自动
//      直达后谎报已下载；
//    - 宿主判断不准：先试分享，分享失败自动回落第 3 条直接
//      下载、不弹保存卡，免得浏览器被误判时多一步选择。
// 3) 无另存为的桌面浏览器与移动端分享回落：触发系统/浏览器
//    默认下载（a[download]），完成提示按类型写明存储位置
//    （见 App 的 downloadWhereHint）；App 内无法确认落盘，
//    不得声称已保存成功。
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

// 移动端宿主分类，决定下载完成走浏览器直达还是 App 内分享保存：
// - "browser"：有明确浏览器证据（浏览器 UA 标记、userAgentData
//   品牌是 Chrome/Edge 等真浏览器、iOS Safari 的 Version+Safari、
//   Android Chrome 的 Chrome+Mobile Safari 且无 wv 标记等）。
//   这类环境 a[download] 能被浏览器下载器接住，直接下载即可，
//   不先试分享、不弹保存卡（主人 2026-12-29 令）。
// - "webview"：有明确 App 内嵌证据（Android WebView 的 "; wv)"
//   标记、userAgentData 品牌 Android WebView、ReactNativeWebView
//   桥、iOS WKWebView 无 Safari 标记、已知 App 内嵌 UA 等）。
//   这类环境直达下载导出不稳定，保持分享保存优先、失败出卡重试。
// - "unknown"：两边证据都不明确。调用方先试分享，失败自动直达、
//   不弹卡，浏览器被误判时也不多一步选择。
// 自定义标签页（Chrome Custom Tab / SFSafariViewController）的
// UA 与真浏览器一致、下载也走浏览器下载器，归 browser 正合适。
export type MobileDownloadHost = "browser" | "webview" | "unknown";

export function classifyMobileDownloadHost(
  ua: string,
  brands: readonly string[] = [],
  hasReactNativeWebView = false,
): MobileDownloadHost {
  const brandText = brands.join(" ");
  // 强 WebView 证据优先：带这些标记时 UA 里即使有 Chrome/Safari
  // 字样也只是 WebView 内核版本，不是真浏览器。
  if (hasReactNativeWebView) return "webview";
  if (/Android WebView|WebView/i.test(brandText)) return "webview";
  if (/; wv[;)]/i.test(ua)) return "webview";
  if (
    /MicroMessenger|FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|musical_ly/i.test(
      ua,
    )
  ) {
    return "webview";
  }
  // App 自带 UA 标记（浏览器 UA 不会出现应用名）
  if (/\bMuse\b/i.test(ua)) return "webview";

  // 强浏览器证据：userAgentData 真浏览器品牌（Chromium 单独出现
  // 不算，Android WebView 品牌里也带 Chromium）。
  if (
    /Google Chrome|Microsoft Edge|Samsung Internet|Opera|Brave|Vivaldi|Yandex/i.test(
      brandText,
    )
  ) {
    return "browser";
  }
  // 各家移动浏览器 UA 标记（含小米 MiuiBrowser、三星、QQ、UC、
  // 华为等 *Browser/ 通用标记，及 iOS 上的第三方浏览器壳）。
  if (
    /CriOS|FxiOS|EdgiOS|EdgA|OPiOS|OPR\/|Firefox\/|Focus\/|DuckDuckGo|YaBrowser|Vivaldi|XiaoMi|Browser\//i.test(
      ua,
    )
  ) {
    return "browser";
  }
  // Android Chrome/Chromium 浏览器：Chrome 内核 + Mobile Safari
  // 且已排除 wv 标记；平板版无 Mobile 字样，同理认 Safari 收尾。
  if (/Android/i.test(ua) && /Chrome\/[\d.]+/i.test(ua) && /Safari\//i.test(ua)) {
    return "browser";
  }
  // iOS/iPadOS Safari：Version + Safari 双标记（WKWebView 两者
  // 都没有；带 Safari 无 Version 的多是内嵌页伪装，不认）。
  if (/Version\/[\d.]+/i.test(ua) && /Safari\//i.test(ua)) {
    return "browser";
  }

  // iOS/iPadOS 设备 + AppleWebKit 但无 Safari/浏览器标记：
  // WKWebView 内嵌页的典型 UA。
  if (/iPhone|iPad|iPod/i.test(ua) && /AppleWebKit/i.test(ua)) {
    return "webview";
  }
  // 其余（Android 裁剪过 UA、无标记等）证据不足，归 unknown：
  // 先试分享、失败自动直达不弹卡（见文件头说明）。
  return "unknown";
}

export function mobileDownloadHost(): MobileDownloadHost {
  if (typeof navigator === "undefined") return "unknown";
  const uaData = (
    navigator as Navigator & {
      userAgentData?: { brands?: { brand?: string }[] };
    }
  ).userAgentData;
  const brands = (uaData?.brands ?? [])
    .map((b) => b.brand ?? "")
    .filter((b) => b.length > 0);
  const rnBridge =
    typeof window !== "undefined"
      ? (window as Window & { ReactNativeWebView?: unknown }).ReactNativeWebView
      : undefined;
  const hasReactNativeWebView =
    typeof rnBridge === "object" && rnBridge !== null;
  return classifyMobileDownloadHost(
    navigator.userAgent || "",
    brands,
    hasReactNativeWebView,
  );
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
// 绝不调用 showSaveFilePicker，调用方直接下载、完成走分享保存。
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

// ---------- 系统分享保存（移动端下载完成后的主路径） ----------
// parts 直接组 File（引用分片、不复制内容），navigator.share 带
// files 调系统分享菜单，由用户选保存到文件管理/相册/其他应用。
// 不用 canShare 作门槛：它对 exe 等类型常判否，作门槛会跳过本可
// 成功的分享（第三十二批教训）；只要环境有 share 就先试，成败
// 按结果分：
// - shared：用户已在分享菜单完成选择（App 内仍无法确认最终
//   落盘，文案不得声称已保存成功）；
// - cancelled：用户取消分享菜单（AbortError），调用方不回落
//   直接下载、只提示已取消保存；
// - unsupported：环境没有 navigator.share/File，换包装再分享
//   也没用，调用方出保存卡让用户选其他保存方式；
// - failed：其他失败（手势过期 NotAllowedError、文件类型不
//   支持 TypeError 等），error 原样带回，调用方按错误名决定
//   换包装再试（类型被拒）还是出保存卡重试（手势过期等）。
export type ShareSaveResult =
  | { kind: "shared" }
  | { kind: "cancelled" }
  | { kind: "unsupported" }
  | { kind: "failed"; error: unknown };

// 环境到底有没有分享接口：没有时换任何包装（octet-stream/
// ZIP/PNG）都分享不了，调用方直接出保存卡；有接口却对某个
// 文件返回 unsupported 时，那是该文件类型不能分享，调用方
// 应继续换包装再试，不能就此终止包装链。
export function hasShareSaveApi(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof File !== "undefined"
  );
}

export async function shareSaveFile(
  parts: readonly BlobPart[],
  name: string,
  mime: string,
): Promise<ShareSaveResult> {
  if (!hasShareSaveApi()) {
    return { kind: "unsupported" };
  }
  const file = new File(parts as BlobPart[], name.replace(/[/\\]/g, "_") || "file", {
    type: mime,
  });
  try {
    await navigator.share({ files: [file] });
    return { kind: "shared" };
  } catch (err) {
    if (isAbortError(err)) return { kind: "cancelled" };
    return { kind: "failed", error: err };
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

// 分享失败是不是「文件类型不被接受」：这类失败换包装（改
// octet-stream、打包 ZIP、webp 转 PNG）再分享还有机会；
// 手势过期（NotAllowedError）等其他失败换包装没用，要等用户
// 在保存卡上点一下、用新点按重试。
export function isShareTypeError(err: unknown): boolean {
  if (typeof err !== "object" || err === null || !("name" in err)) return false;
  const name = String((err as { name?: unknown }).name ?? "");
  return name === "TypeError" || name === "DataError" || name === "NotSupportedError";
}

// webp 等分享常被拒的图片转 PNG（App 内分享保存用）：解码后
// 画到 canvas 再导出 PNG Blob。动图只保留首帧。解码失败、
// 尺寸过大（防 canvas 内存爆掉）或环境不支持时返回 null，
// 调用方改走 ZIP 包装原图，绝不因此卡死下载。
export async function convertImageToPng(
  parts: readonly BlobPart[],
  mime: string,
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const blob = new Blob(parts as BlobPart[], { type: mime });
  let width = 0;
  let height = 0;
  let source: CanvasImageSource | null = null;
  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;
  try {
    if (typeof createImageBitmap === "function") {
      bitmap = await createImageBitmap(blob);
      width = bitmap.width;
      height = bitmap.height;
      source = bitmap;
    } else {
      objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("图片解码失败"));
        img.src = objectUrl as string;
      });
      width = img.naturalWidth;
      height = img.naturalHeight;
      source = img;
    }
    if (!source || width <= 0 || height <= 0 || width * height > 64_000_000) {
      return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return null;
    ctx2d.drawImage(source, 0, 0);
    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((png) => resolve(png), "image/png");
    });
  } catch {
    return null;
  } finally {
    bitmap?.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

// 保存卡备选：在新窗口打开文件内容（分享接口不存在时用）。
// App 可能把新窗口交给浏览器/系统查看器，用户在那边保存；
// 打不开也无从确认，调用方文案不得声称已保存。Blob 类型
// 强制 application/octet-stream，绝不用文件存的 MIME：
// 协作者上传的带脚本 SVG/HTML 若按原类型顶层打开，会在
// 本空间源下执行脚本、碰到带身份的接口。
export function openInNewWindow(parts: readonly BlobPart[]): void {
  const url = URL.createObjectURL(
    new Blob(parts as BlobPart[], { type: "application/octet-stream" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
