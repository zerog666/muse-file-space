// 文件系统空间：主人上传文件，助手能列、读、下载。
// Google Drive 式布局；8 MiB 分片、界面单文件上限 2 GB；
// 上传队列 2 路并发、失败退避重试、去重自动跳过；回收站/复制/完整性。
// 文件夹打包 ZIP 保留目录结构（含空文件夹），超 512 MB 提示分子文件夹打包；
// 下载走居中进度弹窗，可暂停/继续/取消；三点菜单桌面锚定下拉、移动底部抽屉，
// 点外/Esc 可关；顶部搜索 + 一行四下拉（我的文件/类型/授权/更多）。
// 第二批：文件备注（详情编辑、列表/网格显示、搜索文件名/备注并高亮）；
// 文本预览可在线编辑保存（冲突/只读禁用并明示原因、编码识别、非 UTF-8
// 保存转 UTF-8 先提示）；预览加载显示进度、可取消、可重试，文本逐页、
// 图片/PDF 逐分片加载，大文件不一次性塞进内存卡死页面。
// 第三批：复制与移动一致先弹树形文件夹选择器选目标（含根目录，没有文件夹
// 也要确认），取消不复制；单文件/批量/文件夹复制都走 copyItems 逐项报告，
// 同名不覆盖、复制回原位置加「副本」。错误码：编辑冲突 409、只读/无权限
// 403。手机批量栏与上传队列面板底边抬到离视口底 88px 预留底部导航，
// 桌面保持原偏移。多选栏改底部两行圆角大胶囊（约 94% 屏宽、暖米灰大圆角、
// 无分隔线：关闭/已选/总大小/取消全选蓝色链接/打包与下载并列，多选或含
// 文件夹时两者并列、单文件只显示下载；复制/移动/星标/完整性/删除，删除
// 克制砖红在最右），非模态可继续勾选，混选只读时写操作禁用且原因常显。
// 第四批（参考谷歌云端硬盘 App）：顶部入口全改下拉菜单（类型含文件夹/
// 图片/音乐/视频/文档/压缩包/其他并带计数、授权显示生效值仅主人可改、
// 更多收纳新建/打包/全选，存储只在我的文件下拉），排序行左侧「名称 ↑」开两段式排序菜单（字段
// +升降方向、文件夹置顶明示），右侧连体胶囊分段切换列表/网格；长按约
// 500ms 文件/文件夹进入多选（顶部变已选状态栏、圆形勾选圈、整行/整卡
// 高亮，之后点按逐个加选，右键同样进入，滚动/三点不冲突）；网格卡片
// 图标+名称两行+三点在上、预览区在下（小图片真缩略图、文件夹大图标）。
// 第五批：入口行（我的文件/最近/星标/回收站/存储）合并进「我的文件」
// 下拉，顶部只一行四下拉（我的文件/类型/授权/更多，手机等宽不横滑、
// 桌面同行）；多选底部胶囊第一段信息与打包/下载分开（窄屏打包/下载
// 另起一行等宽），权限行居中，第二行五操作等宽，避免挤压重叠。
// 第六批：「更多」下拉去掉存储（只在「我的文件」下拉）；多选栏再压缩
// 成一行胶囊：关闭/已选项数与总大小/权限短标/取消全选/打包/下载/复制/
// 移动/星标/完整性/删除全部同行，窄屏整行横向滑动、图标加小字，不重叠。
// 第七批：图标（网格）模式手机/桌面一律一行三列，窄屏卡片收紧（标题小
// 图标隐藏、预览区变矮、字号缩小，长文件名仍两行省略）；下载/打包下载/
// 删除进回收站点击先弹确认（显示项数与总大小，取消不执行，彻底删除确认
// 保持）；完整性从多选栏去掉，只留单文件/单文件夹三点菜单入口。
// 第八批：多选底部栏只保留后面的操作（复制/移动/星标/删除，回收站为
// 恢复/彻底删除），等宽一行完整可见、不横滑；前面的关闭/项数容量/权限
// 短标/取消全选/打包/下载全部去掉（下载/删除在顶部已选栏，点按先确认）。
// 列表底部那段警告文字去掉，改为固定底部状态栏：多选时显示已选数、
// 总容量与权限短标，未多选时显示当前列表文件夹/文件数、合计与已用空间；
// 状态栏在最底，批量栏/新建/上传队列抬到它上方。
// 第九批：底部状态栏与多选子菜单合并为一个底部合并栏、两行压缩显示
// （第一行状态、第二行复制/移动/星标/删除或回收站恢复/彻底删除；
// 未多选收起为一行状态），多选总高约 72、未多选 32，新建/上传队列/
// 提示坐在合并栏上方，手机仍避底部导航。
// 第十批：底部状态栏整条去掉（未多选不显示；多选底部只留操作一行
// 复制/移动/星标/删除或恢复/彻底删除，已选数量在顶部已选栏、容量在
// 下载/删除确认里）；悬浮新建改圆形「+」按钮（只显 + 号，标签保留
// 新建），右下避底部导航，上传队列/提示随之收紧偏移；单文件/文件夹
// 三点菜单抽屉右上角加 ❌ 关闭（底部取消保留），其余弹窗（新建/移动
// 复制/权限/重命名/文本文件/确认/完整性/下载进度）一并补右上角 ❌
// （下载的 ❌ 即取消下载，打包阶段禁用；预览原本已有）。
// 第十二批：新建弹窗复原原样四项（上传文件/上传整个文件夹/新建文件夹/
// 新建文本文件，上传到当前文件夹；上一批「先选目标文件夹」树形单选撤销）。
// 真 bug 是手机文件管理器里选不了文件夹、只能选文件：文件夹 input 的
// webkitdirectory+directory 改为挂载时用 ref setAttribute+属性双写（点按前
// 就位，不靠 React 非标准属性渲染）；支持 showDirectoryPicker 的浏览器
// （桌面 Chromium）改走它递归读目录（含空文件夹）；手机/不支持时明示
// 文件管理器限制并引导多选文件或桌面端上传，选回的文件若无相对路径
// （说明选择器只给了文件）明示未保留目录结构、按多选文件上传，不假装。
// 文件/文件夹选择 input 铺满整个按钮、点按直达 input 本身（不再靠
// label 转发触发，手机 webview 里 sr-only 隐藏 input 常调不起选择器）。
// 第十三批：主人反馈点「上传整个文件夹」没反应。根源是手机 webview
// 拦截/不支持目录选择时选择器根本不弹，而超时/拦截提示渲染在弹窗
// 后面的主区域、toast 与弹窗同层被盖住，看起来就是没反应。改法：
// 点按立刻在弹窗内显示「正在打开…」状态（即时反馈）；手机一律走
// 最兼容的 input[webkitdirectory] 直达点按，showDirectoryPicker 只在
// 桌面且确切为函数时用，抛错/瞬间中止回退到兼容 input 并说明原因；
// 取消、超时、只读、异常全部在弹窗内给出原因与替代（多选文件），
// toast 层级抬到弹窗之上，绝不静默。
// 第十五批：网格卡片三点钉在卡片右上角（绝对定位，不随名称长短漂移，
// 列表行保持右侧）；多选栏加「重命名」批量重命名基础版：前缀+起始序号
// +序号位数、文件保留扩展名、文件夹整名替换，预览旧名→新名可上移/下移
// 与桌面拖拽手动排序（序号按排序后顺序重排），重名/非法名标红禁确认；
// 服务端 batchRenameItems 两阶段落名（先临时名再新名，重排编号不互撞）、
// 不覆盖同名、失败逐项报告，只读项入口禁用并明示。
// 第十四批：主人反馈电脑版选完目录不上传。桌面原走 showDirectoryPicker，
// 沙箱 iframe 里它的句柄常读不了文件（选完入不了队）；改桌面/手机统一走
// 最兼容的 input[webkitdirectory] 直达点按（与上传文件同路），
// showDirectoryPicker 只在 input 不支持选文件夹时兜底。入队链路逐项隔离
// 失败（一个子目录建失败不再整批中止）、按目标文件夹分组入队、选完立刻
// 关弹窗开队列面板；去重键带目标文件夹（不同子目录同名同大小不再误跳），
// 传完释放去重键可再次上传。新建弹窗去掉全部说明备注，只留四项按钮，
// 取消/失败只给简短 toast。
// 第十六批：主人给 Windows 资源管理器详情视图截图，列表版改成同款表格：
// 表头一行「名称/修改日期/类型/大小/文件数量」（文件数量为新增列，
// 文件夹显示含子文件夹的文件总数、文件显示 —），文件夹与文件合并一张表
// （文件夹在前），表头前四列可点按排序（与排序菜单同一状态）；手机窄屏
// 日期分两行（日期/时间）、类型截断、表格贴边全宽，保证五列不横滑。
// 图标（网格）版只显示图标/缩略图+名称，去掉大小/日期/备注等副信息
// （星标、单独设置的协作者徽标、未传完状态保留）；三点弹出菜单增加
// 「详情」，打开详情面板（类型/大小/文件数量/创建与修改日期/位置/备注/
// 星标/协作者权限，文件另有 MIME 与分片数），可返回操作菜单。主人又给
// 第二张参考图（深色表格：橙色圆角图标块、名称下小字文件数量、操作列
// 三点方钮、选中行深蓝高亮），列表按此风格：表头加「操作」列，选中行
// 深蓝底白字。第十七批：主人取消文件夹名称下方小字「N 个文件」（文件
// 数量列保留），名称下只剩位置/删除日期等副信息。
// 第十八批：图片连续预览——打开图片时按当前列表顺序把同列图片快照成
// 一串，预览里左右滑动/上一张下一张按钮/键盘方向键切换，带第几张计数，
// 两端停住不循环；切换走同一套取消令牌，快速滑动不串图。预览提速：
// 不再先问恒为 null 的 getBlobUrl；单分片图一次取片即原图（与网格缩略
// 图共用缓存，打开即显）；多分片 4 路并行拼片、预览不验哈希；看过的图
// 进会话缓存（滑回/重开秒显），相邻 ±1/±2 张后台预加载进缓存，点按前
// pointerdown 先起跑；原图没到时先显示已有缩略图、到了再换。
// 第十九批（主人反馈：上传不能后台、完成后队列菜单不消失）：列表左侧
// 加常驻传输图标（与 box 版一致，带进行中/失败徽标），点它开关队列
// 面板；面板头部加「后台传输」收起面板、上传继续、列表照常浏览操作；
// 全部传完后面板停留几秒显示汇总再自动消失并清掉完成/跳过记录，
// 失败记录保留在传输图标红徽标里点开看原因。上传中申请屏幕常亮防
// 息屏中断，切回前台自动续跑队列。
// 第二十批：主人给列表/网格切换胶囊截图，传输按钮从列表左侧悬浮
// 移到排序行右侧、紧贴切换胶囊前面（徽标/开关队列面板不变）。
// 第二十一批（借鉴菜菜网格版的密度思路、不照搬）：网格列数随屏宽走
// （手机 3、sm 4、lg 5、xl 6，桌面不再三列大卡浪费横向空间）；卡片
// 改预览置顶（4:3 比例随卡宽缩放、图片铺满成墙）+名称在下，三点/勾选
// 圈/桌面复选框/权限徽标/未传完都浮在预览上，卡底不再留空占位，
// 同行卡片等高齐整；分段标题带项数方便扫读。
// 第二十二批（主人令图片预览直接用菜菜的预览模式）：图片不再进暖色
// 卡片弹窗，改全屏黑底灯箱——图片整幅铺满一屏（object-contain 不裁切），
// 顶部渐变条浮文件名/大小/计数+下载/关闭，桌面两侧另有箭头，底部
// 不放上一张/下一张翻页（主人令去掉，靠滑动/方向键/两侧箭头切张）；
// 点图片显隐顶部工具栏（沉浸看图），双击/双点放大
// 2.5 倍可拖动平移、再双击还原，左右滑动/方向键切张、下滑或点空白或
// Esc 关闭；加载进度/取消/重试/缩略图先行/相邻预加载照旧。文本/PDF
// 预览仍走原卡片弹窗不变。音频预览卡片与底层同宽，上方一条合并条
// 显示缓冲与播放（空间版原样；蓝灰行内条只改 box 版，空间不改）。
// 第二十三批（主人令传输显示与 box 版一致）：点传输图标不再弹底部队列
// 面板，改进整页「传输」——全部/上传/下载/已完成/已失败五页签带计数，
// 上传与下载共用一张任务表（文件/方向/大小/进度/速度/状态/操作，
// 进行中在上、已结束靠后），可暂停/继续/取消、全部取消、清除已完成/
// 失败记录，记录保留到手动清除；后台上传时左下角胶囊显示还剩个数与
// 总进度，点它同样进传输页。
// 第二十四批（主人令类型筛选改全局）：选图片/音乐/视频/文档/压缩包/
// 其他/文件夹不再只筛当前文件夹，改列全云盘该类型全部项，每项名称下
// 显示所在路径（根目录写「我的文件」，列表与网格都显），下拉计数也改
// 全云盘口径，标题显「全云盘 · 类型」；搜索时仍在搜索结果内按类型筛，
// 点进某个文件夹自动清筛选回到该文件夹。服务端 listByType 一次回该
// 类型全量（带路径）+各类型计数，分类口径与客户端 typeFilterOf 一致。
// 第二十五批（主人反馈空间版视频无法预览）：视频补内嵌预览——此前
// previewKind 没有 video，mp4 落到「不支持内嵌预览」。照音频定版：
// 分片拼完（≤64 MB，超了提示下载，与音频/PDF 一致）进自绘播放器，
// 只有一条进度条（蓝已播放、灰已缓冲），播放/暂停、时间、音量、
// 全屏自绘，不叠原生 controls 的第二条；.ts 按文本预览（与视频流
// 同扩展名，mime 是 video/* 时才走视频），mkv/avi 等浏览器不支持
// 的编码播放失败时明示下载后播放。
// 第二十六批（主人令两版视频改灯箱；空间版在此，box 版由 sisi 同步）：
// 视频不再进暖色卡片弹窗，改与图片一致的全屏黑底灯箱——画面整幅铺满
// 一屏（object-contain 不裁切），顶部渐变条浮文件名/大小/计数+下载/
// 关闭，底部控制条浮在黑底上（仍只有一条蓝已播放/灰已缓冲进度条，
// 播放/暂停、时间、音量、全屏自绘不变，全屏改为整块灯箱全屏、控制
// 条不丢）；同列视频快照成一串，左右滑动/桌面两侧箭头切换（底部不放
// 上一个/下一个翻页，与图片灯箱一致），下滑或 Esc 关闭，点画面暂停/
// 继续。方向键仍是进度条聚焦时 ±5 秒跳转，不拿来切视频。
// 第二十七批（主人令更新存储「按类型占用」）：分类与类型筛选对齐为
// 图片/音乐/视频/文档/压缩包/技能/其他，音乐/视频不再落进「其他」
// （服务端 categoryOf 与筛选同一套扩展名/判定顺序）；百分比改以未删除
// 文件逻辑大小合计为分母（此前分母含回收站、各类型合计只有约三成），
// 不足 1% 显示「<1%」；0 个文件的类型行隐藏，只显有文件的类型。
// 第二十八批（主人下载后找不到文件，令手动选保存路径）：单文件与
// 打包 ZIP 下载保存分三条路——支持 File System Access API 的浏览器
// （电脑版 Chrome/Edge 等）点下载先弹「另存为」选位置和文件名，选好
// 再下载、逐片校验完逐片流式写入所选文件，取消选择就不下载不报错；
// 不支持的（手机等）下载完成后优先 Web Share 带 files 调系统分享
// 菜单选保存到文件管理/微信/其他应用（先 canShare 检查、取消不报错，
// 大文件耗时久手势过期时弹「下载完成」保存卡点一下再分享）；分享
// 不可用/文件过大失败时回落默认下载，完成提示写明默认下载文件夹与
// 文件名。分片取回、校验、进度、暂停/取消不变。
// 第二十九批（主人手机 App 内点下载没反应：手机误判支持另存为、
// 失败被吞）：平台判断改移动端优先——移动 UA/触屏主输入一律不走
// showSaveFilePicker，直接逐片下载校验后调系统分享菜单保存、分享
// 不可用回落默认下载并提示位置，只有桌面浏览器才弹另存为；桌面
// 另存为调用失败（非用户取消）立即提示并回落分享/默认下载照常
// 开始，用户取消才静默不下载；下载确认弹窗文案按平台区分，手机
// 版写「下载完成后弹出分享菜单选保存位置」，不写另存为。
// 第三十批（主人手机实测已能直接下载，令调用系统下载器）：手机端
// 保存顺序调换——逐片下载校验完成后优先触发系统/浏览器默认下载
// （系统下载器，落到系统 Download 文件夹），完成保存卡写明文件名
// 与去文件管理「下载」里找；系统分享菜单保存降为备选入口，留在
// 保存卡上可点，不再默认先弹分享。电脑版另存为不变，桌面无另存
// 为时仍先分享、失败回落默认下载。同批追加（主人截图令）：文件菜单
// 备注默认收起只占一行（「备注」+已有内容/「添加备注」），点击才
// 展开文字框、字数统计与保存/取消，保存或取消后收回。
// 第三十一批（主人手机实测下完还是没有文件）：Muse App 内嵌
// WebView 接不住 blob 默认下载、静默丢弃，第三十批的系统下载器
// 优先作废——手机端恢复分享保存优先，逐片下载校验完成后直接调
// 系统分享菜单（canShare 检查）选保存到文件管理/微信，取消不报错、
// 保存卡留在原地可重选；系统下载器降为保存卡备选按钮，文案如实
// 写「尝试下载到默认下载文件夹（App 内可能无效）」，任何文案不得
// 声称已下载到 Download 文件夹（无法确认落盘），尝试后保存卡也不
// 关、分享入口还在。电脑版另存为不变。
// 第三十二批（主人手机实测能保存但步骤繁琐，令简化）：去掉下载前
// 确认弹窗，点下载直接开始（桌面点下载直接弹另存为选位置，取消
// 不下载）；校验完直接调系统分享菜单，不再先出保存卡——分享只要
// 环境有 share 就先试（canShare 对 exe 等类型常判否、作门槛会跳过
// 分享只出卡），取消/失败/手势过期才出保存卡重选。保存卡精简：
// 标题+一行文件名·大小+「分享保存/尝试下载到默认下载文件夹/暂不
// 保存」，注解整段去掉。toast 移到顶部、短文案、不挡点按。
// 第三十三批（主人令先出卡再下载、取消分享保存）：分享保存整套
// 去掉（按钮、分享逻辑、分享失败提示全删）。手机等无另存为的
// 环境点下载先弹卡「下载到哪里？」+文件名·大小+「下载到默认
// 下载文件夹/取消」，点下载按钮才开始逐片下载校验，完成后触发
// 默认下载并短 toast 提示去文件管理「下载」核对；取消/关闭不
// 下载。电脑版保持点下载先弹另存为选位置、选好再下载。
// 第三十四批（主人手机实测下载已落盘：媒体文件进 DCIM、其他
// 文件进 Download，令去掉确认卡直接下载）：手机等无另存为的
// 环境点下载不再弹「下载到哪里？」确认卡，直接逐片下载校验
// 并触发默认下载；下载完成提示按文件类型区分——图片/视频/
// 音频提示去相册或文件管理 DCIM 里找，其他文件提示去文件管理
// 「下载」里找。电脑版另存为保留。
// 第三十五批（主人令不显示校验文字）：三点菜单「下载（逐片
// 校验）」改回「下载」，「完整性检查」移到协作者权限后面；
// 下载进度弹窗去掉校验说明，只显示文件名、进度与百分比
// （打包/保存/已暂停状态提示保留）。逐片与完整性校验逻辑
// 不变，照常在后台做，校验失败仍报错中止。
// 第三十六批（2026-12-28 主人实测各家空间手机直达下载导出
// 失败、文件没落盘，不分主人自己空间还是协作者身份，令移动端
// 统一恢复分享保存）：手机等移动端点下载仍直接逐片下载校验，
// 完成后统一调系统分享菜单保存（navigator.share 带 files，
// 此前实测能落盘），不再先触发 a[download] 直达；用户在分享
// 菜单取消就不回落、只提示已取消保存；分享不可用/文件类型
// 不支持才回落直达下载并按类型提示存储位置；下载耗时久手势
// 过期等分享没打开的失败出保存卡（分享保存/尝试直接下载/
// 暂不保存），点分享保存以新点按重试、仍失败再回落直达，
// 大文件与打包 ZIP 不因手势过期卡死。电脑版另存为不变，
// 无另存为的桌面浏览器仍直达下载。单文件与 ZIP 同路。
// 第三十七批（2026-12-29 主人手机浏览器 muse.ai 实测：下载后
// 先弹「下载完成/分享保存/尝试直接下载」保存卡，点尝试直接下载
// 才弹浏览器「选择下载位置」，令浏览器去掉选择那一步）：移动端
// 按宿主分流（save-file 的 mobileDownloadHost）——明确是手机
// 浏览器时不先试分享、不弹保存卡，逐片下载校验完直接
// a[download] 交浏览器下载器弹「选择下载位置」；明确是 App
// 内嵌 WebView 时保持第三十六批分享保存优先、失败出卡重试；
// 宿主判断不准时先试分享，失败自动直达、不弹卡。电脑版另存
// 为不变。单文件与 ZIP 同路。
// 第三十八批（2026-12-29 主人协作者入口实测 sisi 云盘最新版
// 下载 txt：提示「当前环境不支持分享保存，已尝试下载」实际
// 没有下载的文件；主人自己空间 txt 回落直达曾落盘，协作者
// 直达失败）：App 内分享不支持的类型（txt/webp 等）不再自动
// 回落直达，改用能分享的包装依次再试——优先改 MIME 为
// application/octet-stream 分享原文件名，不行打包 ZIP 分享；
// webp 先转 PNG 分享（动图只留首帧），不行 ZIP 包装原图。
// 分享接口根本不存在、包装全被拒或手势过期时出保存卡让用户
// 选重试分享/尝试直接下载/复制内容/新窗口打开，不再自动直达
// 后提示去下载文件夹找。手机浏览器直达、桌面另存为不变；
// 文案不声称已落盘。单文件与打包 ZIP 同路。

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SafeAreaTopScrim,
  bytesToBase64,
  setFailureNoticeText,
  useSpaceViewer,
} from "@hatch/space-sdk/client";
import { PdfViewer } from "@hatch/space-sdk/pdf";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { buildZipParts } from "./zip";
import {
  convertImageToPng,
  defaultDownload,
  hasShareSaveApi,
  isMobileDevice,
  isShareTypeError,
  mobileDownloadHost,
  openInNewWindow,
  pickSaveFile,
  shareSaveFile,
  shouldUseSaveFilePicker,
  writePartsToHandle,
  type SaveFileHandleLike,
} from "./save-file";

const FIELDS = actionFields<typeof Actions>();

setFailureNoticeText((_error, message) => `操作失败：${message}`);

type FileItem = ApiResponse<typeof api, "listFolder">["files"][number];
type FolderItem = ApiResponse<typeof api, "listFolder">["folders"][number];

// 文件夹树形展开（移动/复制选择器共用）：父级在前、子级缩进；
// 父级不可见（单独开放的子文件夹）时按顶层显示。
function folderTreeRows(folders: FolderItem[]): { folder: FolderItem; depth: number }[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const childrenOf = new Map<number | null, FolderItem[]>();
  for (const f of folders) {
    const parentKey = f.parentId !== null && byId.has(f.parentId) ? f.parentId : null;
    const list = childrenOf.get(parentKey) ?? [];
    list.push(f);
    childrenOf.set(parentKey, list);
  }
  const rows: { folder: FolderItem; depth: number }[] = [];
  const walk = (parentKey: number | null, depth: number) => {
    const children = [...(childrenOf.get(parentKey) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name, "zh-Hans-CN", { numeric: true }),
    );
    for (const child of children) {
      rows.push({ folder: child, depth });
      walk(child.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

// 选整个文件夹的三条路：
// 1) showDirectoryPicker（桌面 Chromium）：真选文件夹、递归读目录结构；
// 2) input 的 webkitdirectory（桌面 Firefox/Safari 等）：选择器给相对路径；
// 3) 手机文件管理器/webview 常忽略 webkitdirectory、只能选文件——属性
//    存在不等于能选，界面要明示限制并引导多选文件或桌面端上传，
//    选回无相对路径时也要明示未保留目录结构，不能假装选了文件夹。
const SUPPORTS_DIRECTORY_PICKER =
  typeof document !== "undefined" && "webkitdirectory" in document.createElement("input");
// 桌面/手机统一优先 input[webkitdirectory] 直达点按（与上传文件同路、
// 最兼容）；showDirectoryPicker 在沙箱 iframe 里句柄常读不了文件，
// 选完目录入不了队，只在 input 不支持选文件夹时兜底。
const HAS_SHOW_DIRECTORY_PICKER =
  typeof window !== "undefined" &&
  typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker ===
    "function";

// showDirectoryPicker 的最小类型（DOM lib 未收录该 API）
interface DirHandleLike {
  kind: "directory";
  name: string;
  values(): AsyncIterable<DirHandleLike | FileHandleLike>;
}
interface FileHandleLike {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
}

const CHUNK_SIZE = 8 * 1024 * 1024;
// 下载子范围大小：存储分片仍是 8 MiB，但协作者 peer 通道单次响应上限
// 8388608 字节，整片 base64 约 11.2 MB 会超限（主人自己空间内不受此限）。
// 每次只取 4 MiB 子范围（base64 约 5.6 MB），逐段拼回整片再校验。
const DOWNLOAD_RANGE_SIZE = 4 * 1024 * 1024;
const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024;
// 打包 ZIP 在浏览器内存里组装，单次上限 512 MB，超了提示分子文件夹打包。
const ZIP_MAX_BYTES = 512 * 1024 * 1024;
const RETRY_DELAYS = [2000, 5000, 10000];
// 在线编辑上限（与服务端 saveTextFile 一致）：超了禁用编辑并明示原因
const EDIT_MAX_BYTES = 2 * 1024 * 1024;
const EDIT_MAX_CHARS = 1_000_000;
const NOTE_MAX_CHARS = 500;

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** i;
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const TEXT_EXTS = new Set([
  "txt", "md", "markdown", "log", "json", "csv", "tsv", "xml", "html", "htm",
  "css", "js", "ts", "tsx", "jsx", "py", "java", "c", "h", "cpp", "go", "rs",
  "sh", "yml", "yaml", "toml", "ini", "conf", "srt", "ass", "lrc",
]);
const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "avif"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "flac", "m4a", "aac", "ogg", "opus", "wma", "ape", "mid", "midi"]);
// 音频 Blob 类型兜底：上传时存的 mime 不是 audio/* 时按扩展名给，
// 否则浏览器原生播放器可能拒绝播放。
const AUDIO_MIME: Record<string, string> = {
  mp3: "audio/mpeg", wav: "audio/wav", flac: "audio/flac", m4a: "audio/mp4",
  aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", wma: "audio/x-ms-wma",
  ape: "audio/ape", mid: "audio/midi", midi: "audio/midi",
};
const VIDEO_EXTS = new Set(["mp4", "mkv", "mov", "avi", "webm", "flv", "m4v", "wmv", "mpg", "mpeg", "3gp", "ts"]);
// 视频 Blob 类型兜底：同音频，存的 mime 不是 video/* 时按扩展名给。
const VIDEO_MIME: Record<string, string> = {
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm",
  mkv: "video/x-matroska", avi: "video/x-msvideo", flv: "video/x-flv",
  wmv: "video/x-ms-wmv", mpg: "video/mpeg", mpeg: "video/mpeg",
  "3gp": "video/3gpp", ts: "video/mp2t",
};

function previewKind(file: FileItem): "text" | "image" | "pdf" | "audio" | "video" | "other" {
  if (file.ext === "pdf" || file.mime === "application/pdf") return "pdf";
  if (IMAGE_EXTS.has(file.ext) || file.mime.startsWith("image/")) return "image";
  if (AUDIO_EXTS.has(file.ext) || file.mime.startsWith("audio/")) return "audio";
  // .ts 与 TypeScript 源码同扩展名：默认按文本预览，mime 是 video/* 才走视频。
  if ((VIDEO_EXTS.has(file.ext) && file.ext !== "ts") || file.mime.startsWith("video/"))
    return "video";
  if (TEXT_EXTS.has(file.ext) || file.mime.startsWith("text/")) return "text";
  return "other";
}

// 直达下载回落时的落盘位置提示：主人手机此前实测媒体文件
// （图片/视频/音频）进 DCIM、其他文件进 Download。按扩展名
// 或 mime 任一命中算媒体（.ts 同 previewKind：mime 是
// video/* 才算视频）。
function downloadWhereHint(name: string, mime: string): string {
  const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
  const isMedia =
    IMAGE_EXTS.has(ext) ||
    AUDIO_EXTS.has(ext) ||
    (VIDEO_EXTS.has(ext) && ext !== "ts") ||
    mime.startsWith("image/") ||
    mime.startsWith("audio/") ||
    mime.startsWith("video/");
  return isMedia
    ? "请到相册或文件管理 DCIM 里找"
    : "请到文件管理「下载」里找";
}

// ---------- App 内分享保存的包装链（第三十八批） ----------
// 分享被文件类型拒绝（txt/webp 等）时不自动回落直达下载
// （协作者入口实测直达没落盘），依次换能分享的包装再试：
// webp 先转 PNG 分享，其余先原样分享；被类型拒绝就改 MIME
// 为 application/octet-stream 分享原文件名；再不行打包 ZIP
// 分享（zip 的 MIME 也被拒时再换 octet-stream 分享同一个
// ZIP）。包装按需生成并缓存：保存卡上点「分享保存」重试时
// PNG/ZIP 已备好，不再耗时吃掉点按手势。
// 结果分五种，调用方据此决定出保存卡还是（宿主判断不准时）
// 自动直达：shared 已交给系统分享（note 写明用了哪种包装，
// 不声称已落盘）；cancelled 用户取消分享菜单；unsupported
// 环境没有分享接口，换包装也没用；exhausted 包装全被类型
// 拒绝；failed 手势过期等其他失败，等用户点按重试。
type ShareChainResult =
  | { kind: "shared"; note: string; name: string }
  | { kind: "cancelled" }
  | { kind: "unsupported" }
  | { kind: "exhausted" }
  | { kind: "failed" };

interface ShareVariant {
  parts: BlobPart[];
  name: string;
  mime: string;
  note: string;
}

async function partsToUint8Arrays(parts: readonly BlobPart[]): Promise<Uint8Array[]> {
  const out: Uint8Array[] = [];
  for (const part of parts) {
    if (part instanceof Uint8Array) {
      out.push(part);
    } else if (part instanceof ArrayBuffer) {
      out.push(new Uint8Array(part));
    } else if (ArrayBuffer.isView(part)) {
      out.push(new Uint8Array(part.buffer, part.byteOffset, part.byteLength));
    } else if (typeof part === "string") {
      out.push(new TextEncoder().encode(part));
    } else {
      out.push(new Uint8Array(await part.arrayBuffer()));
    }
  }
  return out;
}

function createShareChain(args: {
  name: string;
  mime: string;
  parts: BlobPart[];
}): { attempt: () => Promise<ShareChainResult> } {
  const { name, mime, parts } = args;
  const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
  const isWebp = ext === "webp" || mime.toLowerCase() === "image/webp";
  const base = name.replace(/\.[^.]+$/, "") || name;
  let zipPartsPromise: Promise<BlobPart[]> | null = null;
  const zipParts = () => {
    if (!zipPartsPromise) {
      zipPartsPromise = partsToUint8Arrays(parts).then((data) =>
        buildZipParts([{ path: name, data }]),
      );
    }
    return zipPartsPromise;
  };
  const zipName = `${base}.zip` === name ? `${name}.zip` : `${base}.zip`;
  const generators: (() => Promise<ShareVariant | null>)[] = [];
  if (isWebp) {
    generators.push(async () => {
      const png = await convertImageToPng(parts, mime || "image/webp");
      if (!png) return null;
      return {
        parts: [png],
        name: `${base}.png`,
        mime: "image/png",
        note: "已转成 PNG 交给系统分享，请到所选应用或位置确认",
      };
    });
  }
  generators.push(async () => ({
    parts,
    name,
    mime,
    note: "已交给系统分享，请到所选应用或位置确认",
  }));
  if (mime.toLowerCase() !== "application/octet-stream") {
    generators.push(async () => ({
      parts,
      name,
      mime: "application/octet-stream",
      note: "已交给系统分享（原文件名），请到所选应用或位置确认",
    }));
  }
  generators.push(async () => ({
    parts: await zipParts(),
    name: zipName,
    mime: "application/zip",
    note: "已打包成 ZIP 交给系统分享，保存后解压即可，请到所选应用或位置确认",
  }));
  generators.push(async () => ({
    parts: await zipParts(),
    name: zipName,
    mime: "application/octet-stream",
    note: "已打包成 ZIP 交给系统分享，保存后解压即可，请到所选应用或位置确认",
  }));
  const cache: (Promise<ShareVariant | null> | undefined)[] = generators.map(
    () => undefined,
  );
  const variantAt = (i: number) => {
    let cached = cache[i];
    if (!cached) {
      cached = (generators[i] as () => Promise<ShareVariant | null>)();
      cache[i] = cached;
    }
    return cached;
  };
  return {
    attempt: async (): Promise<ShareChainResult> => {
      for (let i = 0; i < generators.length; i += 1) {
        const variant = await variantAt(i);
        if (!variant) continue;
        const res = await shareSaveFile(variant.parts, variant.name, variant.mime);
        if (res.kind === "shared") {
          return { kind: "shared", note: variant.note, name: variant.name };
        }
        if (res.kind === "cancelled") return { kind: "cancelled" };
        if (res.kind === "unsupported") {
          // 没有分享接口时换包装也没用，直接出保存卡；有接口
          // 却对这个文件返回 unsupported，是该类型不能分享，
          // 继续换下一种包装（octet-stream/ZIP/PNG）再试，
          // 不能就此终止——截图那次 txt 正是栽在这里。
          if (!hasShareSaveApi()) return { kind: "unsupported" };
          continue;
        }
        if (isShareTypeError(res.error)) continue;
        return { kind: "failed" };
      }
      return { kind: "exhausted" };
    },
  };
}

function fileKindLabel(file: FileItem): string {
  if (file.status === "uploading") return "未传完";
  const kind = previewKind(file);
  if (kind === "image") return "图片";
  if (kind === "video") return "视频";
  if (kind === "pdf") return "PDF";
  if (kind === "text") return "文本";
  return file.ext ? file.ext.toUpperCase() : "文件";
}

// ---------- 小图标（内联 SVG，currentColor） ----------
function Icon({ d, size = 20, className }: { d: string; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d={d} />
    </svg>
  );
}
const PATHS = {
  folder: "M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z",
  image: "M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z",
  search: "M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z",
  trash: "M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  storage: "M2 20h20v-4H2v4zm2-3h2v2H4v-2zM2 4v4h20V4H2zm4 3H4V5h2v2zm-4 5h20v-4H2v4zm2-3h2v2H4v-2z",
  dots: "M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  download: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
  upload: "M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z",
  close: "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  check: "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  copy: "M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z",
  move: "M21 9l-4-4v3H4v2h13v3l4-4zM3 15l4 4v-3h13v-2H7v-3l-4 4z",
  restore: "M13 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7v4l5-5-5-5v4z",
  shield: "M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z",
  plus: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  star: "M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z",
  starOutline: "M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z",
  list: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
  grid: "M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.2 14.2L11 13V7h1.5v5.2l4.5 2.7-.8 1.3z",
  rename: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
  doc: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z",
  archive: "M20.54 5.23l-1.39-1.68A2 2 0 0 0 17.69 3H6.31a2 2 0 0 0-1.46.54L3.46 5.23A2 2 0 0 0 3 6.5V19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.5a2 2 0 0 0-.46-1.27zM12 17.5L6.5 12H10V8h4v4h3.5L12 17.5z",
  audio: "M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z",
  video: "M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z",
  chevronDown: "M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z",
  chevronUp: "M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6 1.41 1.41z",
  grip: "M9 5.5A1.5 1.5 0 1 1 9 2.5a1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM9 13.5A1.5 1.5 0 1 1 9 10.5a1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM9 21.5A1.5 1.5 0 1 1 9 18.5a1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z",
  chevronRight: "M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z",
  chevronLeft: "M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6 1.41-1.41z",
  sortLines: "M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z",
  pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  play: "M8 5v14l11-7z",
  volumeUp:
    "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
  volumeOff:
    "M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z",
  volumeDown:
    "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z",
  arrowUp: "M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z",
  arrowDown: "M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z",
  info: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z",
  fullscreen: "M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z",
  // 传输（上下双箭头，与 box 版传输图标一致）
  transfer: "M16 17.01V10h-2v7.01h-3L15 21l4-3.99h-3zM9 3L5 6.99h3V14h2V6.99h3L9 3z",
};

// ---------- 音频预览播放器（单进度条，主人 2026-12-26 定版） ----------
// 只有一条进度条：蓝色段 = 已播放，灰色段 = 已缓冲（分片下载进度，
// 文件拼完后整条已缓冲），不再叠原生 <audio controls> 的第二条；
// 播放/暂停、时间、音量自绘，点按/拖动进度条可跳转，方向键 ±5 秒；
// 点音量（原静音）键弹出音量条，可拖动调节大小，也可一键静音/恢复，
// 音量记在本机，下次预览沿用。
function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

function AudioPreviewPlayer({
  name,
  url,
  bufferPct,
  bufferText,
  onCancel,
}: {
  name: string;
  // 空串 = 还在缓冲（分片没拼完），有值 = 可播放
  url: string;
  bufferPct: number | null;
  bufferText: string;
  onCancel: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const volumeWrapRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);
  // 静音前音量：拖到 0 或一键静音后，恢复时回到这个值
  const lastVolumeRef = useRef(1);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem("wenjian-audio-volume");
      if (raw === null || raw === "") return 1;
      const saved = Number(raw);
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playError, setPlayError] = useState("");
  const buffering = !url;
  const bufferedPct = buffering ? (bufferPct ?? 0) : 100;
  const playedPct =
    duration > 0 ? Math.min(100, Math.round((current / duration) * 100)) : 0;
  const silent = muted || volume === 0;
  const volumePct = Math.round((silent ? 0 : volume) * 100);

  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setPlayError("");
    setVolumeOpen(false);
  }, [url]);

  // 音量/静音同步到 <audio>（新文件就绪、拖动音量条时都走这里）
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = volume;
    a.muted = muted;
  }, [volume, muted, url]);

  // 音量面板打开时：点面板外或按 Esc 收起
  useEffect(() => {
    if (!volumeOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!volumeWrapRef.current?.contains(e.target as Node)) {
        setVolumeOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVolumeOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [volumeOpen]);

  const applyVolume = (v: number) => {
    const next = Math.min(1, Math.max(0, v));
    if (next > 0) {
      lastVolumeRef.current = next;
      setMuted(false);
    }
    setVolume(next);
    try {
      localStorage.setItem("wenjian-audio-volume", String(next));
    } catch {
      // 存不了就算了，本次预览内仍生效
    }
  };

  const toggleMute = () => {
    if (silent) {
      setMuted(false);
      if (volume === 0) {
        applyVolume(lastVolumeRef.current > 0 ? lastVolumeRef.current : 0.5);
      }
    } else {
      lastVolumeRef.current = volume;
      setMuted(true);
    }
  };

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused || a.ended) {
      if (a.ended) a.currentTime = 0;
      void a.play().catch(() => setPlaying(false));
    } else {
      a.pause();
    }
  };

  const seekToRatio = (ratio: number) => {
    const a = audioRef.current;
    if (!a || !(duration > 0)) return;
    const t = Math.min(duration, Math.max(0, ratio * duration));
    a.currentTime = t;
    setCurrent(t);
  };

  const ratioFromPointer = (clientX: number): number => {
    const el = barRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  return (
    <div className="py-2">
      <div className="flex w-full items-center gap-2 rounded-full bg-[var(--surface-alt)] px-3 py-2 sm:gap-3 sm:px-4">
        <button
          type="button"
          aria-label={playing ? `暂停 ${name}` : `播放 ${name}`}
          disabled={buffering}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text)] disabled:opacity-40"
          onClick={togglePlay}
        >
          <Icon d={playing ? PATHS.pause : PATHS.play} size={22} />
        </button>
        <span className="shrink-0 text-sm text-[var(--text)] font-mono-num">
          {formatAudioTime(current)} / {formatAudioTime(duration)}
        </span>
        <div
          ref={barRef}
          role="slider"
          aria-label={`音频进度，${bufferText}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={buffering ? bufferedPct : playedPct}
          aria-valuetext={
            buffering
              ? `已缓冲 ${bufferedPct}%`
              : `已播放 ${playedPct}%，${formatAudioTime(current)} / ${formatAudioTime(duration)}`
          }
          tabIndex={buffering ? -1 : 0}
          className="relative flex h-9 min-w-0 flex-1 cursor-pointer touch-none items-center"
          onPointerDown={(e) => {
            if (buffering) return;
            scrubbingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            seekToRatio(ratioFromPointer(e.clientX));
          }}
          onPointerMove={(e) => {
            if (scrubbingRef.current) seekToRatio(ratioFromPointer(e.clientX));
          }}
          onPointerUp={() => {
            scrubbingRef.current = false;
          }}
          onPointerCancel={() => {
            scrubbingRef.current = false;
          }}
          onKeyDown={(e) => {
            if (buffering || !(duration > 0)) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              seekToRatio((current + 5) / duration);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              seekToRatio((current - 5) / duration);
            } else if (e.key === "Home") {
              e.preventDefault();
              seekToRatio(0);
            } else if (e.key === "End") {
              e.preventDefault();
              seekToRatio(1);
            }
          }}
        >
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--border)]">
            <div
              className={`absolute inset-y-0 left-0 rounded-full bg-[#9a938c] transition-[width] ${
                buffering && bufferPct === null ? "animate-pulse" : ""
              }`}
              style={{
                width: `${buffering && bufferPct === null ? 33 : bufferedPct}%`,
              }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[var(--transfer-progress)]"
              style={{ width: `${playedPct}%` }}
            />
          </div>
          {!buffering && (
            <div
              className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--transfer-progress)] shadow"
              style={{ left: `${playedPct}%` }}
            />
          )}
        </div>
        <div ref={volumeWrapRef} className="relative shrink-0">
          <button
            type="button"
            aria-label={`调节音量，当前 ${volumePct}%`}
            aria-expanded={volumeOpen}
            disabled={buffering}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] disabled:opacity-40"
            onClick={() => setVolumeOpen((open) => !open)}
          >
            <Icon
              d={
                silent
                  ? PATHS.volumeOff
                  : volume < 0.5
                    ? PATHS.volumeDown
                    : PATHS.volumeUp
              }
              size={22}
            />
          </button>
          {volumeOpen && (
            <div className="menu-pop absolute right-0 top-full z-10 mt-2 flex w-60 max-w-[calc(100vw-3rem)] items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-xl">
              <button
                type="button"
                aria-label={silent ? "取消静音" : "静音"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text)]"
                onClick={toggleMute}
              >
                <Icon
                  d={
                    silent
                      ? PATHS.volumeOff
                      : volume < 0.5
                        ? PATHS.volumeDown
                        : PATHS.volumeUp
                  }
                  size={20}
                />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={volumePct}
                aria-label="音量大小"
                className="h-9 min-w-0 flex-1 cursor-pointer accent-[var(--transfer-progress)]"
                onChange={(e) => applyVolume(Number(e.target.value) / 100)}
              />
              <span className="w-10 shrink-0 text-right text-sm text-[var(--text)] font-mono-num">
                {volumePct}%
              </span>
            </div>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm text-[var(--dim)] font-mono-num">
        {buffering && bufferPct === null
          ? bufferText
          : `已缓冲 ${bufferedPct}% · 已播放 ${playedPct}%`}
      </p>
      {buffering ? (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            aria-label="取消音频加载"
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm text-[var(--dim)]"
            onClick={onCancel}
          >
            取消加载
          </button>
        </div>
      ) : (
        <audio
          ref={audioRef}
          src={url}
          autoPlay
          preload="auto"
          aria-label={`播放 ${name}`}
          className="hidden"
          onLoadedMetadata={(e) => {
            const a = e.currentTarget;
            if (Number.isFinite(a.duration)) setDuration(a.duration);
          }}
          onDurationChange={(e) => {
            const a = e.currentTarget;
            if (Number.isFinite(a.duration)) setDuration(a.duration);
          }}
          onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={(e) => {
            setPlaying(false);
            setCurrent(e.currentTarget.duration || duration);
          }}
          onError={() => setPlayError("音频播放失败，可下载后播放。")}
        />
      )}
      {playError && <p className="mt-2 text-sm text-[var(--danger)]">{playError}</p>}
    </div>
  );
}

// ---------- 视频灯箱播放器（全屏黑底，单进度条） ----------
// 分片拼完才有 url：缓冲时黑底占位区显缓冲百分比，下方同一条进度
// （灰已缓冲）；就绪后自动播放，进度条蓝已播放/灰已缓冲，不叠原生
// controls 的第二条。点画面或播放键暂停/继续，点按/拖动进度条跳转，
// 方向键 ±5 秒，音量与音频共用本机记忆，全屏走整块灯箱容器（控制条
// 一起进全屏；iOS 回退视频元素原生全屏）。画面区左右滑动切同列视频、
// 下滑关闭（与图片灯箱一致，滑动后那次 click 不算点按暂停）。
// mkv/avi 等浏览器不支持的编码会在 onError 明示。
function VideoPreviewPlayer({
  name,
  url,
  bufferPct,
  bufferText,
  onCancel,
  onSwipe,
  onSwipeDown,
}: {
  name: string;
  // 空串 = 还在缓冲（分片没拼完），有值 = 可播放
  url: string;
  bufferPct: number | null;
  bufferText: string;
  onCancel: () => void;
  // 灯箱手势：左右滑动切上/下一个视频，下滑关闭
  onSwipe?: (dir: -1 | 1) => void;
  onSwipeDown?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const barRef = useRef<HTMLDivElement | null>(null);
  const volumeWrapRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);
  const lastVolumeRef = useRef(1);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem("wenjian-audio-volume");
      if (raw === null || raw === "") return 1;
      const saved = Number(raw);
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playError, setPlayError] = useState("");
  const buffering = !url;
  const bufferedPct = buffering ? (bufferPct ?? 0) : 100;
  const playedPct =
    duration > 0 ? Math.min(100, Math.round((current / duration) * 100)) : 0;
  const silent = muted || volume === 0;
  const volumePct = Math.round((silent ? 0 : volume) * 100);

  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setPlayError("");
    setVolumeOpen(false);
  }, [url]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
  }, [volume, muted, url]);

  useEffect(() => {
    if (!volumeOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!volumeWrapRef.current?.contains(e.target as Node)) {
        setVolumeOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVolumeOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [volumeOpen]);

  const applyVolume = (v: number) => {
    const next = Math.min(1, Math.max(0, v));
    if (next > 0) {
      lastVolumeRef.current = next;
      setMuted(false);
    }
    setVolume(next);
    try {
      localStorage.setItem("wenjian-audio-volume", String(next));
    } catch {
      // 存不了就算了，本次预览内仍生效
    }
  };

  const toggleMute = () => {
    if (silent) {
      setMuted(false);
      if (volume === 0) {
        applyVolume(lastVolumeRef.current > 0 ? lastVolumeRef.current : 0.5);
      }
    } else {
      lastVolumeRef.current = volume;
      setMuted(true);
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      if (v.ended) v.currentTime = 0;
      void v.play().catch(() => setPlaying(false));
    } else {
      v.pause();
    }
  };

  const seekToRatio = (ratio: number) => {
    const v = videoRef.current;
    if (!v || !(duration > 0)) return;
    const t = Math.min(duration, Math.max(0, ratio * duration));
    v.currentTime = t;
    setCurrent(t);
  };

  const ratioFromPointer = (clientX: number): number => {
    const el = barRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const enterFullscreen = () => {
    const root = rootRef.current;
    if (root?.requestFullscreen) {
      void root.requestFullscreen().catch(() => undefined);
      return;
    }
    // iOS Safari 容器全屏不可用，回退视频元素原生全屏
    const v = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    v?.webkitEnterFullscreen?.();
  };

  return (
    <div ref={rootRef} className="flex h-full w-full flex-col bg-black">
      <div
        className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden bg-black"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            suppressClickRef.current = true;
            onSwipe?.(dx < 0 ? 1 : -1);
          } else if (dy >= 90 && dy > Math.abs(dx) * 1.5) {
            suppressClickRef.current = true;
            onSwipeDown?.();
          }
        }}
      >
        {buffering ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-white/80">
            <Icon d={PATHS.video} size={40} />
            <p className="text-sm font-mono-num">{bufferText}</p>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={url}
            autoPlay
            playsInline
            preload="auto"
            aria-label={`播放 ${name}`}
            className="h-full w-full cursor-pointer object-contain"
            onClick={() => {
              // 刚滑动切视频/关闭的那次 click 不算点按暂停
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              togglePlay();
            }}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (Number.isFinite(v.duration)) setDuration(v.duration);
            }}
            onDurationChange={(e) => {
              const v = e.currentTarget;
              if (Number.isFinite(v.duration)) setDuration(v.duration);
            }}
            onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={(e) => {
              setPlaying(false);
              setCurrent(e.currentTarget.duration || duration);
            }}
            onError={() =>
              setPlayError("视频播放失败（浏览器不支持该编码），可下载后播放。")
            }
          />
        )}
      </div>
      <div className="shrink-0 px-3 pb-safe sm:px-5">
        <div className="pb-3 pt-2">
      <div className="flex w-full items-center gap-2 rounded-full bg-white/12 px-3 py-2 text-white backdrop-blur sm:gap-3 sm:px-4">
        <button
          type="button"
          aria-label={playing ? `暂停 ${name}` : `播放 ${name}`}
          disabled={buffering}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
          onClick={togglePlay}
        >
          <Icon d={playing ? PATHS.pause : PATHS.play} size={22} />
        </button>
        <span className="shrink-0 text-sm text-white font-mono-num">
          {formatAudioTime(current)} / {formatAudioTime(duration)}
        </span>
        <div
          ref={barRef}
          role="slider"
          aria-label={`视频进度，${bufferText}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={buffering ? bufferedPct : playedPct}
          aria-valuetext={
            buffering
              ? `已缓冲 ${bufferedPct}%`
              : `已播放 ${playedPct}%，${formatAudioTime(current)} / ${formatAudioTime(duration)}`
          }
          tabIndex={buffering ? -1 : 0}
          className="relative flex h-9 min-w-0 flex-1 cursor-pointer touch-none items-center"
          onPointerDown={(e) => {
            if (buffering) return;
            scrubbingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            seekToRatio(ratioFromPointer(e.clientX));
          }}
          onPointerMove={(e) => {
            if (scrubbingRef.current) seekToRatio(ratioFromPointer(e.clientX));
          }}
          onPointerUp={() => {
            scrubbingRef.current = false;
          }}
          onPointerCancel={() => {
            scrubbingRef.current = false;
          }}
          onKeyDown={(e) => {
            if (buffering || !(duration > 0)) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              seekToRatio((current + 5) / duration);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              seekToRatio((current - 5) / duration);
            } else if (e.key === "Home") {
              e.preventDefault();
              seekToRatio(0);
            } else if (e.key === "End") {
              e.preventDefault();
              seekToRatio(1);
            }
          }}
        >
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className={`absolute inset-y-0 left-0 rounded-full bg-white/45 transition-[width] ${
                buffering && bufferPct === null ? "animate-pulse" : ""
              }`}
              style={{
                width: `${buffering && bufferPct === null ? 33 : bufferedPct}%`,
              }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[var(--transfer-progress)]"
              style={{ width: `${playedPct}%` }}
            />
          </div>
          {!buffering && (
            <div
              className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--transfer-progress)] shadow"
              style={{ left: `${playedPct}%` }}
            />
          )}
        </div>
        <div ref={volumeWrapRef} className="relative shrink-0">
          <button
            type="button"
            aria-label={`调节音量，当前 ${volumePct}%`}
            aria-expanded={volumeOpen}
            disabled={buffering}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white disabled:opacity-40"
            onClick={() => setVolumeOpen((open) => !open)}
          >
            <Icon
              d={
                silent
                  ? PATHS.volumeOff
                  : volume < 0.5
                    ? PATHS.volumeDown
                    : PATHS.volumeUp
              }
              size={22}
            />
          </button>
          {volumeOpen && (
            <div className="menu-pop absolute bottom-full right-0 z-10 mb-2 flex w-60 max-w-[calc(100vw-3rem)] items-center gap-2 rounded-2xl border border-white/15 bg-black/85 text-white backdrop-blur px-3 py-2 shadow-xl">
              <button
                type="button"
                aria-label={silent ? "取消静音" : "静音"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                onClick={toggleMute}
              >
                <Icon
                  d={
                    silent
                      ? PATHS.volumeOff
                      : volume < 0.5
                        ? PATHS.volumeDown
                        : PATHS.volumeUp
                  }
                  size={20}
                />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={volumePct}
                aria-label="音量大小"
                className="h-9 min-w-0 flex-1 cursor-pointer accent-[var(--transfer-progress)]"
                onChange={(e) => applyVolume(Number(e.target.value) / 100)}
              />
              <span className="w-10 shrink-0 text-right text-sm text-white font-mono-num">
                {volumePct}%
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="全屏播放"
          disabled={buffering}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
          onClick={enterFullscreen}
        >
          <Icon d={PATHS.fullscreen} size={22} />
        </button>
      </div>
      <p className="mt-2 text-sm text-white/70 font-mono-num">
        {buffering && bufferPct === null
          ? bufferText
          : `已缓冲 ${bufferedPct}% · 已播放 ${playedPct}%`}
      </p>
      {buffering && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            aria-label="取消视频加载"
            className="rounded-full border border-white/25 bg-white/12 px-4 py-2 text-sm text-white backdrop-blur"
            onClick={onCancel}
          >
            取消加载
          </button>
        </div>
      )}
      {playError && <p className="mt-2 text-sm text-red-300">{playError}</p>}
        </div>
      </div>
    </div>
  );
}

type SortKey =
  | "nameAsc" | "nameDesc"
  | "sizeAsc" | "sizeDesc"
  | "dateAsc" | "dateDesc"
  | "typeAsc" | "typeDesc";
const SORT_OPTIONS: {
  value: SortKey;
  label: string;
  short: string;
  icon: string;
  dir: "asc" | "desc";
}[] = [
  { value: "nameAsc", label: "名称（升序）", short: "名称", icon: PATHS.sortLines, dir: "asc" },
  { value: "nameDesc", label: "名称（降序）", short: "名称", icon: PATHS.sortLines, dir: "desc" },
  { value: "sizeAsc", label: "大小（升序）", short: "大小", icon: PATHS.storage, dir: "asc" },
  { value: "sizeDesc", label: "大小（降序）", short: "大小", icon: PATHS.storage, dir: "desc" },
  { value: "dateAsc", label: "日期（升序）", short: "日期", icon: PATHS.clock, dir: "asc" },
  { value: "dateDesc", label: "日期（降序）", short: "日期", icon: PATHS.clock, dir: "desc" },
  { value: "typeAsc", label: "类型（升序）", short: "类型", icon: PATHS.file, dir: "asc" },
  { value: "typeDesc", label: "类型（降序）", short: "类型", icon: PATHS.file, dir: "desc" },
];

type SortField = "name" | "size" | "date" | "type";
const SORT_FIELDS: { value: SortField; label: string; icon: string }[] = [
  { value: "name", label: "名称", icon: PATHS.sortLines },
  { value: "size", label: "大小", icon: PATHS.storage },
  { value: "date", label: "日期", icon: PATHS.clock },
  { value: "type", label: "类型", icon: PATHS.file },
];
function sortFieldOf(key: SortKey): SortField {
  return key.startsWith("size") ? "size" : key.startsWith("date") ? "date" : key.startsWith("type") ? "type" : "name";
}
function sortKeyOf(field: SortField, dir: "asc" | "desc"): SortKey {
  return `${field}${dir === "asc" ? "Asc" : "Desc"}` as SortKey;
}

// 旧版排序偏好迁移到八项新键
function loadSortPref(): SortKey {
  try {
    const v = window.localStorage.getItem("fs-sort");
    if (SORT_OPTIONS.some((o) => o.value === v)) return v as SortKey;
    if (v === "name") return "nameAsc";
    if (v === "newest") return "dateDesc";
    if (v === "oldest") return "dateAsc";
    if (v === "size") return "sizeDesc";
    if (v === "type") return "typeAsc";
  } catch {
    // 读不到偏好就用默认
  }
  return "nameAsc";
}

function loadPref<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const v = window.localStorage.getItem(key);
    return v !== null && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function savePref(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 记住排序/视图失败不影响使用
  }
}

const ARCHIVE_EXTS = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "zst"]);
function fileIconPath(file: FileItem): string {
  const kind = previewKind(file);
  if (kind === "image") return PATHS.image;
  if (ARCHIVE_EXTS.has(file.ext)) return PATHS.archive;
  if (AUDIO_EXTS.has(file.ext) || file.mime.startsWith("audio/")) return PATHS.audio;
  if (VIDEO_EXTS.has(file.ext) || file.mime.startsWith("video/")) return PATHS.video;
  return PATHS.file;
}

// ---------- 类型筛选（全部/文件夹/图片/音乐/视频/文档/压缩包/其他） ----------
type TypeFilter = "all" | "folder" | "image" | "audio" | "video" | "doc" | "archive" | "other";
const TYPE_FILTERS: { value: TypeFilter; label: string; icon: string }[] = [
  { value: "all", label: "全部", icon: PATHS.grid },
  { value: "folder", label: "文件夹", icon: PATHS.folder },
  { value: "image", label: "图片", icon: PATHS.image },
  { value: "audio", label: "音乐", icon: PATHS.audio },
  { value: "video", label: "视频", icon: PATHS.video },
  { value: "doc", label: "文档", icon: PATHS.doc },
  { value: "archive", label: "压缩包", icon: PATHS.archive },
  { value: "other", label: "其他", icon: PATHS.file },
];
const DOC_EXTS = new Set([
  ...TEXT_EXTS,
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp",
  "rtf", "epub", "mobi",
]);
function typeFilterOf(file: FileItem): Exclude<TypeFilter, "all" | "folder"> {
  if (IMAGE_EXTS.has(file.ext) || file.mime.startsWith("image/")) return "image";
  if (AUDIO_EXTS.has(file.ext) || file.mime.startsWith("audio/")) return "audio";
  if (VIDEO_EXTS.has(file.ext) || file.mime.startsWith("video/")) return "video";
  if (ARCHIVE_EXTS.has(file.ext)) return "archive";
  if (DOC_EXTS.has(file.ext) || file.mime.startsWith("text/") || file.mime === "application/pdf")
    return "doc";
  return "other";
}

// 列表「类型」列按资源管理器口径显示（如 APK 文件、ZIP 压缩文件、
// Excel 工作表、应用程序）；没登记的扩展名显示「EXT 文件」，无扩展名显示「文件」。
const EXPLORER_TYPE_LABELS: Record<string, string> = {
  exe: "应用程序",
  msi: "Windows 安装包",
  apk: "APK 文件",
  ipa: "IPA 文件",
  zip: "ZIP 压缩文件",
  rar: "RAR 压缩文件",
  "7z": "7Z 压缩文件",
  tar: "TAR 压缩文件",
  gz: "GZ 压缩文件",
  tgz: "TGZ 压缩文件",
  bz2: "BZ2 压缩文件",
  xz: "XZ 压缩文件",
  zst: "ZST 压缩文件",
  xls: "Excel 工作表",
  xlsx: "Excel 工作表",
  csv: "CSV 文件",
  doc: "Word 文档",
  docx: "Word 文档",
  ppt: "PowerPoint 演示文稿",
  pptx: "PowerPoint 演示文稿",
  pdf: "PDF 文件",
  txt: "文本文档",
  md: "Markdown 文件",
  db: "数据库文件",
  sqlite: "数据库文件",
  iso: "光盘映像文件",
  dmg: "磁盘映像文件",
  skill: "技能文件",
};
function explorerTypeLabel(file: FileItem): string {
  if (file.status === "uploading") return "未传完";
  const special = EXPLORER_TYPE_LABELS[file.ext];
  if (special) return special;
  if (!file.ext) return "文件";
  const upper = file.ext.toUpperCase();
  if (IMAGE_EXTS.has(file.ext) || file.mime.startsWith("image/")) return `${upper} 图片`;
  if (AUDIO_EXTS.has(file.ext) || file.mime.startsWith("audio/")) return `${upper} 音频`;
  if (VIDEO_EXTS.has(file.ext) || file.mime.startsWith("video/")) return `${upper} 视频`;
  return `${upper} 文件`;
}

// 修改日期列：宽屏一行「2026-12-25 08:48」，窄屏日期/时间分两行不挤名称列
function formatDateParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

// 搜索命中高亮（文件名与备注都匹配，命中片段标黄；只标第一处）
function HighlightText({ text, query }: { text: string; query?: string }) {
  if (!query) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-[3px] bg-[var(--amber)]/40 px-px text-inherit">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

// 长文件名保扩展名：主名省略号截断，扩展名（含点）完整保留；完整名看 title。
function NameText({
  name,
  isFolder = false,
  query,
  className,
}: {
  name: string;
  isFolder?: boolean;
  query?: string;
  className?: string;
}) {
  const dot = isFolder ? -1 : name.lastIndexOf(".");
  const hasExt = dot > 0 && dot < name.length - 1 && name.length - dot <= 12;
  const base = hasExt ? name.slice(0, dot) : name;
  const ext = hasExt ? name.slice(dot) : "";
  return (
    <span className={`flex min-w-0 ${className ?? ""}`} title={name}>
      <span className="min-w-0 truncate">
        <HighlightText text={base} query={query} />
      </span>
      {ext && (
        <span className="shrink-0">
          <HighlightText text={ext} query={query} />
        </span>
      )}
    </span>
  );
}

// ---------- 协作者权限（全局 / 文件夹 / 文件三级） ----------
type AccessSetting = FileItem["collaboratorAccess"]; // inherit/full/readonly/off
type AccessLevel = FileItem["effectiveAccess"]; // full/readonly/off
type AccessSource = FileItem["effectiveSource"]; // self/folder/global

const ACCESS_LABEL: Record<AccessLevel, string> = {
  full: "全读写",
  readonly: "只读",
  off: "已关闭",
};
// 菜单项/徽标用的短档位名（关闭不带「已」）
const ACCESS_SHORT: Record<AccessLevel, string> = {
  full: "全读写",
  readonly: "只读",
  off: "关闭",
};

function accessSourceLabel(kind: "file" | "folder", source: AccessSource): string {
  if (source === "self") return "单独设置";
  if (source === "folder") return kind === "file" ? "跟随文件夹" : "跟随父文件夹";
  return "跟随全局";
}

// 行/卡片上的权限小徽标：只有单独设置过的项才显示「协作者只读」这类徽标，
// 跟随上级的项不标（上级那项的徽标/全局开关已说明口径）。
function AccessBadge({ item }: { item: FileItem | FolderItem }) {
  if (item.collaboratorAccess === "inherit") return null;
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-0.5 rounded px-1.5 py-[2px] text-xs font-bold leading-none sm:h-[18px] sm:text-[11px] ${
        item.effectiveAccess === "off"
          ? "bg-[var(--danger)]/10 text-[var(--danger)]"
          : item.effectiveAccess === "readonly"
            ? "bg-[var(--amber)]/15 text-[var(--amber)]"
            : "bg-[var(--accent-soft)] text-[var(--accent)]"
      }`}
      aria-label={`协作者权限${ACCESS_LABEL[item.effectiveAccess]}（单独设置）`}
    >
      <Icon d={PATHS.shield} size={12} />
      协作者{ACCESS_SHORT[item.effectiveAccess]}
    </span>
  );
}

// 主人给单个文件夹/文件设置协作者权限的单选列表（只有主人看得到）。
// 本地状态记住刚选的值与服务端回算的生效权限，弹窗不关也能连续改。
function AccessControl({
  kind,
  itemName,
  initialSetting,
  initialEffective,
  initialSource,
  pending,
  onSet,
}: {
  kind: "file" | "folder";
  itemName: string;
  initialSetting: AccessSetting;
  initialEffective: AccessLevel;
  initialSource: AccessSource;
  pending: boolean;
  onSet: (setting: AccessSetting) => Promise<{
    effectiveAccess: AccessLevel;
    effectiveSource: AccessSource;
  }>;
}) {
  const [setting, setSetting] = useState<AccessSetting>(initialSetting);
  const [effective, setEffective] = useState<AccessLevel>(initialEffective);
  const [source, setSource] = useState<AccessSource>(initialSource);
  const options: { value: AccessSetting; label: string; desc: string }[] = [
    {
      value: "inherit",
      label: "跟随上级",
      desc:
        kind === "file"
          ? "默认。跟随所在文件夹的权限，根目录文件跟随全局开关。"
          : "默认。子文件夹跟随父文件夹，顶层文件夹跟随全局开关。",
    },
    {
      value: "full",
      label: "全读写",
      desc: "协作者可查看、下载、修改（只读角色仍只能看和下载）。",
    },
    { value: "readonly", label: "只读", desc: "协作者只能查看和下载，不能修改。" },
    {
      value: "off",
      label: "关闭",
      desc: "协作者看不到也打不开这一项；里面单独开放的子项不受影响。",
    },
  ];
  return (
    <div className="mt-4 rounded-[var(--radius)] border border-[var(--border)] px-3 py-3">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Icon d={PATHS.shield} size={16} />
        协作者权限
      </p>
      <p className="text-xs text-[var(--dim)] mt-1">
        当前生效：{ACCESS_LABEL[effective]}（{accessSourceLabel(kind, source)}）。
        单独设置优先于{kind === "file" ? "所在文件夹与全局开关" : "父文件夹与全局开关"}，只有主人能改。
      </p>
      <div role="radiogroup" aria-label={`${itemName} 的协作者权限`} className="mt-2">
        {options.map((opt) => (
          <label
            key={opt.value}
            className="flex items-start gap-3 px-2 py-2 rounded-[var(--radius)] cursor-pointer hover:bg-[var(--surface-alt)] min-h-11"
          >
            <input
              type="radio"
              name={`access-${kind}-${itemName}`}
              aria-label={`协作者权限设为${opt.label}`}
              className="mt-0.5 w-5 h-5 shrink-0 accent-[#b84e2e]"
              checked={setting === opt.value}
              disabled={pending}
              onChange={() => {
                if (setting === opt.value) return;
                const prev = setting;
                setSetting(opt.value);
                onSet(opt.value)
                  .then((res) => {
                    setEffective(res.effectiveAccess);
                    setSource(res.effectiveSource);
                  })
                  .catch(() => setSetting(prev));
              }}
            />
            <span>
              <span className="block text-sm font-medium">{opt.label}</span>
              <span className="block text-xs text-[var(--dim)] mt-0.5">{opt.desc}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

// 文件备注编辑器（文件菜单里）：默认收起只占一行——「备注」加已有
// 内容（没有则「添加备注」），点击才展开文字框、字数统计与保存/
// 取消，保存或取消后收回，不默认占一大块。草稿本地持有，保存才
// 落库；只读时展开后禁用并明示原因。key 带文件 id+备注，换文件
// 或保存后自动重置草稿与收起状态。
function NoteEditor({
  file,
  pending,
  onSave,
}: {
  file: FileItem;
  pending: boolean;
  onSave: (note: string) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState(file.note);
  const [error, setError] = useState("");
  const dirty = draft.trim() !== file.note;
  if (!expanded) {
    return (
      <button
        type="button"
        aria-expanded={false}
        aria-label={file.note ? `备注：${file.note}，点击编辑` : "添加备注，点击编辑"}
        className="mt-2 flex w-full items-center gap-3 rounded-[var(--radius)] px-3 py-3 text-left hover:bg-[var(--surface-alt)]"
        onClick={() => {
          setDraft(file.note);
          setError("");
          setExpanded(true);
        }}
      >
        <span className="shrink-0 text-sm font-medium">备注</span>
        <span className="min-w-0 flex-1 truncate text-sm text-[var(--dim)]">
          {file.note || "添加备注"}
        </span>
        <span className="shrink-0 text-[var(--dim)]">
          <Icon d={PATHS.chevronRight} size={18} />
        </span>
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-[var(--radius)] border border-[var(--border)] px-3 py-3">
      <label htmlFor={`note-${file.id}`} className="block text-sm font-medium">
        备注
      </label>
      <p className="text-xs text-[var(--dim)] mt-0.5">
        显示在列表/网格里，搜索文件名/备注都能找到。
        {!file.canWrite && "当前是只读权限，不能改备注。"}
      </p>
      <textarea
        id={`note-${file.id}`}
        {...FIELDS.setFileNote.note}
        aria-label={`${file.name} 的备注`}
        value={draft}
        disabled={!file.canWrite || pending}
        rows={2}
        autoFocus
        placeholder="给这个文件加一句备注（可清空）"
        onChange={(e) => {
          setDraft(e.target.value);
          setError("");
        }}
        className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)] disabled:opacity-50"
      />
      <div className="mt-1.5 flex items-center gap-2">
        <span className="text-xs text-[var(--dim)] font-mono-num">
          {draft.trim().length}/{NOTE_MAX_CHARS} 字
        </span>
        {error && <span className="text-xs text-[var(--danger)]">{error}</span>}
        <button
          type="button"
          aria-label="取消编辑备注"
          disabled={pending}
          className="ml-auto px-4 py-1.5 rounded-full text-sm text-[var(--dim)] disabled:opacity-45"
          onClick={() => {
            setDraft(file.note);
            setError("");
            setExpanded(false);
          }}
        >
          取消
        </button>
        <button
          type="button"
          aria-label="保存备注"
          disabled={!file.canWrite || pending || !dirty}
          className="px-4 py-1.5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-sm font-medium disabled:opacity-45"
          onClick={() => {
            onSave(draft.trim())
              .then(() => setExpanded(false))
              .catch((err: Error) => setError(err.message));
          }}
        >
          {pending ? "保存中…" : "保存备注"}
        </button>
      </div>
    </div>
  );
}

// ---------- 上传队列 ----------
type QueueStatus = "queued" | "uploading" | "retry-wait" | "done" | "skipped" | "failed" | "discarded";
interface QueueItem {
  key: number;
  file: File;
  folderId: number | null;
  // 去重键带目标文件夹：不同子目录里的同名同大小文件互不误跳
  dedupeKey: string;
  status: QueueStatus;
  uploadedBytes: number;
  attempts: number;
  message: string;
  fileId: number | null;
  cancelled: boolean;
  // 传输页用：暂停（停在分片之间）、当前速度、所属批次（胶囊总进度口径）
  paused: boolean;
  pauseWaiters: (() => void)[];
  speed: number;
  batch: number;
}

class PermanentError extends Error {}
class CancelledError extends Error {}

let queueKeySeq = 1;

function wakeQueueItem(item: QueueItem) {
  const waiters = item.pauseWaiters.splice(0);
  for (const wake of waiters) wake();
}

async function uploadOne(item: QueueItem, bump: () => void): Promise<"done" | "skipped"> {
  const { file } = item;
  if (file.size > MAX_FILE_SIZE) {
    throw new PermanentError(`超过单文件上限 2 GB（${formatSize(file.size)}），已拒绝`);
  }
  if (
    file.name.includes("/") ||
    file.name.includes("\\") ||
    file.name.trim() === "." ||
    file.name.trim() === ".."
  ) {
    throw new PermanentError(`文件名「${file.name}」含路径分隔符或 .. 段，已拒绝上传`);
  }
  const mime = file.type || "application/octet-stream";
  // 小文件先直传，失败自动切分片
  if (file.size <= CHUNK_SIZE && item.fileId === null) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const hash = await sha256Hex(bytes);
      const res = await api.directUpload({
        name: file.name,
        size: file.size,
        mime,
        folderId: item.folderId,
        sha256: hash,
        dataBase64: bytesToBase64(bytes),
      });
      if (res.status === "skipped") {
        item.message = res.reason ?? "同名同大小，已自动跳过";
        return "skipped";
      }
      item.fileId = res.fileId;
      item.uploadedBytes = file.size;
      bump();
      return "done";
    } catch (err) {
      if (item.cancelled) throw new CancelledError("已取消");
      item.message = `直传失败（${err instanceof Error ? err.message : "未知错误"}），改走分片上传…`;
      bump();
    }
  }
  const init = await api.initUpload({
    name: file.name,
    size: file.size,
    mime,
    folderId: item.folderId,
  });
  if (init.status === "skipped" || init.fileId === null) {
    item.message = init.reason ?? "同名同大小，已自动跳过";
    return "skipped";
  }
  item.fileId = init.fileId;
  const chunkCount = file.size === 0 ? 1 : Math.ceil(file.size / CHUNK_SIZE);
  const existing = new Set(init.existingChunks);
  item.uploadedBytes = [...existing].reduce(
    (sum, idx) => sum + Math.min(CHUNK_SIZE, file.size - idx * CHUNK_SIZE),
    0,
  );
  if (existing.size > 0) item.message = `断点续传：已传 ${existing.size}/${chunkCount} 片`;
  bump();
  for (let idx = 0; idx < chunkCount; idx += 1) {
    if (existing.has(idx)) continue;
    // 暂停停在分片之间（与 box 版一致）；取消唤醒后在这里退出清理
    while (item.paused && !item.cancelled) {
      await new Promise<void>((resolve) => item.pauseWaiters.push(resolve));
    }
    if (item.cancelled) throw new CancelledError("已取消");
    const slice = file.slice(idx * CHUNK_SIZE, Math.min(file.size, (idx + 1) * CHUNK_SIZE));
    const bytes = new Uint8Array(await slice.arrayBuffer());
    const hash = await sha256Hex(bytes);
    await api.uploadChunk({
      fileId: init.fileId,
      idx,
      sha256: hash,
      dataBase64: bytesToBase64(bytes),
    });
    item.uploadedBytes += bytes.length;
    bump();
  }
  if (item.cancelled) throw new CancelledError("已取消");
  await api.completeUpload({ fileId: init.fileId });
  item.uploadedBytes = file.size;
  bump();
  return "done";
}

// ---------- 下载引擎：进度弹窗 + 暂停/继续/取消 ----------
// 暂停在分片之间生效（正在传的那一片传完并校验后停住），取消立即放弃
// 后续分片、丢弃已下内容。同一时间只跑一个下载，避免进度互相覆盖。
interface DownloadState {
  title: string;
  current: string;
  done: number;
  total: number;
  paused: boolean;
  phase: "downloading" | "packing" | "saving";
  fileIndex: number;
  fileCount: number;
}

interface DownloadControl {
  paused: boolean;
  cancelled: boolean;
  waiters: (() => void)[];
}

class DownloadCancelledError extends Error {
  constructor() {
    super("已取消下载");
  }
}

function wakeDownload(control: DownloadControl) {
  const waiters = control.waiters.splice(0);
  for (const wake of waiters) wake();
}

// 每片下载前过这道闸：取消抛错，暂停则挂起等继续/取消唤醒。
async function downloadGate(control: DownloadControl): Promise<void> {
  while (control.paused && !control.cancelled) {
    await new Promise<void>((resolve) => control.waiters.push(resolve));
  }
  if (control.cancelled) throw new DownloadCancelledError();
}

// ---------- 传输页（与 box 版一致）：上传与下载共用一张任务表 ----------
type TransferStatus =
  | "waiting"
  | "active"
  | "paused"
  | "done"
  | "failed"
  | "cancelled"
  | "skipped";
type TransferTab = "all" | "up" | "down" | "done" | "failed";
const TRANSFER_TABS: { key: TransferTab; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "up", label: "上传" },
  { key: "down", label: "下载" },
  { key: "done", label: "已完成" },
  { key: "failed", label: "已失败" },
];
const TRANSFER_LABEL: Record<TransferStatus, string> = {
  waiting: "等待中",
  active: "传输中",
  paused: "已暂停",
  done: "已完成",
  failed: "失败",
  cancelled: "已取消",
  skipped: "重复跳过",
};
interface TransferTaskView {
  id: string;
  seq: number;
  dir: "up" | "down";
  name: string;
  size: number;
  done: number;
  status: TransferStatus;
  note: string;
  speed: number;
  running: boolean;
  paused: boolean;
  actionsDisabled?: boolean;
  onToggle?: () => void;
  onCancel?: () => void;
}
// 页签口径同 box：上传/下载只列进行中，已失败含失败/取消/跳过
function transferInTab(t: TransferTaskView, tab: TransferTab): boolean {
  if (tab === "all") return true;
  if (tab === "up") return t.dir === "up" && t.running;
  if (tab === "down") return t.dir === "down" && t.running;
  if (tab === "done") return t.status === "done";
  return t.status === "failed" || t.status === "cancelled" || t.status === "skipped";
}
// 下载任务记录：与进度弹窗同步，结束后保留在传输页直到手动清除
interface DownloadTaskRecord {
  key: number;
  name: string;
  size: number;
  done: number;
  status: "active" | "paused" | "done" | "failed" | "cancelled";
  note: string;
  speed: number;
}

type View = "files" | "recent" | "starred" | "trash" | "storage" | "transfers";
// 三点菜单锚点：桌面版下拉贴着按钮定位（按钮的视口矩形）
interface MenuAnchor {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
type Modal =
  | { type: "new" }
  | { type: "folder" }
  | { type: "move"; fileIds: number[]; folderIds: number[] }
  | { type: "copy"; fileIds: number[]; folderIds: number[] }
  | { type: "rename"; file?: FileItem; folder?: FolderItem }
  | { type: "batchRename" }
  | { type: "textfile" }
  | { type: "folderAccess" }
  | { type: "item"; file?: FileItem; folder?: FolderItem; anchor?: MenuAnchor | null }
  | { type: "itemAccess"; file?: FileItem; folder?: FolderItem; anchor?: MenuAnchor | null }
  | { type: "itemDetail"; file?: FileItem; folder?: FolderItem; anchor?: MenuAnchor | null }
  | {
      type: "confirm";
      title: string;
      body: string;
      confirmLabel: string;
      danger?: boolean;
      hideCancel?: boolean;
      // 保存卡等三选一场景：取消按钮可改名并带回调，另加一个
      // 中间备选按钮；普通确认不传，仍是「取消/确认」两键。
      cancelLabel?: string;
      onCancel?: () => void;
      extraLabel?: string;
      onExtra?: () => void;
      onConfirm: () => void;
    }
  | { type: "integrity"; running: boolean; results: { name: string; ok: boolean; detail: string }[] }
  | null;

// 批量重命名预览项：打开弹窗时从选中项快照，顺序即编号顺序，可手动调序。
// ext 含点（如 .jpg），文件保留、文件夹为空串（整名替换）。
interface BatchRenameItem {
  key: string;
  kind: "file" | "folder";
  id: number;
  name: string;
  ext: string;
}

interface Preview {
  file: FileItem;
  kind: "text" | "image" | "pdf" | "audio" | "video" | "other";
  // 图片连续预览：打开时同列图片的顺序快照（含当前张），非图片为空。
  gallery: FileItem[];
  loading: boolean;
  error: string;
  text: string;
  encoding: string;
  nextOffset: number | null;
  totalChars: number;
  url: string;
  objectUrl: boolean;
  // 原图加载中先顶上的已有缩略图（网格里下载过的），原图到了换 url
  thumbUrl: string;
  // 加载进度（文本按字符、图片/PDF 按字节）；total=0 表示还没拿到总量
  progressDone: number;
  progressTotal: number;
  progressLabel: string;
  cancelled: boolean;
  loadingMore: boolean;
  // 在线编辑：草稿与已加载全文分离，保存冲突/失败时草稿不丢
  editing: boolean;
  draft: string;
  saving: boolean;
  editError: string;
  confirmDiscard: boolean;
}

// 网格缩略图：小图片（≤3 MB、单分片内）取真图，对象 URL 按文件缓存复用；
// 大图/失败回落图标占位，不为缩略图把大文件整份拉下来。
const thumbCache = new Map<number, Promise<string | null>>();
// 取第 0 片拼成对象 URL 并缓存：网格缩略图与小图片预览共用
// （≤4 MiB 时第 0 片就是整张原图，预览直接拿它秒显，不再重复下载）。
// 只对 ≤4 MiB 的文件取整片：更大的文件整片 base64 会超协作者 peer 通道
// 单次响应上限，一律不发整片请求，返回 null 由调用方走 fetchFileBytes
// 子范围拼回（4–8 MiB 单分片图片也走那条）。
function loadThumbUrl(file: FileItem): Promise<string | null> {
  if (file.size > DOWNLOAD_RANGE_SIZE) return Promise.resolve(null);
  let pending = thumbCache.get(file.id);
  if (!pending) {
    pending = (async () => {
      try {
        const res = await api.downloadChunk({
          fileId: file.id,
          idx: 0,
          offset: 0,
          length: Math.max(1, file.size),
        });
        const bytes = base64ToBytes(res.dataBase64);
        if (bytes.length !== file.size) throw new Error("缩略图大小不符");
        return URL.createObjectURL(
          new Blob([bytes as BlobPart], { type: file.mime || "image/jpeg" }),
        );
      } catch {
        thumbCache.delete(file.id);
        return null;
      }
    })();
    thumbCache.set(file.id, pending);
  }
  return pending;
}
// 预览原图会话缓存：看过/预加载过的多分片图片对象 URL 留着，
// 滑回、重开秒显不再重复下载。按总字节封顶，超了淘汰最旧的。
interface PreviewImageEntry {
  updatedAt: string;
  size: number;
  url: string | null;
  promise: Promise<string>;
}
const previewImageCache = new Map<number, PreviewImageEntry>();
const PREVIEW_CACHE_MAX_BYTES = 192 * 1024 * 1024;
function evictPreviewImageCache(keepId: number) {
  let total = 0;
  for (const e of previewImageCache.values()) total += e.size;
  for (const [id, e] of previewImageCache) {
    if (total <= PREVIEW_CACHE_MAX_BYTES) break;
    if (id === keepId || e.url === null) continue;
    if (e.url) URL.revokeObjectURL(e.url);
    previewImageCache.delete(id);
    total -= e.size;
  }
}
function ImageThumb({ file }: { file: FileItem }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (file.size > 3 * 1024 * 1024 || file.status !== "ready") return;
    let alive = true;
    void loadThumbUrl(file).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [file]);
  if (!url) {
    return (
      <span className="flex h-full w-full animate-pulse items-center justify-center text-[var(--dim)]">
        <Icon d={PATHS.image} size={40} />
      </span>
    );
  }
  return <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />;
}

export function App() {
  const queryClient = useQueryClient();
  // 协作者在场时靠它接收他人改动并自动刷新（主人与 sisi 互相实时可见）。
  useSpaceViewer();
  const [view, setView] = useState<View>("files");
  const [folderId, setFolderId] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<Modal>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  // 图片全屏灯箱：上下工具栏显隐（点图片切换）、双击放大倍数与平移量；
  // 换张时自动复位（见下方 effect）。
  const [previewChrome, setPreviewChrome] = useState(true);
  const [previewZoom, setPreviewZoom] = useState<{ scale: number; x: number; y: number }>({
    scale: 1,
    x: 0,
    y: 0,
  });
  const [toast, setToast] = useState("");
  const [folderName, setFolderName] = useState("");
  const [folderNameError, setFolderNameError] = useState("");
  const [transferTarget, setTransferTarget] = useState<number | null>(null);
  // 新建弹窗原样四项，上传/新建都进当前文件夹；弹窗内不放说明文字，
  // 取消/失败只给简短 toast。
  const openNewModal = () => setModal({ type: "new" });
  const [dragging, setDragging] = useState(false);
  // 传输页页签（全部/上传/下载/已完成/已失败，与 box 版一致）
  const [transferTab, setTransferTab] = useState<TransferTab>("all");
  const [downloadState, setDownloadState] = useState<DownloadState | null>(null);
  const downloadControlRef = useRef<DownloadControl | null>(null);
  const downloadRecordsRef = useRef<DownloadTaskRecord[]>([]);
  const activeDownloadRecordRef = useRef<DownloadTaskRecord | null>(null);
  // 排序默认名称、文件夹在前；排序与视图状态记住（localStorage）
  const [sortKey, setSortKey] = useState<SortKey>(loadSortPref);
  // 顶部下拉菜单（我的文件/类型/排序/授权/更多），同一时间只开一个，点外/Esc 关闭。
  // 面板用 fixed 定位到按钮锚点并夹紧在视口内，避免被顶部栏/卡片遮挡或溢出屏幕。
  const [topMenu, setTopMenu] = useState<null | "view" | "type" | "sort" | "access" | "more">(null);
  const [topMenuAnchor, setTopMenuAnchor] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>(null);
  const toggleTopMenu = (
    menu: "view" | "type" | "sort" | "access" | "more",
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTopMenuAnchor({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    setTopMenu((prev) => (prev === menu ? null : menu));
  };
  // 面板锚点是打开瞬间的位置：窗口缩放直接关；手机顶部栏不吸顶，页面滚动后
  // 按钮会离开锚点，也关（面板内部滚动不算；桌面吸顶栏滚动不影响锚点）。
  useEffect(() => {
    if (!topMenu) return;
    const onResize = () => setTopMenu(null);
    const onScroll = (e: Event) => {
      const t = e.target;
      if (t instanceof Element && t.closest("[data-top-menu-panel]")) return;
      if (window.innerWidth < 1024) setTopMenu(null);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [topMenu]);
  const [layout, setLayout] = useState<"list" | "grid">(() =>
    loadPref<"list" | "grid">("fs-layout", "list", ["list", "grid"]),
  );
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  // 桌面（≥640px）三点菜单锚定下拉，移动端底部抽屉
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState("");
  // 批量重命名：预览顺序/前缀/起始序号/序号位数/失败报告/拖拽中的项
  const [batchRenameItems, setBatchRenameItems] = useState<BatchRenameItem[]>([]);
  const [batchPrefix, setBatchPrefix] = useState("");
  const [batchStart, setBatchStart] = useState("1");
  const [batchDigits, setBatchDigits] = useState(3);
  const [batchRenameNote, setBatchRenameNote] = useState("");
  const [batchDragKey, setBatchDragKey] = useState<string | null>(null);
  const [textFileName, setTextFileName] = useState("");
  const [textFileContent, setTextFileContent] = useState("");
  const [textFileError, setTextFileError] = useState("");
  useEffect(() => savePref("fs-sort", sortKey), [sortKey]);
  // Esc 关闭三点菜单/排序菜单/新建/移动/权限等菜单类弹窗（表单与删除确认不关，防误触）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (topMenu) {
        setTopMenu(null);
        return;
      }
      if (
        modal &&
        (modal.type === "item" ||
          modal.type === "itemAccess" ||
          modal.type === "itemDetail" ||
          modal.type === "new" ||
          modal.type === "move" ||
          modal.type === "copy" ||
          modal.type === "folderAccess")
      ) {
        setModal(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, topMenu]);
  // 打开三点菜单：记下按钮位置，桌面版下拉锚定它，移动版走底部抽屉
  const openItemMenu = useCallback(
    (
      e: React.MouseEvent<HTMLButtonElement>,
      item: { file?: FileItem; folder?: FolderItem },
    ) => {
      const r = e.currentTarget.getBoundingClientRect();
      setModal({
        type: "item",
        ...item,
        anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
      });
    },
    [],
  );
  useEffect(() => savePref("fs-layout", layout), [layout]);

  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string, durationMs = 4500) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), durationMs);
  }, []);

  const invalidateAll = useCallback(() => {
    void queryClient.invalidateQueries();
  }, [queryClient]);

  // 记录打开（预览/下载）并失效最近查询：服务端也会广播失效，
  // 本地再兜一层，免得回到「最近使用」还看旧缓存。
  const recordOpened = useCallback(
    (fileId: number) => {
      void api
        .touchFile({ fileId })
        .then(() => queryClient.invalidateQueries({ queryKey: ["recent"] }))
        .catch(() => undefined);
    },
    [queryClient],
  );

  // ---------- 协作者权限：全局开关 + 文件夹/文件单独设置（只有主人能改） ----------
  const accessQuery = useQuery({
    queryKey: ["accessSettings"],
    queryFn: () => api.getAccessSettings({}),
  });
  const access = accessQuery.data;
  const isOwner = access?.canManage ?? false;
  // 按全局开关能否写（根目录口径）；单独设置的位置以各自生效权限为准。
  const globalCanWrite = access?.canWrite ?? false;
  const setAccessMut = useMutation({
    mutationFn: (collaboratorAccess: "full" | "readonly" | "off") =>
      api.setAccessSettings({ collaboratorAccess }),
    onSuccess: (res) =>
      showToast(
        `全局协作者权限已设为${
          res.collaboratorAccess === "full"
            ? "全读写"
            : res.collaboratorAccess === "readonly"
              ? "只读"
              : "关闭"
        }，立即生效（单独设置的文件夹/文件不受影响）`,
      ),
    onError: (err: Error) => showToast(`操作失败：${err.message}`),
    onSettled: invalidateAll,
  });
  const setItemAccessMut = useMutation({
    mutationFn: (args: {
      fileId: number | null;
      folderId: number | null;
      collaboratorAccess: AccessSetting;
      itemName: string;
    }) =>
      api.setItemAccess({
        fileId: args.fileId,
        folderId: args.folderId,
        collaboratorAccess: args.collaboratorAccess,
      }),
    onSuccess: (res, args) =>
      showToast(
        `「${args.itemName}」协作者权限当前生效：${ACCESS_LABEL[res.effectiveAccess]}，立即生效`,
      ),
    onError: (err: Error) => showToast(`操作失败：${err.message}`),
    onSettled: invalidateAll,
  });
  // 上传位置能否写（当前文件夹的生效权限在数据区算好后写入这个 ref，
  // 上传队列在它之前定义，靠 ref 读最新值；文件夹上传刚建的子文件夹
  // 不在已知列表里，按可写放行，服务端兜底拦截）。
  const uploadGateRef = useRef<(targetFolderId: number | null) => boolean>(() => true);

  // ---------- 上传队列引擎：2 路并发，失败排队尾退避重试 ----------
  const queueRef = useRef<QueueItem[]>([]);
  const [queueVersion, setQueueVersion] = useState(0);
  const bumpQueue = useCallback(() => setQueueVersion((v) => v + 1), []);
  const workersRef = useRef(0);
  const seenRef = useRef<Set<string>>(new Set());
  // 文件夹批量入队进行中计数：建目录/分组入队没结束前不判「全部传完」，
  // 免得先入队的文件传完就误报完成、面板闪关。
  const enqueueBatchDepthRef = useRef(0);
  // 批次序号（后台胶囊总进度口径）与已汇总 toast 过的记录（记录保留在
  // 传输页直到手动清除，汇总只报新结束的那批，不重复报旧记录）。
  const batchSeqRef = useRef(0);
  const toastedKeysRef = useRef<Set<number>>(new Set());

  const processItem = useCallback(
    async (item: QueueItem) => {
      item.status = "uploading";
      item.attempts += 1;
      bumpQueue();
      try {
        const result = await uploadOne(item, bumpQueue);
        item.status = result;
        item.paused = false;
        item.speed = 0;
        if (result === "done") item.message = "上传完成";
        // 传完/跳过后释放去重键，之后再选同一文件还能正常入队
        // （同文件夹同名同大小由服务端判跳过，不靠这里拦）。
        seenRef.current.delete(item.dedupeKey);
        bumpQueue();
        invalidateAll();
      } catch (err) {
        if (err instanceof CancelledError || item.cancelled) {
          item.status = "discarded";
          item.paused = false;
          item.speed = 0;
          item.message = "已取消，未完成分片已清理";
          seenRef.current.delete(item.dedupeKey);
          if (item.fileId !== null) {
            await api.abortUpload({ fileId: item.fileId }).catch(() => undefined);
            item.fileId = null;
          }
          bumpQueue();
          invalidateAll();
          return;
        }
        const reason = err instanceof Error ? err.message : "未知错误";
        const retriesUsed = item.attempts - 1;
        if (!(err instanceof PermanentError) && retriesUsed < RETRY_DELAYS.length) {
          const delay = RETRY_DELAYS[retriesUsed] as number;
          item.status = "retry-wait";
          item.message = `失败：${reason}。${delay / 1000} 秒后排队尾重试（第 ${retriesUsed + 1}/3 次）`;
          bumpQueue();
          window.setTimeout(() => {
            if (item.status !== "retry-wait") return;
            item.status = "queued";
            // 排到队尾
            queueRef.current = [...queueRef.current.filter((q) => q !== item), item];
            bumpQueue();
            ensureWorkers();
          }, delay);
        } else {
          item.status = "failed";
          item.paused = false;
          item.speed = 0;
          item.message = `上传失败，未完成分片已清理。原因：${reason}`;
          seenRef.current.delete(item.dedupeKey);
          if (item.fileId !== null) {
            await api.abortUpload({ fileId: item.fileId }).catch(() => undefined);
            item.fileId = null;
          }
          bumpQueue();
          invalidateAll();
        }
      }
    },
    [bumpQueue, invalidateAll],
  );

  const ensureWorkers = useCallback(() => {
    while (workersRef.current < 2) {
      const next = queueRef.current.find((q) => q.status === "queued" && !q.paused);
      if (!next) return;
      workersRef.current += 1;
      void processItem(next).finally(() => {
        workersRef.current -= 1;
        ensureWorkers();
      });
    }
  }, [processItem]);

  // 返回真正入队的文件数（去重跳过的不算）；被只读闸拦下返回 0。
  const enqueueFiles = useCallback(
    (files: File[], targetFolderId: number | null): number => {
      if (files.length === 0) return 0;
      if (!uploadGateRef.current(targetFolderId)) {
        showToast("当前文件夹只读，不能上传");
        return 0;
      }
      // 后台上传：不弹面板，左下角胶囊显示进度，点传输图标看传输页。
      // 没有进行中任务时新开一批，胶囊总进度只算本批。
      const activeItem = queueRef.current.find(
        (q) => q.status === "queued" || q.status === "uploading" || q.status === "retry-wait",
      );
      if (!activeItem) batchSeqRef.current += 1;
      const batch = activeItem ? activeItem.batch : batchSeqRef.current;
      const items: QueueItem[] = files.map((file) => {
        const dedupeKey = `${targetFolderId ?? "root"}\n${file.name}\n${file.size}`;
        const dupInBatch = seenRef.current.has(dedupeKey);
        if (!dupInBatch) seenRef.current.add(dedupeKey);
        return {
          key: queueKeySeq++,
          file,
          folderId: targetFolderId,
          dedupeKey,
          status: dupInBatch ? ("skipped" as const) : ("queued" as const),
          uploadedBytes: 0,
          attempts: 0,
          message: dupInBatch ? "本批已有同名同大小文件，自动跳过" : "排队中",
          fileId: null,
          cancelled: false,
          paused: false,
          pauseWaiters: [],
          speed: 0,
          batch,
        };
      });
      queueRef.current = [...queueRef.current, ...items];
      bumpQueue();
      ensureWorkers();
      return items.filter((i) => i.status === "queued").length;
    },
    [bumpQueue, ensureWorkers, showToast],
  );

  const togglePauseItem = useCallback(
    (item: QueueItem) => {
      if (
        item.status !== "queued" &&
        item.status !== "uploading" &&
        item.status !== "retry-wait"
      ) {
        return;
      }
      item.paused = !item.paused;
      if (item.paused) {
        item.speed = 0;
      } else {
        wakeQueueItem(item);
        ensureWorkers();
      }
      bumpQueue();
    },
    [bumpQueue, ensureWorkers],
  );

  const discardItem = useCallback(
    (item: QueueItem) => {
      item.cancelled = true;
      item.paused = false;
      item.speed = 0;
      wakeQueueItem(item);
      seenRef.current.delete(item.dedupeKey);
      if (item.status === "queued" || item.status === "retry-wait") {
        item.status = "discarded";
        item.message = "已取消";
        if (item.fileId !== null) {
          void api.abortUpload({ fileId: item.fileId }).catch(() => undefined);
          item.fileId = null;
        }
        bumpQueue();
        invalidateAll();
      } else if (item.status === "uploading") {
        item.message = "正在取消…";
        bumpQueue();
      }
    },
    [bumpQueue, invalidateAll],
  );

  const isQueueActive = useCallback(
    (q: QueueItem) =>
      q.status === "queued" || q.status === "uploading" || q.status === "retry-wait",
    [],
  );

  // 全部传完 toast 汇总（口径同 box）；记录保留在传输页直到手动清除，
  // 汇总只报新结束的那批，旧记录不重复报。
  useEffect(() => {
    const q = queueRef.current;
    if (q.length === 0 || enqueueBatchDepthRef.current > 0) return;
    if (q.some(isQueueActive)) return;
    const fresh = q.filter((i) => !toastedKeysRef.current.has(i.key));
    if (fresh.length === 0) return;
    const timer = window.setTimeout(() => {
      const cur = queueRef.current;
      if (cur.some(isQueueActive) || enqueueBatchDepthRef.current > 0) return;
      const nowFresh = cur.filter((i) => !toastedKeysRef.current.has(i.key));
      if (nowFresh.length === 0) return;
      for (const i of nowFresh) toastedKeysRef.current.add(i.key);
      const done = nowFresh.filter((i) => i.status === "done").length;
      const skipped = nowFresh.filter((i) => i.status === "skipped").length;
      const failed = nowFresh.filter((i) => i.status === "failed").length;
      if (done + skipped + failed > 0) {
        showToast(
          `上传完成：成功 ${done}，重复跳过 ${skipped}，失败 ${failed}${
            failed > 0 ? "（点传输图标看原因）" : ""
          }`,
        );
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [queueVersion, isQueueActive, showToast]);

  // 传输速度采样：每 500ms 按已传字节差算速度（上传/下载共用），
  // 有进行中任务时顺带刷新传输页与后台胶囊的进度。
  const speedSampleRef = useRef<Map<string, { bytes: number; at: number }>>(new Map());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const sample = (id: string, bytes: number, running: boolean): number => {
        const prev = speedSampleRef.current.get(id);
        speedSampleRef.current.set(id, { bytes, at: now });
        if (!running || !prev || now - prev.at < 400) return 0;
        return Math.max(0, ((bytes - prev.bytes) * 1000) / (now - prev.at));
      };
      let anyActive = false;
      for (const item of queueRef.current) {
        if (item.status === "uploading" && !item.paused) {
          anyActive = true;
          item.speed = sample(`up-${item.key}`, item.uploadedBytes, true);
        } else if (item.status === "queued" || item.status === "retry-wait") {
          anyActive = true;
        }
      }
      const rec = activeDownloadRecordRef.current;
      if (rec && (rec.status === "active" || rec.status === "paused")) {
        anyActive = true;
        rec.speed =
          rec.status === "active" ? sample(`down-${rec.key}`, rec.done, true) : 0;
      }
      if (anyActive) bumpQueue();
    }, 500);
    return () => window.clearInterval(timer);
  }, [bumpQueue]);

  // 上传中申请屏幕常亮，防息屏把传输掐断；传完释放。切到别的 App
  // 回来（visibilitychange）自动续跑队列，排队/等待重试的不用手动点。
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  useEffect(() => {
    const active = queueRef.current.some(isQueueActive);
    if (active && !wakeLockRef.current) {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (type: "screen") => Promise<{ release: () => Promise<void> }>;
        };
      };
      nav.wakeLock
        ?.request("screen")
        .then((sentinel) => {
          if (queueRef.current.some(isQueueActive)) {
            wakeLockRef.current = sentinel;
          } else {
            void sentinel.release().catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }
    if (!active && wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
    }
  }, [queueVersion, isQueueActive]);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") ensureWorkers();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [ensureWorkers]);

  // ---------- 文件选择器 ----------
  // 点按直达 input 本身调起选择器（桌面/手机同路，文件夹走
  // webkitdirectory 保留目录结构）；showDirectoryPicker 只在 input
  // 不支持选文件夹时兜底。取消/被拦截只给简短 toast，弹窗里不堆说明。
  type PickerKind = "file" | "folder";
  const pickerRef = useRef<{
    startedAt: number;
    blurred: boolean;
    kind: PickerKind;
    timer: number;
  } | null>(null);

  const clearPicker = useCallback(() => {
    if (pickerRef.current) window.clearTimeout(pickerRef.current.timer);
    pickerRef.current = null;
  }, []);

  const onPickerLabelClick = useCallback(
    (kind: PickerKind = "file") => {
      clearPicker();
      const timer = window.setTimeout(() => {
        const p = pickerRef.current;
        if (p && !p.blurred) {
          pickerRef.current = null;
          showToast("选择器没打开，请再点一次");
        }
      }, 4000);
      pickerRef.current = { startedAt: Date.now(), blurred: false, kind, timer };
    },
    [clearPicker, showToast],
  );

  useEffect(() => {
    const onLeave = () => {
      if (pickerRef.current) pickerRef.current.blurred = true;
    };
    const onReturn = () => {
      const p = pickerRef.current;
      if (!p || !p.blurred) return;
      window.setTimeout(() => {
        if (pickerRef.current !== p) return;
        clearPicker();
        showToast(Date.now() - p.startedAt < 600 ? "选择器没打开，请再点一次" : "已取消选择");
      }, 500);
    };
    const onVisibility = () => {
      if (document.hidden) onLeave();
      else onReturn();
    };
    window.addEventListener("blur", onLeave);
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [clearPicker, showToast]);

  const onPickerChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files ? Array.from(event.target.files) : [];
      event.target.value = "";
      clearPicker();
      if (files.length > 0) {
        setModal(null);
        setView("files");
        enqueueFiles(files, folderId);
      } else {
        showToast("没有选到文件");
      }
    },
    [clearPicker, enqueueFiles, folderId, showToast],
  );

  // 上传整个文件夹：以当前文件夹为根，按相对路径逐级建目录（服务端同名
  // 幂等），再按目标子文件夹分组入队，保留目录结构。emptyDirs 是
  // showDirectoryPicker 读到的全部目录（含空文件夹），input 路径传空数组。
  // 逐项隔离失败：一个子目录建失败只丢它下面的文件，其余照常入队；
  // 选完立刻关弹窗，后台胶囊显示进度，点传输图标看传输页。
  const enqueueFolderEntriesInner = useCallback(
    async (
      entries: { file: File; relPath: string }[],
      emptyDirs: string[],
    ): Promise<void> => {
      if (!uploadGateRef.current(folderId)) {
        showToast("当前文件夹只读，不能上传");
        return;
      }
      setModal(null);
      setView("files");
      const dirIds = new Map<string, number | null>([["", folderId]]);
      const failedDirs = new Map<string, string>();
      const ensureDir = async (dirPath: string): Promise<number | null> => {
        const cached = dirIds.get(dirPath);
        if (cached !== undefined) return cached;
        const failed = failedDirs.get(dirPath);
        if (failed) throw new Error(failed);
        const parts = dirPath.split("/").filter(Boolean);
        let parentId: number | null = folderId;
        let pathKey = "";
        for (const dir of parts) {
          pathKey = pathKey ? `${pathKey}/${dir}` : dir;
          const hit = dirIds.get(pathKey);
          if (hit !== undefined) {
            parentId = hit;
            continue;
          }
          const hitFail = failedDirs.get(pathKey);
          if (hitFail) throw new Error(hitFail);
          try {
            const res = await api.createFolder({ name: dir, parentId });
            parentId = res.folder.id;
            dirIds.set(pathKey, parentId);
          } catch (err) {
            failedDirs.set(pathKey, err instanceof Error ? err.message : "未知错误");
            throw err;
          }
        }
        return parentId;
      };
      const badPath = (path: string) =>
        path
          .split("/")
          .filter(Boolean)
          .some((part) => part === "." || part === ".." || part.includes("\\"));
      let failed = 0;
      let firstError = "";
      const noteFail = (err: unknown) => {
        failed += 1;
        if (!firstError) firstError = err instanceof Error ? err.message : "未知错误";
      };
      // 先建全部目录（含空文件夹），建失败的只记数不中断
      for (const dirPath of [...emptyDirs].sort(
        (a, b) => a.split("/").length - b.split("/").length,
      )) {
        if (badPath(dirPath)) {
          noteFail(new Error(`路径「${dirPath}」不合法`));
          continue;
        }
        try {
          await ensureDir(dirPath);
        } catch (err) {
          noteFail(err);
        }
      }
      const byParent = new Map<number | null, File[]>();
      for (const entry of entries) {
        if (badPath(entry.relPath)) {
          noteFail(new Error(`路径「${entry.relPath}」不合法`));
          continue;
        }
        try {
          const dirs = entry.relPath.split("/").filter(Boolean).slice(0, -1);
          const parentId = await ensureDir(dirs.join("/"));
          const list = byParent.get(parentId) ?? [];
          list.push(entry.file);
          byParent.set(parentId, list);
        } catch (err) {
          noteFail(err);
        }
      }
      let queued = 0;
      for (const [parentId, files] of byParent) {
        const accepted = enqueueFiles(files, parentId);
        queued += accepted;
        if (accepted === 0 && files.length > 0) {
          failed += files.length;
          if (!firstError) firstError = "目标文件夹只读";
        }
      }
      if (queued > 0) {
        showToast(`已加入上传队列：${queued} 个文件`);
      } else if (entries.length > 0 && failed === 0) {
        showToast("没有新文件加入队列（同名同大小已跳过）");
      } else if (entries.length === 0 && emptyDirs.length > 0 && failed === 0) {
        showToast("已新建空文件夹");
      }
      if (failed > 0) {
        showToast(`${failed} 项未能加入上传队列${firstError ? `：${firstError}` : ""}`);
      }
      invalidateAll();
    },
    [enqueueFiles, folderId, invalidateAll, showToast],
  );

  // 文件夹批量入队期间挂起「全部传完自动消失」判定，入队结束再放行。
  const enqueueFolderEntries = useCallback(
    async (
      entries: { file: File; relPath: string }[],
      emptyDirs: string[],
    ): Promise<void> => {
      enqueueBatchDepthRef.current += 1;
      try {
        await enqueueFolderEntriesInner(entries, emptyDirs);
      } finally {
        enqueueBatchDepthRef.current -= 1;
        bumpQueue();
      }
    },
    [bumpQueue, enqueueFolderEntriesInner],
  );

  // input 路径（webkitdirectory）：选回的文件带 webkitRelativePath 才算真
  // 选了文件夹；没有相对路径说明选择器只给了文件，按多选文件上传并明示。
  const handleFolderFiles = useCallback(
    (files: File[]) => {
      clearPicker();
      if (files.length === 0) {
        showToast("没有选到文件");
        return;
      }
      const entries = files.map((file) => ({
        file,
        relPath:
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
      }));
      if (!entries.some((e) => e.relPath.includes("/"))) {
        setModal(null);
        setView("files");
        enqueueFiles(files, folderId);
        showToast("已按多选文件上传（未保留目录结构）");
        return;
      }
      void enqueueFolderEntries(entries, []);
    },
    [clearPicker, enqueueFiles, enqueueFolderEntries, folderId, showToast],
  );

  const onFolderPickerChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files ? Array.from(event.target.files) : [];
      event.target.value = "";
      handleFolderFiles(files);
    },
    [handleFolderFiles],
  );

  // showDirectoryPicker 不可用/抛错时的回退：临时挂一个兼容的
  // input[webkitdirectory] 并直接 click 调起（透明但不是 display:none）。
  const fallbackFolderInput = useCallback(() => {
    onPickerLabelClick("folder");
    try {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      if (SUPPORTS_DIRECTORY_PICKER) {
        input.setAttribute("webkitdirectory", "");
        input.setAttribute("directory", "");
        (input as HTMLInputElement & { webkitdirectory?: boolean }).webkitdirectory = true;
      }
      input.setAttribute("aria-label", "选择要上传的文件夹");
      input.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;height:1px;opacity:0;";
      input.addEventListener("change", () => {
        const files = input.files ? Array.from(input.files) : [];
        input.remove();
        handleFolderFiles(files);
      });
      input.addEventListener("cancel", () => {
        input.remove();
        clearPicker();
        showToast("已取消选择");
      });
      document.body.appendChild(input);
      input.click();
    } catch (err) {
      clearPicker();
      showToast(`打开选择器失败：${err instanceof Error ? err.message : "未知错误"}`);
    }
  }, [clearPicker, handleFolderFiles, onPickerLabelClick, showToast]);

  // showDirectoryPicker 兜底路径（仅 input 不支持选文件夹时）：递归读
  // 全部文件与子目录（含空文件夹），相对路径以所选文件夹名为根。
  // 读不到文件时明示失败，不假装空文件夹；异常回退兼容 input。
  const onPickDirectory = useCallback(async () => {
    if (!uploadGateRef.current(folderId)) {
      showToast("当前文件夹只读，不能上传");
      return;
    }
    onPickerLabelClick("folder");
    const picker = (
      window as Window & { showDirectoryPicker?: () => Promise<DirHandleLike> }
    ).showDirectoryPicker;
    if (typeof picker !== "function") {
      fallbackFolderInput();
      return;
    }
    const startedAt = Date.now();
    let root: DirHandleLike;
    try {
      root = await picker.call(window);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError" && Date.now() - startedAt >= 600) {
        clearPicker();
        showToast("已取消选择");
        return;
      }
      fallbackFolderInput();
      return;
    }
    clearPicker();
    const entries: { file: File; relPath: string }[] = [];
    const dirs: string[] = [root.name];
    let skipped = 0;
    const walk = async (dir: DirHandleLike, prefix: string): Promise<void> => {
      for await (const handle of dir.values()) {
        const relPath = `${prefix}/${handle.name}`;
        if (handle.kind === "directory") {
          dirs.push(relPath);
          await walk(handle, relPath);
        } else {
          try {
            entries.push({ file: await handle.getFile(), relPath });
          } catch {
            skipped += 1;
          }
        }
      }
    };
    try {
      await walk(root, root.name);
    } catch (err) {
      showToast(`读取所选文件夹失败：${err instanceof Error ? err.message : "未知错误"}`);
      return;
    }
    if (entries.length === 0 && skipped > 0) {
      showToast("读取所选文件夹失败，请改用「上传文件」多选");
      return;
    }
    await enqueueFolderEntries(entries, dirs);
    if (skipped > 0) {
      showToast(`${skipped} 个文件读取失败已跳过`);
    }
  }, [
    clearPicker,
    enqueueFolderEntries,
    fallbackFolderInput,
    folderId,
    onPickerLabelClick,
    showToast,
  ]);

  const onPickerCancel = useCallback(() => {
    const p = pickerRef.current;
    clearPicker();
    showToast(
      p && Date.now() - p.startedAt < 600 && !p.blurred
        ? "选择器没打开，请再点一次"
        : "已取消选择",
    );
  }, [clearPicker, showToast]);

  const onPickerCancelRef = useRef(onPickerCancel);
  onPickerCancelRef.current = onPickerCancel;
  const attachCancel = useCallback((el: HTMLInputElement | null) => {
    if (el && !el.dataset.cancelBound) {
      el.dataset.cancelBound = "1";
      el.addEventListener("cancel", () => onPickerCancelRef.current());
    }
  }, []);

  // 拖拽 + 粘贴上传
  useEffect(() => {
    let dragDepth = 0;
    const onDragEnter = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        dragDepth += 1;
        setDragging(true);
        setTopMenu(null);
      }
    };
    const onDragLeave = () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setDragging(false);
    };
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepth = 0;
      setDragging(false);
      const files = e.dataTransfer ? Array.from(e.dataTransfer.files) : [];
      if (files.length > 0) {
        setView("files");
        enqueueFiles(files, folderId);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const files = e.clipboardData ? Array.from(e.clipboardData.files) : [];
      if (files.length > 0) {
        setView("files");
        enqueueFiles(files, folderId);
        showToast(`已粘贴 ${files.length} 个文件，加入上传队列`);
      }
    };
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("paste", onPaste);
    };
  }, [enqueueFiles, folderId, showToast]);

  // 搜索防抖
  useEffect(() => {
    const t = window.setTimeout(() => setSearchQuery(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setSelection(new Set());
  }, [folderId, view, searchQuery, typeFilter]);

  // ---------- 数据 ----------
  const searching =
    searchQuery.length > 0 && view !== "trash" && view !== "storage" && view !== "transfers";
  const listQuery = useQuery({
    queryKey: ["listFolder", folderId],
    queryFn: () => api.listFolder({ folderId }),
    enabled: view === "files" && !searching,
  });
  const searchResult = useQuery({
    queryKey: ["search", searchQuery],
    queryFn: () => api.searchFiles({ query: searchQuery }),
    enabled: searching,
  });
  const recentQuery = useQuery({
    queryKey: ["recent"],
    queryFn: () => api.listRecent({ limit: 100 }),
    enabled: view === "recent" && !searching,
  });
  const starredQuery = useQuery({
    queryKey: ["starred"],
    queryFn: () => api.listStarred({}),
    enabled: view === "starred" && !searching,
  });
  // 类型筛选改全局：只在「我的文件」里选了具体类型（非「全部」）才列
  // 全云盘该类型并带路径，不再只筛当前文件夹；搜索/最近/星标仍在本页
  // 结果内筛，不能让全局列表盖住最近使用/星标（盖住就会看着像无记录）。
  // 下拉计数：我的文件为全云盘口径，菜单打开时（哪怕当前是「全部」）
  // 也拉一次；其余页面用本页计数（见 localTypeCounts）。
  const typeFilterApplicable =
    view !== "trash" && view !== "storage" && view !== "transfers";
  const globalTypeFilter =
    view === "files" && !searching && typeFilter !== "all";
  const typeQuery = useQuery({
    queryKey: ["listByType", typeFilter],
    queryFn: () => api.listByType({ type: typeFilter }),
    enabled:
      view === "files" &&
      !searching &&
      (typeFilter !== "all" || topMenu === "type"),
  });
  const trashQuery = useQuery({
    queryKey: ["trash"],
    queryFn: () => api.listTrash({}),
    enabled: view === "trash",
  });
  const capacityQuery = useQuery({
    queryKey: ["capacity"],
    queryFn: () => api.capacity({}),
  });
  const duplicatesQuery = useQuery({
    queryKey: ["duplicates"],
    queryFn: () => api.duplicates({}),
    enabled: view === "storage",
  });
  const allFoldersQuery = useQuery({
    queryKey: ["allFolders"],
    queryFn: () => api.listAllFolders({}),
    enabled: modal?.type === "move" || modal?.type === "copy",
  });

  const mutationOpts = {
    onError: (err: Error) => showToast(`操作失败：${err.message}`),
    onSettled: invalidateAll,
  };
  const createFolderMut = useMutation({
    mutationFn: (name: string) => api.createFolder({ name, parentId: folderId }),
    onSuccess: () => {
      setModal(null);
      setFolderName("");
      showToast("文件夹已新建");
    },
    ...mutationOpts,
  });
  const trashMut = useMutation({
    mutationFn: (args: { fileIds: number[]; folderIds: number[] }) => api.trashItems(args),
    onSuccess: (res) => {
      setSelection(new Set());
      showToast(`已移入回收站 ${res.trashed} 项，可在回收站恢复`);
    },
    ...mutationOpts,
  });
  const restoreMut = useMutation({
    mutationFn: (args: { fileIds: number[]; folderIds: number[] }) => api.restoreItems(args),
    onSuccess: (res) => {
      setSelection(new Set());
      showToast(
        res.renamed.length > 0
          ? `已恢复 ${res.restored} 项；同名冲突 ${res.renamed.length} 项已改名：${res.renamed.map((r) => `「${r.from}」→「${r.to}」`).join("、")}`
          : `已恢复 ${res.restored} 项`,
      );
    },
    ...mutationOpts,
  });
  const purgeMut = useMutation({
    mutationFn: (args: { fileIds: number[]; folderIds: number[] }) => api.purgeItems(args),
    onSuccess: (res) => {
      setSelection(new Set());
      showToast(`已彻底删除 ${res.purgedFiles} 个文件、${res.purgedFolders} 个文件夹`);
    },
    ...mutationOpts,
  });
  const setNoteMut = useMutation({
    mutationFn: (args: { fileId: number; note: string }) => api.setFileNote(args),
    onSuccess: (res) =>
      showToast(res.file.note ? `「${res.file.name}」备注已保存` : `「${res.file.name}」备注已清空`),
    ...mutationOpts,
  });
  const copyMut = useMutation({
    mutationFn: (args: { fileIds: number[]; folderIds: number[]; targetFolderId: number | null }) =>
      api.copyItems(args),
    onSuccess: (res) => {
      setModal(null);
      const copied = res.results.filter((r) => r.status === "copied");
      const skipped = res.results.filter((r) => r.status === "skipped");
      const copiedLabel =
        copied.length === 1
          ? `已复制为「${copied[0]?.newName ?? copied[0]?.name}」`
          : `已复制 ${copied.length} 项`;
      showToast(
        skipped.length > 0
          ? `${copiedLabel}；跳过 ${skipped.length} 项：${skipped.map((r) => `「${r.name}」${r.reason ?? ""}`).join("、")}`
          : copiedLabel,
      );
    },
    ...mutationOpts,
  });
  // 移动/复制先选目标：记下要操作的项与默认目标，弹树形选择器，
  // 确认后才真正移动/复制，取消或点外关闭都不执行。
  const openTransfer = (
    type: "move" | "copy",
    fileIds: number[],
    folderIds: number[],
    defaultTarget: number | null,
  ) => {
    setTransferTarget(defaultTarget);
    setModal({ type, fileIds, folderIds });
  };
  const moveMut = useMutation({
    mutationFn: (args: { fileIds: number[]; folderIds: number[]; targetFolderId: number | null }) =>
      api.moveItems(args),
    onSuccess: (res) => {
      setModal(null);
      setSelection(new Set());
      const skipped = res.results.filter((r) => r.status === "skipped");
      showToast(
        skipped.length > 0
          ? `已移动 ${res.movedFiles + res.movedFolders} 项；跳过 ${skipped.length} 项：${skipped.map((r) => `「${r.name}」${r.reason ?? ""}`).join("、")}`
          : `已移动 ${res.movedFiles + res.movedFolders} 项`,
      );
    },
    ...mutationOpts,
  });
  const renameMut = useMutation({
    mutationFn: (args: { fileId: number | null; folderId: number | null; name: string }) =>
      api.renameItem(args),
    onSuccess: (res) => {
      setModal(null);
      showToast(`已重命名为「${res.name}」`);
    },
    onError: (err: Error) => setRenameError(err.message),
    onSettled: invalidateAll,
  });
  // 批量重命名提交：全成功关弹窗清选择；部分失败只把失败项留在预览里
  // （序号按剩余顺序重排），报告逐项原因，调整后可直接重试。
  const batchRenameMut = useMutation({
    mutationFn: (args: {
      snapshot: BatchRenameItem[];
      items: { fileId: number | null; folderId: number | null; name: string }[];
    }) => api.batchRenameItems({ items: args.items }),
    onSuccess: (res, args) => {
      const failed = res.results
        .map((r, i) => ({ result: r, item: args.snapshot[i] }))
        .filter((x) => !x.result.ok);
      if (failed.length === 0) {
        setModal(null);
        setSelection(new Set());
        setBatchRenameItems([]);
        showToast(`已批量重命名 ${res.results.length} 项`);
        return;
      }
      setBatchRenameItems(
        failed
          .map((x) => x.item)
          .filter((x): x is BatchRenameItem => x !== undefined),
      );
      setBatchRenameNote(
        `已成功 ${res.results.length - failed.length} 项，失败 ${failed.length} 项：${failed
          .map((x) => `「${x.result.oldName || x.item?.name || ""}」${x.result.reason ?? "重命名失败"}`)
          .join("；")}。失败项留在下面，调整后可重试。`,
      );
    },
    onError: (err: Error) => setBatchRenameNote(`操作失败：${err.message}`),
    onSettled: invalidateAll,
  });
  const starMut = useMutation({
    mutationFn: (args: { fileIds: number[]; folderIds: number[]; starred: boolean }) =>
      api.setStarred(args),
    onSuccess: (_res, args) => showToast(args.starred ? "已加星标" : "已取消星标"),
    ...mutationOpts,
  });
  const purgeExpiredMut = useMutation({
    mutationFn: () => api.purgeExpiredTrash({}),
    onSuccess: (res) =>
      showToast(`已清理删除超过 30 天的 ${res.purgedFiles} 个文件、${res.purgedFolders} 个文件夹`),
    ...mutationOpts,
  });
  const dedupeMut = useMutation({
    mutationFn: (keep: "oldest" | "newest") => api.dedupeCleanup({ keep }),
    onSuccess: (res) =>
      showToast(`重复清理完成：${res.groups} 组重复，${res.trashed} 个文件已移入回收站`),
    ...mutationOpts,
  });

  const selectedFileIds = useMemo(
    () => [...selection].filter((k) => k.startsWith("f:")).map((k) => Number(k.slice(2))),
    [selection],
  );
  const selectedFolderIds = useMemo(
    () => [...selection].filter((k) => k.startsWith("d:")).map((k) => Number(k.slice(2))),
    [selection],
  );

  const toggleSelect = (key: string) => {
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const selecting = selection.size > 0;
  // 长按约 500ms 进入多选并选中该项（已选中则保持）；右键同样进入。
  // 移动超过 10px 视为滚动取消；三点/勾选/下载按钮带 data-no-longpress 不触发；
  // 长按触发后吞掉随之而来的 click，避免误开文件。
  const longPressRef = useRef<{
    timer: number;
    key: string;
    x: number;
    y: number;
  } | null>(null);
  const longPressFiredRef = useRef(0);
  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) window.clearTimeout(longPressRef.current.timer);
    longPressRef.current = null;
  }, []);
  const enterSelect = useCallback((key: string) => {
    longPressFiredRef.current = Date.now();
    setSelection((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
    try {
      navigator.vibrate?.(12);
    } catch {
      // 无震动能力不影响使用
    }
  }, []);
  const longPressProps = (key: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest("[data-no-longpress]")) return;
      cancelLongPress();
      const timer = window.setTimeout(() => {
        longPressRef.current = null;
        enterSelect(key);
      }, 500);
      longPressRef.current = { timer, key, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const cur = longPressRef.current;
      if (cur && Math.hypot(e.clientX - cur.x, e.clientY - cur.y) > 10) cancelLongPress();
    },
    onPointerUp: cancelLongPress,
    onPointerCancel: cancelLongPress,
    onPointerLeave: cancelLongPress,
    onContextMenu: (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest("[data-no-longpress]")) return;
      e.preventDefault();
      cancelLongPress();
      enterSelect(key);
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (Date.now() - longPressFiredRef.current < 700) {
        e.preventDefault();
        e.stopPropagation();
        longPressFiredRef.current = 0;
      }
    },
  });
  // 圆形勾选圈（多选模式下代替三点菜单位置，点按切换勾选）
  const renderCheckCircle = (key: string, name: string, compact = false, row = false) => {
    const checked = selection.has(key);
    return (
      <button
        type="button"
        data-no-longpress
        aria-label={checked ? `取消选择 ${name}` : `选择 ${name}`}
        aria-pressed={checked}
        className={`flex shrink-0 items-center justify-center rounded-full ${
          // 网格卡片（compact）勾选圈与三点同位：钉在卡片右上角
          compact
            ? "absolute right-1 top-1 z-10 h-9 w-9 bg-[var(--surface)]/85 shadow-sm backdrop-blur"
            : row
              ? "h-10 w-9"
              : "h-11 w-11"
        } ${checked ? "check-pop" : ""}`}
        onClick={() => toggleSelect(key)}
      >
        <span
          className={`flex items-center justify-center rounded-full border-2 transition-colors ${
            compact ? "h-6 w-6 sm:h-7 sm:w-7" : "h-7 w-7"
          } ${
            checked
              ? "border-transparent bg-white text-[#9c3040] shadow"
              : "border-[var(--dim)] text-transparent"
          }`}
        >
          <Icon d={PATHS.check} size={17} />
        </span>
      </button>
    );
  };

  // ---------- 下载：按序拼回 + 逐片校验，进度弹窗可暂停/继续/取消 ----------
  // 返回分片数组而非拼成一整块：保存/ZIP 都能直接吃分片，省一次大内存复制。
  const fetchFileBytes = useCallback(
    async (
      fileId: number,
      opts?: {
        control?: DownloadControl;
        onProgress?: (doneInFile: number, fileSize: number) => void;
        // 预览传 false 跳过逐片哈希（省手机 CPU，完整性有单独检查入口）；
        // 下载保持校验。concurrency 默认 4 路并行取片。
        verify?: boolean;
        concurrency?: number;
      },
    ): Promise<{ name: string; mime: string; size: number; parts: Uint8Array[] }> => {
      const meta = await api.getFileMeta({ fileId });
      const parts: Uint8Array[] = new Array(meta.chunks.length);
      let done = 0;
      let nextIdx = 0;
      let failure: unknown = null;
      opts?.onProgress?.(0, meta.file.size);
      const worker = async () => {
        while (failure === null) {
          const i = nextIdx;
          nextIdx += 1;
          const chunk = meta.chunks[i];
          if (!chunk) return;
          try {
            // 每个 8 MiB 存储分片按 4 MiB 子范围逐段取回再拼成整片：
            // 整片 base64 约 11.2 MB 超协作者 peer 通道 8388608 字节上限，
            // 子范围约 5.6 MB 安全。并行路数仍按分片计（每路内子范围串行），
            // 暂停/取消闸门在每个子范围前生效，进度按子范围推进。
            const bytes = new Uint8Array(chunk.size);
            let offset = 0;
            do {
              const length = Math.min(DOWNLOAD_RANGE_SIZE, chunk.size - offset);
              if (opts?.control) await downloadGate(opts.control);
              const res = await api.downloadChunk({
                fileId,
                idx: chunk.idx,
                offset,
                length: Math.max(1, length),
              });
              const segment = base64ToBytes(res.dataBase64);
              if (res.offset !== offset || segment.length !== length) {
                throw new Error(`「${meta.file.name}」分片 ${chunk.idx + 1} 大小不符，下载中止`);
              }
              bytes.set(segment, offset);
              done += segment.length;
              opts?.onProgress?.(done, meta.file.size);
              offset += length;
            } while (offset < chunk.size);
            if (bytes.length !== chunk.size) {
              throw new Error(`「${meta.file.name}」分片 ${chunk.idx + 1} 大小不符，下载中止`);
            }
            if (opts?.verify !== false) {
              const hash = await sha256Hex(bytes);
              if (hash !== chunk.sha256) {
                throw new Error(`「${meta.file.name}」分片 ${chunk.idx + 1} 校验失败，下载中止`);
              }
            }
            parts[i] = bytes;
          } catch (err) {
            if (failure === null) failure = err;
            return;
          }
        }
      };
      const lanes = Math.max(1, Math.min(opts?.concurrency ?? 4, meta.chunks.length || 1));
      await Promise.all(Array.from({ length: lanes }, () => worker()));
      if (failure !== null) throw failure;
      if (opts?.control) await downloadGate(opts.control);
      if (done !== meta.file.size) throw new Error(`「${meta.file.name}」拼回大小不符，下载中止`);
      return { name: meta.file.name, mime: meta.file.mime, size: meta.file.size, parts };
    },
    [],
  );

  // 开一个下载任务并弹出进度窗；已有下载在跑时拒绝并提示。
  // 同时在传输页登记一条下载记录，弹窗与传输页共用同一状态。
  const beginDownload = useCallback(
    (title: string, taskName?: string): DownloadControl | null => {
      if (downloadControlRef.current) {
        showToast("已有下载进行中，先等它完成或取消它再下新的");
        return null;
      }
      const control: DownloadControl = { paused: false, cancelled: false, waiters: [] };
      downloadControlRef.current = control;
      const record: DownloadTaskRecord = {
        key: queueKeySeq++,
        name: taskName ?? title,
        size: 0,
        done: 0,
        status: "active",
        note: "",
        speed: 0,
      };
      downloadRecordsRef.current = [...downloadRecordsRef.current, record];
      activeDownloadRecordRef.current = record;
      setDownloadState({
        title,
        current: "准备中…",
        done: 0,
        total: 0,
        paused: false,
        phase: "downloading",
        fileIndex: 0,
        fileCount: 0,
      });
      bumpQueue();
      return control;
    },
    [bumpQueue, showToast],
  );

  const endDownload = useCallback(
    (
      control: DownloadControl,
      outcome?: {
        status: "done" | "failed" | "cancelled";
        note?: string;
        name?: string;
      },
    ) => {
      const record = activeDownloadRecordRef.current;
      if (record && (record.status === "active" || record.status === "paused")) {
        record.status = control.cancelled
          ? "cancelled"
          : (outcome?.status ?? "done");
        if (outcome?.note) record.note = outcome.note;
        if (outcome?.name) record.name = outcome.name;
        if (record.status === "done") record.done = record.size || record.done;
        record.speed = 0;
      }
      activeDownloadRecordRef.current = null;
      if (downloadControlRef.current === control) {
        downloadControlRef.current = null;
        setDownloadState(null);
      }
      bumpQueue();
    },
    [bumpQueue],
  );

  const patchDownload = useCallback(
    (control: DownloadControl, patch: Partial<DownloadState>) => {
      if (downloadControlRef.current !== control) return;
      const record = activeDownloadRecordRef.current;
      if (record) {
        if (patch.done !== undefined) record.done = patch.done;
        if (patch.total !== undefined) record.size = patch.total;
        if (patch.paused !== undefined) {
          record.status = patch.paused ? "paused" : "active";
        }
      }
      setDownloadState((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [],
  );

  const pauseDownload = useCallback(() => {
    const control = downloadControlRef.current;
    if (!control) return;
    control.paused = true;
    const record = activeDownloadRecordRef.current;
    if (record) {
      record.status = "paused";
      record.speed = 0;
    }
    setDownloadState((prev) => (prev ? { ...prev, paused: true } : prev));
    bumpQueue();
  }, [bumpQueue]);

  const resumeDownload = useCallback(() => {
    const control = downloadControlRef.current;
    if (!control) return;
    control.paused = false;
    const record = activeDownloadRecordRef.current;
    if (record) record.status = "active";
    wakeDownload(control);
    setDownloadState((prev) => (prev ? { ...prev, paused: false } : prev));
    bumpQueue();
  }, [bumpQueue]);

  const cancelDownload = useCallback(() => {
    const control = downloadControlRef.current;
    if (!control) return;
    control.cancelled = true;
    control.paused = false;
    const record = activeDownloadRecordRef.current;
    if (record) record.note = "正在取消…";
    wakeDownload(control);
    bumpQueue();
  }, [bumpQueue]);

  // 点下载直接开始：桌面浏览器支持另存为就当下弹选择器选位置，
  // 取消选择就不下载、不报错；手机等移动端不弹确认卡，直接
  // 调用 run 逐片下载校验、完成后按宿主分流保存（见
  // deliverDownload）。另存为调用失败（非取消）给可见提示并
  // 回落直接下载，绝不点了没反应。已有下载在跑时拒绝并提示。
  const requestDownload = useCallback(
    async (args: {
      name: string;
      size: number | null;
      run: (handle: SaveFileHandleLike | null) => void;
    }) => {
      if (downloadControlRef.current) {
        showToast("已有下载进行中，先等它完成或取消它再下新的");
        return;
      }
      if (shouldUseSaveFilePicker()) {
        const res = await pickSaveFile(args.name);
        if (res.kind === "cancelled") return;
        if (res.kind === "picked") {
          args.run(res.handle);
          return;
        }
        if (res.kind === "failed") {
          showToast("没能打开另存为，改为直接下载");
        }
      }
      args.run(null);
    },
    [showToast],
  );

  // 下载校验完把内容交到本机（单文件与打包 ZIP 同路）：
  // 1) 有另存为句柄（电脑版）：逐片流式写入所选位置，写入失败
  //    回落默认下载并提示；
  // 2) 手机浏览器（宿主明确是浏览器）：不先试分享、不弹保存卡，
  //    直接 a[download] 交浏览器下载器弹「选择下载位置」
  //    （主人 2026-12-29 令去掉中间选择那一步）；
  // 3) App 内嵌 WebView（不分主人/协作者）：统一走系统分享
  //    保存——各家空间 App 内直达 a[download] 导出不稳定
  //    （系统提示「导出失败」、文件没落盘），分享保存此前实测
  //    能落盘。用户在分享菜单取消就不回落、只提示已取消保存；
  //    分享被文件类型拒绝时换包装再试（octet-stream 原文件名
  //    /打包 ZIP，webp 先转 PNG，见 createShareChain），不再
  //    自动回落直达（第三十八批：协作者入口 txt 回落直达实测
  //    没落盘）；分享接口不存在、包装全被拒或手势过期等分享
  //    没打开的失败出保存卡，点「分享保存」以新点按重试包装
  //    链（大文件/ZIP 下载耗时久，手势多半已过期），卡上也可
  //    选「尝试直接下载」或复制内容/新窗口打开，重试仍失败
  //    再出卡，不自动直达；
  // 4) 移动端宿主判断不准：先试包装分享链，失败自动回落默认
  //    下载、不弹保存卡，免得浏览器被误判时多一步选择；
  // 5) 无另存为的桌面浏览器：默认下载并提示存储位置。
  // 无法确认分享/默认下载是否落盘，文案不声称已保存成功。
  const deliverDownload = useCallback(
    async (args: {
      control: DownloadControl;
      name: string;
      mime: string;
      size: number;
      parts: BlobPart[];
      handle: SaveFileHandleLike | null;
    }): Promise<{ status: "done" | "cancelled"; note: string; name: string }> => {
      const { control, name, mime, size, parts, handle } = args;
      // 保存阶段同打包阶段：不可暂停/取消（内容已校验完，正在保存）
      control.paused = false;
      patchDownload(control, { phase: "saving", paused: false });
      if (handle) {
        patchDownload(control, { current: `正在写入所选位置「${handle.name}」…` });
        try {
          await writePartsToHandle(handle, parts);
          showToast(`已保存到「${handle.name}」`);
          return { status: "done", note: `已保存到所选位置「${handle.name}」`, name: handle.name };
        } catch {
          defaultDownload(parts, name, mime);
          showToast(`写入所选位置失败，已尝试下载，${downloadWhereHint(name, mime)}`);
          return { status: "done", note: `写入所选位置失败，已尝试下载，${downloadWhereHint(name, mime)}`, name };
        }
      }
      if (isMobileDevice()) {
        const host = mobileDownloadHost();
        if (host === "browser") {
          // 手机浏览器：直接交浏览器下载器弹「选择下载位置」，
          // 不先试分享、不弹保存卡（第三十七批）。
          patchDownload(control, { current: "下载完成，正在打开浏览器下载…" });
          defaultDownload(parts, name, mime);
          showToast("已交给浏览器下载，请按浏览器提示确认");
          return { status: "done", note: "已交给浏览器下载，请按浏览器提示确认", name };
        }
        patchDownload(control, { current: "下载完成，正在打开系统分享保存…" });
        // 分享包装链：类型被拒依次换 octet-stream 原文件名/
        // 打包 ZIP（webp 先转 PNG），不自动回落直达（第三十八批）。
        const chain = createShareChain({ name, mime, parts });
        const res = await chain.attempt();
        if (res.kind === "shared") {
          showToast(res.note);
          return { status: "done", note: res.note, name: res.name };
        }
        if (res.kind === "cancelled") {
          showToast("已取消保存");
          return { status: "cancelled", note: "已取消保存，文件未保存到手机", name };
        }
        if (host !== "webview") {
          // 宿主判断不准且分享没成功：自动直达下载、不弹保存
          // 卡——若其实是浏览器，正好少一步选择（第三十七批）。
          defaultDownload(parts, name, mime);
          showToast(`分享保存没打开，已尝试下载，${downloadWhereHint(name, mime)}`);
          return {
            status: "done",
            note: `分享保存没打开，已尝试下载，${downloadWhereHint(name, mime)}`,
            name,
          };
        }
        // App 内分享没成功：出保存卡让用户选，绝不自动直达后
        // 提示去下载文件夹找（协作者入口实测直达没落盘）。
        // parts 与包装链留在闭包里，不用重新下载；进度窗随任务
        // 结束关闭，保存卡留在原地等用户选。重试仍失败再出卡。
        const ext = name.includes(".")
          ? (name.split(".").pop() ?? "").toLowerCase()
          : "";
        const canCopyText =
          (TEXT_EXTS.has(ext) || mime.startsWith("text/")) && size <= 1_000_000;
        const tryDirect = () => {
          defaultDownload(parts, name, mime);
          showToast(`已尝试下载，${downloadWhereHint(name, mime)}，请核对是否真的下载到了`);
        };
        const copyText = () => {
          void (async () => {
            try {
              const text = await new Blob(parts as BlobPart[]).text();
              await navigator.clipboard.writeText(text);
              showToast("文件内容已复制，可粘贴到记事本等应用保存");
            } catch {
              showToast("复制失败，请再点下载，改用尝试直接下载");
            }
          })();
        };
        const showSaveCard = (reason: "unsupported" | "exhausted" | "failed") => {
          if (reason === "unsupported") {
            // 环境没有分享接口，换包装也没用：卡上给尝试直达与
            // 复制内容（文本）/新窗口打开两个实在的备选。
            setModal({
              type: "confirm",
              title: "下载完成",
              body: `${name} · ${formatSize(size)}。当前环境不支持系统分享保存，直接下载在 App 内也可能无效。可以尝试直接下载，或${
                canCopyText ? "复制文件内容后粘贴保存" : "在新窗口打开后保存"
              }，完成后请核对文件是否真的到了手机里。`,
              confirmLabel: "尝试直接下载",
              extraLabel: canCopyText ? "复制内容" : "在新窗口打开",
              cancelLabel: "暂不保存",
              onExtra: canCopyText
                ? copyText
                : () => {
                    openInNewWindow(parts);
                    showToast("已尝试在新窗口打开，请在那边保存并核对");
                  },
              onCancel: () => showToast("已取消保存"),
              onConfirm: tryDirect,
            });
            return;
          }
          setModal({
            type: "confirm",
            title: "下载完成",
            body:
              reason === "exhausted"
                ? `${name} · ${formatSize(size)}。这个文件类型分享保存被拒绝，换包装（原文件名/ZIP${
                    ext === "webp" || mime.toLowerCase() === "image/webp"
                      ? "/转 PNG"
                      : ""
                  }）也都没打开。可以再点「分享保存」重试，或尝试直接下载，完成后请核对文件是否真的到了手机里。`
                : `${name} · ${formatSize(size)}。分享菜单没打开（下载耗时久，手势可能过期了），点「分享保存」选保存位置；也可以尝试直接下载，完成后请核对文件是否真的到了手机里。`,
            confirmLabel: "分享保存",
            extraLabel: "尝试直接下载",
            cancelLabel: "暂不保存",
            onExtra: tryDirect,
            onCancel: () => showToast("已取消保存"),
            onConfirm: () => {
              void (async () => {
                const retry = await chain.attempt();
                if (retry.kind === "shared") {
                  showToast(retry.note);
                } else if (retry.kind === "cancelled") {
                  showToast("已取消保存");
                } else {
                  showSaveCard(retry.kind);
                }
              })();
            },
          });
        };
        showSaveCard(res.kind);
        return {
          status: "done",
          note: "下载完成，分享保存没成功，已弹出保存卡，请选保存方式",
          name,
        };
      }
      defaultDownload(parts, name, mime);
      showToast(`已尝试下载，${downloadWhereHint(name, mime)}`);
      return { status: "done", note: `已尝试下载，${downloadWhereHint(name, mime)}`, name };
    },
    [patchDownload, showToast],
  );

  // 真正开始逐片下载（handle 为桌面另存为所选位置，null 时
  // 完成走浏览器直达/App 分享保存/桌面默认下载，见 deliverDownload）。
  const downloadSingle = useCallback(
    async (file: FileItem, handle: SaveFileHandleLike | null) => {
      const control = beginDownload("下载文件", file.name);
      if (!control) return;
      recordOpened(file.id);
      let outcome: { status: "done" | "failed" | "cancelled"; note?: string } = {
        status: "done",
      };
      try {
        patchDownload(control, { current: file.name, total: file.size, fileIndex: 1, fileCount: 1 });
        const { name, mime, size, parts } = await fetchFileBytes(file.id, {
          control,
          onProgress: (doneInFile) => patchDownload(control, { done: doneInFile }),
        });
        outcome = await deliverDownload({
          control,
          name,
          mime,
          size,
          parts: parts as BlobPart[],
          handle,
        });
      } catch (err) {
        if (err instanceof DownloadCancelledError) {
          outcome = { status: "cancelled", note: "已取消" };
          showToast("已取消下载");
        } else {
          outcome = {
            status: "failed",
            note: err instanceof Error ? err.message : "未知错误",
          };
          showToast(`下载失败：${err instanceof Error ? err.message : "未知错误"}`);
        }
      } finally {
        endDownload(control, outcome);
      }
    },
    [
      beginDownload,
      deliverDownload,
      endDownload,
      fetchFileBytes,
      patchDownload,
      recordOpened,
      showToast,
    ],
  );

  // 文件夹/多选打包 ZIP：保留目录结构（含空文件夹）；总大小超 512 MB
  // 在下载任何分片前就拦下，明确提示分子文件夹打包。
  const downloadZip = useCallback(
    async (
      fileIds: number[],
      folderIds: number[],
      zipName: string,
      title: string | undefined,
      handle: SaveFileHandleLike | null,
    ) => {
      const control = beginDownload(title ?? "打包下载 ZIP", zipName);
      if (!control) return;
      let outcome: {
        status: "done" | "failed" | "cancelled";
        note?: string;
        name?: string;
      } = { status: "done" };
      try {
        patchDownload(control, { current: "正在统计文件…" });
        const { files, directories, totalSize } = await api.listDescendants({
          fileIds,
          folderIds,
        });
        await downloadGate(control);
        if (files.length === 0 && directories.length === 0) {
          outcome = { status: "cancelled", note: "选中项里没有可打包的已传完文件" };
          showToast("选中项里没有可打包的已传完文件");
          return;
        }
        if (totalSize > ZIP_MAX_BYTES) {
          outcome = { status: "cancelled", note: "内容超过单次打包上限 512 MB，未下载" };
          setModal({
            type: "confirm",
            title: "内容太大，无法一次打包",
            body: `选中内容共 ${formatSize(totalSize)}，超过单次打包上限 512 MB。打包在浏览器内存里组装，一次打太大的包容易失败甚至让页面崩溃。请打开这个文件夹，分子文件夹逐个打包下载——每个子文件夹在它右侧 ⋯ 菜单里选「打包下载 ZIP」；也可以少选一些文件再试。${handle ? "刚才选的保存位置没有写入任何内容。" : ""}`,
            confirmLabel: "知道了",
            hideCancel: true,
            onConfirm: () => undefined,
          });
          return;
        }
        const entries: { path: string; data: Uint8Array[]; directory?: boolean }[] =
          directories.map((path) => ({ path, data: [], directory: true }));
        const usedPaths = new Set<string>(directories.map((d) => `${d}/`));
        let baseDone = 0;
        for (let i = 0; i < files.length; i += 1) {
          const f = files[i] as (typeof files)[number];
          const displayPath = f.path ?? f.name;
          patchDownload(control, {
            current: displayPath,
            done: baseDone,
            total: totalSize,
            fileIndex: i + 1,
            fileCount: files.length,
          });
          const { parts } = await fetchFileBytes(f.id, {
            control,
            onProgress: (doneInFile) =>
              patchDownload(control, { done: baseDone + doneInFile }),
          });
          baseDone += f.size;
          let path = displayPath;
          for (let n = 2; usedPaths.has(path); n += 1) {
            const dot = displayPath.lastIndexOf(".");
            const slash = displayPath.lastIndexOf("/");
            path =
              dot > slash + 1
                ? `${displayPath.slice(0, dot)} (${n})${displayPath.slice(dot)}`
                : `${displayPath} (${n})`;
          }
          usedPaths.add(path);
          entries.push({ path, data: parts });
        }
        patchDownload(control, {
          phase: "packing",
          current: "正在生成 ZIP…",
          done: totalSize,
          total: totalSize,
        });
        // 让「正在生成 ZIP」先画出来，再做同步的 CRC + 组装
        await new Promise((resolve) => window.setTimeout(resolve, 30));
        const zipParts = buildZipParts(entries);
        const zipSize = zipParts.reduce(
          (sum, p) =>
            sum + (p instanceof ArrayBuffer ? p.byteLength : (p as Uint8Array).length),
          0,
        );
        outcome = await deliverDownload({
          control,
          name: zipName,
          mime: "application/zip",
          size: zipSize,
          parts: zipParts,
          handle,
        });
      } catch (err) {
        if (err instanceof DownloadCancelledError) {
          outcome = { status: "cancelled", note: "已取消" };
          showToast("已取消打包下载");
        } else {
          outcome = {
            status: "failed",
            note: err instanceof Error ? err.message : "未知错误",
          };
          showToast(`打包下载失败：${err instanceof Error ? err.message : "未知错误"}`);
        }
      } finally {
        endDownload(control, outcome);
      }
    },
    [
      beginDownload,
      deliverDownload,
      endDownload,
      fetchFileBytes,
      patchDownload,
      showToast,
    ],
  );

  const runIntegrity = useCallback(
    async (fileIds: number[], folderIds: number[]) => {
      setModal({ type: "integrity", running: true, results: [] });
      try {
        const { files } = await api.listDescendants({ fileIds, folderIds });
        const results: { name: string; ok: boolean; detail: string }[] = [];
        for (const f of files) {
          const res = await api.integrityCheck({ fileId: f.id });
          results.push({ name: f.path ?? f.name, ok: res.ok, detail: res.detail });
          setModal({ type: "integrity", running: true, results: [...results] });
        }
        setModal({ type: "integrity", running: false, results });
      } catch (err) {
        setModal(null);
        showToast(`完整性检查失败：${err instanceof Error ? err.message : "未知错误"}`);
      }
    },
    [showToast],
  );

  // 多分片图片原图：走会话缓存，命中直接给 URL；未命中并行拼片后入缓存。
  // 预加载与正式打开共用同一 promise，不重复下载。
  const loadPreviewImageUrl = useCallback(
    (
      file: FileItem,
      opts?: {
        control?: DownloadControl;
        onProgress?: (done: number, total: number) => void;
      },
    ): Promise<string> => {
      const cached = previewImageCache.get(file.id);
      if (cached && cached.updatedAt === file.updatedAt) {
        // 刷新淘汰顺序
        previewImageCache.delete(file.id);
        previewImageCache.set(file.id, cached);
        return cached.promise;
      }
      if (cached?.url) URL.revokeObjectURL(cached.url);
      const entry: PreviewImageEntry = {
        updatedAt: file.updatedAt,
        size: file.size,
        url: null,
        // 占位，紧接着赋真值（promise 里要回填 entry.url）
        promise: Promise.resolve(""),
      };
      entry.promise = (async () => {
        const { parts, mime } = await fetchFileBytes(file.id, {
          control: opts?.control,
          onProgress: opts?.onProgress,
          verify: false,
        });
        const url = URL.createObjectURL(new Blob(parts as BlobPart[], { type: mime }));
        entry.url = url;
        evictPreviewImageCache(file.id);
        return url;
      })();
      previewImageCache.set(file.id, entry);
      entry.promise.catch(() => {
        if (previewImageCache.get(file.id) === entry) previewImageCache.delete(file.id);
      });
      return entry.promise;
    },
    [fetchFileBytes],
  );

  // 预加载一张图片进缓存（相邻图/点按前起跑）：≤4 MiB 走缩略图缓存，
  // 更大的走原图缓存（fetchFileBytes 子范围拼回）；太大的不预拉，免得白占带宽。
  const prefetchPreviewImage = useCallback(
    (file: FileItem): Promise<void> => {
      if (file.status !== "ready" || previewKind(file) !== "image") return Promise.resolve();
      if (file.size <= DOWNLOAD_RANGE_SIZE) return loadThumbUrl(file).then(() => undefined);
      if (file.size > 32 * 1024 * 1024) return Promise.resolve();
      return loadPreviewImageUrl(file).then(
        () => undefined,
        () => undefined,
      );
    },
    [loadPreviewImageUrl],
  );

  // ---------- 预览：进度 / 取消 / 重试，文本逐页、图片/PDF 逐分片 ----------
  // 取消口径：令牌自增使在途请求结果作废（单片/单页请求无法中途撤回），
  // 分片闸门让后续分片不再发出；关预览、取消、重试、换文件都走同一套。
  const previewTokenRef = useRef(0);
  const previewControlRef = useRef<DownloadControl | null>(null);
  // 当前列表里可灯箱预览的图片/视频（按显示顺序），每次渲染后更新；
  // 打开时按同类型快照进 preview.gallery，之后列表变化不影响这一串。
  const previewGalleryRef = useRef<FileItem[]>([]);
  // 图片区触摸起点，松手时判左右滑动（横向为主且够长才切，竖滑照常滚页面）
  const previewTouchRef = useRef<{ x: number; y: number } | null>(null);
  // 灯箱手势：单击延时判定（等双击窗口过再显隐工具栏）、放大后拖动平移的
  // 起点与「刚拖过」标记（拖完松手的那次 click 不算点按）。
  const previewTapTimerRef = useRef<number | null>(null);
  const previewPanRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number; moved: boolean } | null>(null);
  const previewPannedRef = useRef(false);

  // 换一张图：工具栏回来、放大复位，不把上一张的状态带过去
  const previewFileId = preview?.kind === "image" ? preview.file.id : null;
  useEffect(() => {
    if (previewFileId === null) return;
    setPreviewChrome(true);
    setPreviewZoom({ scale: 1, x: 0, y: 0 });
    previewPanRef.current = null;
    previewPannedRef.current = false;
    if (previewTapTimerRef.current !== null) {
      window.clearTimeout(previewTapTimerRef.current);
      previewTapTimerRef.current = null;
    }
  }, [previewFileId]);

  const stopPreviewLoad = useCallback(() => {
    previewTokenRef.current += 1;
    const control = previewControlRef.current;
    if (control) {
      control.cancelled = true;
      control.paused = false;
      wakeDownload(control);
      previewControlRef.current = null;
    }
  }, []);

  const closePreview = useCallback(() => {
    stopPreviewLoad();
    setPreview((prev) => {
      if (prev?.objectUrl && prev.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, [stopPreviewLoad]);

  // 取消加载：首屏加载中取消显示「已取消+重试」；逐页/加载全文时取消保留已显示内容。
  const cancelPreviewLoad = useCallback(() => {
    stopPreviewLoad();
    setPreview((prev) =>
      prev
        ? {
            ...prev,
            loading: false,
            loadingMore: false,
            cancelled: prev.loading ? true : prev.cancelled,
          }
        : prev,
    );
    showToast("已取消预览加载");
  }, [showToast, stopPreviewLoad]);

  const openPreview = useCallback(
    async (file: FileItem, gallery?: FileItem[]) => {
      stopPreviewLoad();
      const token = previewTokenRef.current;
      const control: DownloadControl = { paused: false, cancelled: false, waiters: [] };
      previewControlRef.current = control;
      const alive = () => previewTokenRef.current === token;
      recordOpened(file.id);
      const kind = previewKind(file);
      // 连续预览的一串：优先用调用方给的（如存储页最大文件），否则用当前
      // 列表的同类型（图片/视频）顺序；当前文件不在串里（如从详情打开）
      // 就只看这一张/这一个。
      const usable = (list: FileItem[] | undefined) =>
        list && list.some((f) => f.id === file.id)
          ? list.filter((f) => f.status === "ready" && previewKind(f) === kind)
          : null;
      const gallerySnapshot =
        kind === "image" || kind === "video"
          ? (usable(gallery) ?? usable(previewGalleryRef.current) ?? [file])
          : [];
      const base: Preview = {
        file, kind, gallery: gallerySnapshot, loading: true, error: "", text: "", encoding: "",
        nextOffset: null, totalChars: 0, url: "", objectUrl: false, thumbUrl: "",
        progressDone: 0,
        progressTotal: kind === "text" ? 0 : file.size,
        progressLabel: kind === "text" ? "正在读取文本…" : "正在加载预览…",
        cancelled: false, loadingMore: false,
        editing: false, draft: "", saving: false, editError: "", confirmDiscard: false,
      };
      setPreview((prev) => {
        if (prev?.objectUrl && prev.url) URL.revokeObjectURL(prev.url);
        return base;
      });
      try {
        if (kind === "text") {
          // 文本逐页：首屏只取 20000 字符，大文件点「加载更多」逐页续读，不卡死。
          const res = await api.getFileText({ fileId: file.id, offset: 0, limit: 20000 });
          if (!alive()) return;
          setPreview({
            ...base, loading: false, text: res.text, encoding: res.encoding,
            nextOffset: res.nextOffset, totalChars: res.totalChars,
            progressDone: res.text.length, progressTotal: res.totalChars,
            file: { ...file, updatedAt: res.updatedAt, canWrite: res.canWrite },
          });
        } else if (kind === "image") {
          if (file.size > 64 * 1024 * 1024) {
            setPreview({ ...base, loading: false, error: "文件较大（多分片且超过 64 MB），请下载后查看。" });
          } else if (file.size <= DOWNLOAD_RANGE_SIZE) {
            // ≤4 MiB：第 0 片就是整张原图且单次响应不超 peer 上限，
            // 与网格缩略图共用缓存，网格里看过的打开即显。
            // 4–64 MiB（含 4–8 MiB 单分片）走下面的子范围拼回。
            const url = await loadThumbUrl(file);
            if (!alive()) return;
            if (url) {
              setPreview({ ...base, loading: false, url, progressDone: file.size });
            } else {
              throw new Error("图片加载失败，可重试。");
            }
          } else {
            // 多分片：已有缩略图先显示、原图并行拼片到了再换；
            // 看过/预加载过的走会话缓存秒显。
            const cached = previewImageCache.get(file.id);
            if (cached?.url && cached.updatedAt === file.updatedAt) {
              setPreview({ ...base, loading: false, url: cached.url, progressDone: file.size });
            } else {
              const thumb = thumbCache.get(file.id);
              if (thumb) {
                void thumb.then((u) => {
                  if (alive() && u) {
                    setPreview((prev) =>
                      prev && prev.file.id === file.id && prev.loading
                        ? { ...prev, thumbUrl: u }
                        : prev,
                    );
                  }
                });
              }
              const url = await loadPreviewImageUrl(file, {
                control,
                onProgress: (done, total) => {
                  if (!alive()) return;
                  setPreview((prev) =>
                    prev ? { ...prev, progressDone: done, progressTotal: total } : prev,
                  );
                },
              });
              if (!alive()) return;
              setPreview({ ...base, loading: false, url, progressDone: file.size });
            }
          }
        } else if (kind === "pdf" || kind === "audio" || kind === "video") {
          if (file.size <= 64 * 1024 * 1024) {
            // 并行拼片并报进度；取消在分片之间生效，预览不验哈希。
            const { parts, mime } = await fetchFileBytes(file.id, {
              control,
              verify: false,
              onProgress: (done, total) => {
                if (!alive()) return;
                setPreview((prev) =>
                  prev ? { ...prev, progressDone: done, progressTotal: total } : prev,
                );
              },
            });
            if (!alive()) return;
            const blobType =
              kind === "audio" && !mime.startsWith("audio/")
                ? (AUDIO_MIME[file.ext] ?? "audio/mpeg")
                : kind === "video" && !mime.startsWith("video/")
                  ? (VIDEO_MIME[file.ext] ?? "video/mp4")
                  : mime;
            const objectUrl = URL.createObjectURL(new Blob(parts as BlobPart[], { type: blobType }));
            setPreview({ ...base, loading: false, url: objectUrl, objectUrl: true, progressDone: file.size });
          } else {
            setPreview({ ...base, loading: false, error: "文件较大（多分片且超过 64 MB），请下载后查看。" });
          }
        } else {
          setPreview({ ...base, loading: false });
        }
      } catch (err) {
        if (!alive() || err instanceof DownloadCancelledError) return;
        setPreview({ ...base, loading: false, error: err instanceof Error ? err.message : "预览失败" });
      }
    },
    [fetchFileBytes, loadPreviewImageUrl, recordOpened, stopPreviewLoad],
  );

  // 连续预览切张/切视频：dir=-1 上一个、+1 下一个，两端停住不循环；
  // 加载中也能切，openPreview 的令牌会作废上一个的在途加载。
  const stepPreview = useCallback(
    (dir: -1 | 1) => {
      if (
        !preview ||
        (preview.kind !== "image" && preview.kind !== "video") ||
        preview.gallery.length < 2
      )
        return;
      const idx = preview.gallery.findIndex((f) => f.id === preview.file.id);
      const next = idx >= 0 ? preview.gallery[idx + dir] : undefined;
      if (next) void openPreview(next, preview.gallery);
    },
    [openPreview, preview],
  );

  // 键盘：图片左右方向键切图，图片/视频 Esc 关灯箱（桌面端）；
  // 视频方向键留给进度条 ±5 秒跳转，不切视频。
  useEffect(() => {
    if (!preview || (preview.kind !== "image" && preview.kind !== "video")) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePreview();
      else if (preview.kind === "image" && e.key === "ArrowLeft") stepPreview(-1);
      else if (preview.kind === "image" && e.key === "ArrowRight") stepPreview(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview, stepPreview, closePreview]);

  // 预加载相邻图片进缓存，滑过去秒显：下一张优先，再上一张、±2 张，
  // 逐张串行预拉不抢当前图的带宽；切张后 effect 重跑、继续往前预拉。
  useEffect(() => {
    if (!preview || preview.kind !== "image" || preview.loading || preview.gallery.length < 2) return;
    const idx = preview.gallery.findIndex((f) => f.id === preview.file.id);
    const order = [idx + 1, idx - 1, idx + 2, idx - 2]
      .map((i) => preview.gallery[i])
      .filter((f): f is FileItem => f !== undefined);
    let alive = true;
    void (async () => {
      for (const f of order) {
        if (!alive) return;
        await prefetchPreviewImage(f);
      }
    })();
    return () => {
      alive = false;
    };
  }, [preview, prefetchPreviewImage]);

  const loadMoreText = useCallback(async () => {
    if (!preview || preview.nextOffset === null || preview.loadingMore) return;
    const token = previewTokenRef.current;
    const { file, text, nextOffset } = preview;
    setPreview({ ...preview, loadingMore: true, progressLabel: "正在加载下一页…" });
    try {
      const res = await api.getFileText({ fileId: file.id, offset: nextOffset, limit: 20000 });
      if (previewTokenRef.current !== token) return;
      const merged = text + res.text;
      setPreview((prev) =>
        prev
          ? {
              ...prev, text: merged, nextOffset: res.nextOffset, loadingMore: false,
              progressDone: merged.length, progressTotal: res.totalChars,
            }
          : prev,
      );
    } catch (err) {
      if (previewTokenRef.current !== token) return;
      setPreview((prev) => (prev ? { ...prev, loadingMore: false } : prev));
      showToast(`加载失败，可重试：${err instanceof Error ? err.message : "未知错误"}`);
    }
  }, [preview, showToast]);

  // 进入在线编辑：先把全文逐页加载完（带进度、可取消），再打开编辑框。
  const startEditText = useCallback(async () => {
    if (!preview || preview.kind !== "text" || preview.loadingMore) return;
    if (preview.nextOffset === null) {
      setPreview({ ...preview, editing: true, draft: preview.text, editError: "", confirmDiscard: false });
      return;
    }
    const token = previewTokenRef.current;
    let text = preview.text;
    let offset: number | null = preview.nextOffset;
    const total = preview.totalChars;
    setPreview({ ...preview, loadingMore: true, progressLabel: "正在加载全文以便编辑…" });
    try {
      while (offset !== null) {
        const res = await api.getFileText({ fileId: preview.file.id, offset, limit: 20000 });
        if (previewTokenRef.current !== token) return;
        text += res.text;
        offset = res.nextOffset;
        const doneText = text;
        const doneOffset = offset;
        setPreview((prev) =>
          prev
            ? {
                ...prev, text: doneText, nextOffset: doneOffset,
                progressDone: doneText.length, progressTotal: total,
              }
            : prev,
        );
      }
      setPreview((prev) =>
        prev
          ? { ...prev, loadingMore: false, editing: true, draft: text, editError: "", confirmDiscard: false }
          : prev,
      );
    } catch (err) {
      if (previewTokenRef.current !== token) return;
      setPreview((prev) => (prev ? { ...prev, loadingMore: false } : prev));
      showToast(`加载全文失败，可重试：${err instanceof Error ? err.message : "未知错误"}`);
    }
  }, [preview, showToast]);

  // 保存编辑：baseUpdatedAt 是打开预览时的修改时间，别处改过则服务端报冲突，
  // 草稿保留在编辑框里，可重新加载最新内容后再决定。
  const saveEditText = useCallback(async () => {
    if (!preview || !preview.editing || preview.saving) return;
    const { file, draft, encoding } = preview;
    setPreview({ ...preview, saving: true, editError: "" });
    try {
      const res = await api.saveTextFile({
        fileId: file.id,
        text: draft,
        baseUpdatedAt: file.updatedAt,
        encoding,
      });
      setPreview((prev) =>
        prev
          ? {
              ...prev, file: res.file, text: draft, totalChars: draft.length,
              nextOffset: null, encoding: res.encoding, editing: false,
              saving: false, editError: "", confirmDiscard: false,
              progressDone: draft.length, progressTotal: draft.length,
            }
          : prev,
      );
      showToast(`「${res.file.name}」已保存（${res.encoding}）`);
      invalidateAll();
    } catch (err) {
      setPreview((prev) =>
        prev
          ? { ...prev, saving: false, editError: err instanceof Error ? err.message : "保存失败" }
          : prev,
      );
    }
  }, [invalidateAll, preview, showToast]);

  const enterFolder = (id: number | null) => {
    setView("files");
    setSearchInput("");
    setSearchQuery("");
    // 全局类型筛选下点进文件夹：清筛选，回到该文件夹本身的列表
    setTypeFilter("all");
    setFolderId(id);
  };

  // ---------- 列表行 ----------
  // 全局类型筛选时列表来源换成 listByType（全云盘该类型、带路径），
  // 其余口径（搜索/回收站/星标/最近/当前文件夹）不变。
  const rawFolders: FolderItem[] = globalTypeFilter
    ? (typeQuery.data?.folders ?? [])
    : searching
      ? (searchResult.data?.folders ?? [])
      : view === "trash"
        ? (trashQuery.data?.folders ?? [])
        : view === "starred"
          ? (starredQuery.data?.folders ?? [])
          : view === "recent"
            ? []
            : (listQuery.data?.folders ?? []);
  const rawFiles: FileItem[] = globalTypeFilter
    ? (typeQuery.data?.files ?? [])
    : searching
      ? (searchResult.data?.files ?? [])
      : view === "trash"
        ? (trashQuery.data?.files ?? [])
        : view === "starred"
          ? (starredQuery.data?.files ?? [])
          : view === "recent"
            ? (recentQuery.data?.files ?? [])
            : (listQuery.data?.files ?? []);
  // 排序：文件夹永远在前；组内按所选规则（名称用中文自然序，大小文件夹按总大小）
  const byName = (a: string, b: string) => a.localeCompare(b, "zh-Hans-CN", { numeric: true });
  const sortedFolders = [...rawFolders].sort((a, b) => {
    if (sortKey === "dateAsc") return a.updatedAt.localeCompare(b.updatedAt) || byName(a.name, b.name);
    if (sortKey === "dateDesc") return b.updatedAt.localeCompare(a.updatedAt) || byName(a.name, b.name);
    if (sortKey === "sizeAsc") return a.totalSize - b.totalSize || byName(a.name, b.name);
    if (sortKey === "sizeDesc") return b.totalSize - a.totalSize || byName(a.name, b.name);
    if (sortKey === "nameDesc" || sortKey === "typeDesc") return byName(b.name, a.name);
    // 名称（升序）与类型（升序）：文件夹同属一类，组内按名称
    return byName(a.name, b.name);
  });
  const sortedFiles = [...rawFiles].sort((a, b) => {
    // 最近使用页保持服务端「最近打开」顺序，除非用户改了排序
    if (view === "recent" && !searching && sortKey === "nameAsc") {
      const ta = a.lastOpenedAt ?? a.updatedAt;
      const tb = b.lastOpenedAt ?? b.updatedAt;
      return tb.localeCompare(ta);
    }
    if (sortKey === "dateAsc") return a.updatedAt.localeCompare(b.updatedAt) || byName(a.name, b.name);
    if (sortKey === "dateDesc") return b.updatedAt.localeCompare(a.updatedAt) || byName(a.name, b.name);
    if (sortKey === "sizeAsc") return a.size - b.size || byName(a.name, b.name);
    if (sortKey === "sizeDesc") return b.size - a.size || byName(a.name, b.name);
    if (sortKey === "typeAsc" || sortKey === "typeDesc") {
      // 按扩展名分组（无扩展名的在升序时排最后），同类型按名称
      const ea = a.ext || "￿";
      const eb = b.ext || "￿";
      const cmp = ea.localeCompare(eb) || byName(a.name, b.name);
      return sortKey === "typeAsc" ? cmp : -cmp;
    }
    if (sortKey === "nameDesc") return byName(b.name, a.name);
    return byName(a.name, b.name);
  });
  // 类型筛选（全局）：非「全部」时列表已是全云盘该类型（listByType 带
  // 路径），这里再按类型收一遍只为搜索结果内筛选与口径统一；
  // 回收站/存储空间/传输不套用筛选，免得进去看不到东西。
  const effectiveTypeFilter: TypeFilter = typeFilterApplicable ? typeFilter : "all";
  const visibleFolders =
    effectiveTypeFilter === "all" || effectiveTypeFilter === "folder" ? sortedFolders : [];
  const visibleFiles =
    effectiveTypeFilter === "all"
      ? sortedFiles
      : effectiveTypeFilter === "folder"
        ? []
        : sortedFiles.filter((f) => typeFilterOf(f) === effectiveTypeFilter);
  // 连续预览顺序 = 当前列表显示顺序里的图片/视频（筛选/排序/搜索都跟着走，
  // 打开时再按同类型收一串）
  previewGalleryRef.current = visibleFiles.filter(
    (f) =>
      f.status === "ready" &&
      (previewKind(f) === "image" || previewKind(f) === "video"),
  );
  // 类型下拉里的计数：全云盘口径（listByType 回的 counts）；搜索时改
  // 搜索结果内口径，与在结果内筛选一致。全局计数还没回来时菜单显「…」。
  const localTypeCounts: Record<TypeFilter, number> = {
    all: rawFolders.length + rawFiles.length,
    folder: rawFolders.length,
    image: 0, audio: 0, video: 0, doc: 0, archive: 0, other: 0,
  };
  for (const f of rawFiles) localTypeCounts[typeFilterOf(f)] += 1;
  const globalTypeCounts =
    view === "files" && !searching ? typeQuery.data?.counts : undefined;
  const typeCounts: Record<TypeFilter, number> = globalTypeCounts ?? localTypeCounts;
  const currentType =
    TYPE_FILTERS.find((t) => t.value === typeFilter) ?? (TYPE_FILTERS[0] as (typeof TYPE_FILTERS)[number]);
  const visibleKeys = [
    ...visibleFolders.map((f) => `d:${f.id}`),
    ...visibleFiles.map((f) => `f:${f.id}`),
  ];
  const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => selection.has(k));
  // 全选半选态：选了一部分时复选框显示半选
  const someSelected = !allSelected && visibleKeys.some((k) => selection.has(k));

  // 当前位置（上传/新建目标）能否写：根目录看全局开关，文件夹看它的生效权限。
  // access 还没读到时先按可写显示，服务端会兜底拦截。
  const currentFolder =
    listQuery.data?.folder && listQuery.data.folder.id === folderId
      ? listQuery.data.folder
      : null;
  const canWriteHere =
    access === undefined
      ? true
      : folderId === null
        ? isOwner || globalCanWrite
        : (currentFolder?.canWrite ?? (isOwner || globalCanWrite));
  uploadGateRef.current = (targetFolderId) => {
    if (isOwner) return true;
    if (targetFolderId === null) return access === undefined || globalCanWrite;
    if (targetFolderId === folderId) return canWriteHere;
    const known = allFoldersQuery.data?.folders.find((f) => f.id === targetFolderId);
    // 已知文件夹按它的生效权限；未知的是上传整个文件夹时刚建的子文件夹，
    // 跟随当前文件夹权限（已在入队前校验），服务端也会兜底拦截。
    return known ? known.canWrite : true;
  };
  // 选中项是否全部可写（批量移动/删除/恢复等写操作的前提）
  const canWriteByKey = new Map<string, boolean>([
    ...visibleFolders.map((f) => [`d:${f.id}`, f.canWrite] as const),
    ...visibleFiles.map((f) => [`f:${f.id}`, f.canWrite] as const),
  ]);
  const selectedCanWrite =
    selection.size > 0 && [...selection].every((k) => canWriteByKey.get(k) === true);
  const allVisibleCanWrite =
    visibleKeys.length > 0 && visibleKeys.every((k) => canWriteByKey.get(k) === true);
  const dupCanWrite = (duplicatesQuery.data?.groups ?? []).some((g) =>
    g.files.some((f) => f.canWrite),
  );
  // 选中项明细：多选胶囊栏算总大小、只读数量，并常显协作者权限档位。
  const selectedItems: { kind: "file" | "folder"; item: FileItem | FolderItem }[] = [
    ...visibleFolders
      .filter((f) => selection.has(`d:${f.id}`))
      .map((item) => ({ kind: "folder" as const, item })),
    ...visibleFiles
      .filter((f) => selection.has(`f:${f.id}`))
      .map((item) => ({ kind: "file" as const, item })),
  ];
  const singleSelected = selectedItems.length === 1 ? selectedItems[0] : undefined;
  // 混选里只读项的数量：>0 时批量写按钮禁用并明示原因（下载不受影响）
  const selectedReadonlyCount = selectedItems.filter((x) => !x.item.canWrite).length;
  const selectedBytes = selectedItems.reduce(
    (sum, x) => sum + (x.kind === "folder" ? (x.item as FolderItem).totalSize : (x.item as FileItem).size),
    0,
  );
  const currentSort =
    SORT_OPTIONS.find((o) => o.value === sortKey) ?? (SORT_OPTIONS[0] as (typeof SORT_OPTIONS)[number]);

  // ---------- 批量重命名（基础版）----------
  // 打开时按当前列表顺序快照选中项（文件夹在前，与列表一致）；
  // 预览里上移/下移/拖拽调序，序号按调序后顺序重排。
  const openBatchRename = () => {
    setBatchRenameItems(
      selectedItems.map(({ kind, item }) => {
        const dot = item.name.lastIndexOf(".");
        return {
          key: `${kind === "folder" ? "d" : "f"}:${item.id}`,
          kind,
          id: item.id,
          name: item.name,
          ext: kind === "file" && dot > 0 ? item.name.slice(dot) : "",
        };
      }),
    );
    setBatchPrefix("");
    setBatchStart("1");
    setBatchDigits(3);
    setBatchRenameNote("");
    setBatchDragKey(null);
    setModal({ type: "batchRename" });
  };
  const moveBatchItem = (index: number, delta: -1 | 1) => {
    setBatchRenameItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (!moved) return prev;
      next.splice(target, 0, moved);
      return next;
    });
  };
  // 预览行：新名=前缀+序号（补零）+原扩展名；问题行标红并禁确认。
  // 同文件夹视图下还比对未选中的同级项重名；搜索/最近/星标跨文件夹时
  // 只查批内重名，同级冲突由服务端逐项报告。
  const batchStartNum = /^\d+$/.test(batchStart.trim()) ? Number(batchStart.trim()) : NaN;
  const batchPreview = batchRenameItems.map((item, i) => {
    const seq = Number.isNaN(batchStartNum)
      ? ""
      : String(batchStartNum + i).padStart(batchDigits, "0");
    const newName = `${batchPrefix}${seq}${item.ext}`;
    let problem = "";
    if (batchPrefix.includes("/") || batchPrefix.includes("\\")) {
      problem = "前缀不能包含 / 或 \\";
    } else if (Number.isNaN(batchStartNum)) {
      problem = "起始序号要是 0 或正整数";
    } else if (newName.trim() === "" || newName === "." || newName === "..") {
      problem = "新名不合法";
    } else if (item.kind === "folder" && newName.length > 255) {
      problem = "文件夹名最长 255 个字符";
    } else if (newName.length > 512) {
      problem = "名称最长 512 个字符";
    }
    return { item, newName, problem };
  });
  const batchNewNameCounts = new Map<string, number>();
  for (const row of batchPreview) {
    batchNewNameCounts.set(row.newName, (batchNewNameCounts.get(row.newName) ?? 0) + 1);
  }
  const batchSiblingNames =
    view === "files" && !searching
      ? new Set(
          [
            ...visibleFolders
              .filter((f) => !selection.has(`d:${f.id}`))
              .map((f) => f.name),
            ...visibleFiles.filter((f) => !selection.has(`f:${f.id}`)).map((f) => f.name),
          ],
        )
      : null;
  for (const row of batchPreview) {
    if (row.problem) continue;
    if ((batchNewNameCounts.get(row.newName) ?? 0) > 1) {
      row.problem = "与预览中另一项重名";
    } else if (
      batchSiblingNames?.has(row.newName) &&
      row.newName !== row.item.name
    ) {
      row.problem = "同一文件夹里已有同名项";
    }
  }
  const batchHasProblem = batchPreview.some((row) => row.problem !== "");

  // ---------- 点下载直接下载 ----------
  // 手机等移动端点下载直接逐片下载（进度弹窗可暂停/取消），
  // 完成后浏览器直达下载、App 内分享保存；桌面点下载直接弹另存为选位置，
  // 取消不下载。
  // 先关菜单弹窗再下载/弹另存为，不被菜单盖住；另存为在点按
  // 当下同步调用，保住手势激活。
  const startDownloadSingle = (file: FileItem) => {
    setModal(null);
    void requestDownload({
      name: file.name,
      size: file.size,
      run: (handle) => void downloadSingle(file, handle),
    });
  };
  const startDownloadZip = (
    fileIds: number[],
    folderIds: number[],
    opts?: { zipName?: string; title?: string },
  ) => {
    setModal(null);
    const stamp = new Date().toISOString().slice(0, 10);
    const zipName = (opts?.zipName ?? `文件打包-${stamp}.zip`).replace(
      /[/\\:*?"<>|]/g,
      "_",
    );
    void requestDownload({
      name: zipName,
      size: null,
      run: (handle) =>
        void downloadZip(fileIds, folderIds, zipName, opts?.title, handle),
    });
  };
  const confirmTrashItems = (
    fileIds: number[],
    folderIds: number[],
    count: number,
    totalBytes: number,
    subject?: string,
    uploading?: boolean,
  ) => {
    setModal({
      type: "confirm",
      title: "删除到回收站？",
      body: `将删除 ${count} 项${subject ? `「${subject}」` : ""}，总大小 ${formatSize(totalBytes)}。删除后进回收站，可以恢复${uploading ? "；未传完的分片会一并清理" : ""}。`,
      confirmLabel: "删除",
      danger: true,
      onConfirm: () => trashMut.mutate({ fileIds, folderIds }),
    });
  };

  // 列表版（资源管理器详情视图）：表头+行共用同一套列宽——
  // 名称 / 修改日期 / 类型 / 大小 / 文件数量 / 操作（三点，多选时勾选圈）。
  // 文件夹的文件数量为含全部子文件夹的文件总数，文件该列显示 —；
  // 手机窄屏日期分两行、类型截断、表格贴边全宽，五列不横滑；
  // 备注/位置/删除日期/未传完提示收在名称下方小字，不占列。
  const detailGridClass =
    "grid grid-cols-[minmax(0,1fr)_62px_48px_44px_44px_36px] items-center gap-x-1 px-2 sm:grid-cols-[minmax(0,1fr)_104px_84px_64px_56px_76px] sm:gap-x-2 sm:px-3 lg:grid-cols-[minmax(0,1fr)_140px_160px_88px_80px_80px] lg:gap-x-3";
  const rowClass = `min-h-[60px] py-2 transition-colors select-none [-webkit-touch-callout:none] [touch-action:pan-y] ${detailGridClass}`;
  const rowNameClass =
    "min-w-0 flex-1 text-[15px] font-medium leading-5 text-[var(--text)] sm:text-[15px]";
  const rowSubClass =
    "mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-4 text-[var(--dim)]";
  const rowCellClass =
    "min-w-0 truncate text-[11px] leading-4 text-[var(--dim)] tabular-nums sm:text-[13px] sm:leading-5";
  const rowNumClass = `${rowCellClass} text-right`;
  const rowNameSelClass =
    "min-w-0 flex-1 text-[15px] font-medium leading-5 text-white";
  const rowSubSelClass =
    "mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-4 text-white/70";
  const rowCellSelClass =
    "min-w-0 truncate text-[11px] leading-4 text-white/85 tabular-nums sm:text-[13px] sm:leading-5";
  const rowNumSelClass = `${rowCellSelClass} text-right`;
  const rowIconClass = "h-5 w-5 sm:h-[22px] sm:w-[22px]";
  // 参考图式图标块：文件夹橙色圆角方块，文件灰底圆角方块
  const folderTileClass =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--amber)] text-white sm:h-10 sm:w-10";
  const fileTileClass =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--surface-alt)] text-[var(--dim)] sm:h-10 sm:w-10";
  const iconBtnClass =
    "shrink-0 flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]";
  const rowDotsClass =
    "shrink-0 flex items-center justify-center w-9 h-9 rounded-[12px] border border-[var(--border)] bg-[var(--surface-alt)]/60 text-[var(--dim)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]";
  const rowDotsSelectedClass =
    "shrink-0 flex items-center justify-center w-9 h-9 rounded-[12px] border border-white/25 bg-white/10 text-white hover:bg-white/20";
  const toolbarBtnClass =
    "flex h-10 items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 text-[15px] bg-[var(--surface)] text-[var(--text)] transition-colors hover:bg-[var(--surface-alt)] disabled:opacity-50 sm:h-9 sm:text-sm";
  const primaryBtnClass =
    "px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--on-accent)] font-medium disabled:opacity-50";
  const dangerBtnClass =
    "px-4 py-2 rounded-full bg-[var(--danger)] text-white font-medium disabled:opacity-50";
  // 选中行酒红高亮（暖色风格），行内文字随之转白，见各行 sel 分支
  const selectedRowClass = (key: string) =>
    selection.has(key)
      ? "bg-[#9c3040] text-white"
      : selecting
        ? "hover:bg-[var(--surface-alt)]"
        : "hover:bg-[var(--surface-alt)]/60";

  // 修改日期单元格：窄屏日期/时间两行，宽屏一行
  const renderDateCell = (iso: string, selected = false) => {
    const parts = formatDateParts(iso);
    return (
      <span
        className={selected ? rowCellSelClass : rowCellClass}
        title={formatDate(iso)}
      >
        <span className="block lg:inline">{parts.date}</span>
        <span className="block lg:ml-1.5 lg:inline">{parts.time}</span>
      </span>
    );
  };

  // 表头：前四列可点按排序（再点一次反向，与排序菜单同一状态），
  // 文件数量列只显示不排序；操作列留空与行三点对齐。
  const renderDetailHeader = () => {
    const columns: { label: string; field?: SortField; align?: string }[] = [
      { label: "名称", field: "name" },
      { label: "修改日期", field: "date" },
      { label: "类型", field: "type" },
      { label: "大小", field: "size", align: "text-right" },
      { label: "文件数量", align: "text-right" },
    ];
    return (
      <div
        className={`${detailGridClass} border-b border-[var(--border)] py-1.5 text-[11px] font-semibold text-[var(--text)] sm:py-2 sm:text-[13px]`}
      >
        {columns.map((col) =>
          col.field ? (
            <button
              key={col.label}
              type="button"
              aria-label={`按${col.label}排序`}
              aria-pressed={sortFieldOf(sortKey) === col.field}
              title={`按${col.label}排序，再点一次反向`}
              className={`min-h-0 min-w-0 truncate rounded px-0.5 py-1 hover:bg-[var(--surface-alt)] ${col.align ?? "text-left"}`}
              onClick={() => {
                const field = col.field as SortField;
                if (sortFieldOf(sortKey) === field) {
                  setSortKey(sortKeyOf(field, sortKey.endsWith("Asc") ? "desc" : "asc"));
                } else {
                  setSortKey(sortKeyOf(field, "asc"));
                }
              }}
            >
              {col.label}
              {sortFieldOf(sortKey) === col.field && (
                <span aria-hidden="true">{sortKey.endsWith("Asc") ? " ↑" : " ↓"}</span>
              )}
            </button>
          ) : (
            <span key={col.label} className={`min-w-0 whitespace-nowrap py-1 ${col.align ?? ""}`}>
              {col.label}
            </span>
          ),
        )}
        <span className="min-w-0 whitespace-nowrap py-1 text-right">操作</span>
      </div>
    );
  };

  const renderFolderRow = (folder: FolderItem) => {
    const key = `d:${folder.id}`;
    const sel = selection.has(key);
    // 名称下小字只显位置/删除日期（文件数量在「文件数量」列）
    const subText = [
      folder.path ? `位于 ${folder.path}` : "",
      folder.trashedAt ? `删除于 ${formatDate(folder.trashedAt)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <div key={key} className={`${rowClass} ${selectedRowClass(key)}`} {...longPressProps(key)}>
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          {!selecting && (
            <input
              type="checkbox"
              data-no-longpress
              aria-label={`选择文件夹 ${folder.name}`}
              className="hidden h-5 w-5 shrink-0 accent-[#b84e2e] sm:block"
              checked={selection.has(key)}
              onChange={() => toggleSelect(key)}
            />
          )}
          <span className={folderTileClass}>
            <Icon d={PATHS.folder} size={22} className={rowIconClass} />
          </span>
          <button
            type="button"
            className="min-h-11 min-w-0 flex-1 text-left"
            aria-label={selecting ? `切换选择文件夹 ${folder.name}` : `打开文件夹 ${folder.name}`}
            onClick={() =>
              selecting ? toggleSelect(key) : view !== "trash" && enterFolder(folder.id)
            }
          >
            <span className="flex items-center gap-[6px]">
              <NameText
                name={folder.name}
                isFolder
                query={searching ? searchQuery : undefined}
                className={sel ? rowNameSelClass : rowNameClass}
              />
              {folder.starred && (
                <span className="shrink-0 text-[var(--amber)]" aria-label="已加星标">
                  <Icon d={PATHS.star} size={16} />
                </span>
              )}
            </span>
            {(subText || folder.collaboratorAccess !== "inherit") && (
              <span className={sel ? rowSubSelClass : rowSubClass}>
                <AccessBadge item={folder} />
                {subText && (
                  <span className="min-w-0 truncate font-mono-num" title={subText}>
                    {subText}
                  </span>
                )}
              </span>
            )}
          </button>
        </div>
        {renderDateCell(folder.updatedAt, sel)}
        <span className={sel ? rowCellSelClass : rowCellClass} title="文件夹">
          文件夹
        </span>
        <span
          className={sel ? rowNumSelClass : rowNumClass}
          title={`${folder.totalSize.toLocaleString()} 字节`}
        >
          {formatSize(folder.totalSize)}
        </span>
        <span
          className={sel ? rowNumSelClass : rowNumClass}
          title={`含子文件夹共 ${folder.fileCount} 个文件`}
          aria-label={`${folder.fileCount} 个文件`}
        >
          {folder.fileCount}
        </span>
        <span className="flex items-center justify-end">
          {selecting ? (
            renderCheckCircle(key, folder.name, false, true)
          ) : (
            view !== "trash" && (
              <button
                type="button"
                data-no-longpress
                className={sel ? rowDotsSelectedClass : rowDotsClass}
                aria-label={`${folder.name} 的更多操作`}
                onClick={(e) => openItemMenu(e, { folder })}
              >
                <Icon d={PATHS.dots} />
              </button>
            )
          )}
        </span>
      </div>
    );
  };

  const renderFileRow = (file: FileItem) => {
    const key = `f:${file.id}`;
    const sel = selection.has(key);
    const subText = [
      file.path ? `位于 ${file.path}` : "",
      file.trashedAt ? `删除于 ${formatDate(file.trashedAt)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <div key={key} className={`${rowClass} ${selectedRowClass(key)}`} {...longPressProps(key)}>
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          {!selecting && (
            <input
              type="checkbox"
              data-no-longpress
              aria-label={`选择文件 ${file.name}`}
              className="hidden h-5 w-5 shrink-0 accent-[#b84e2e] sm:block"
              checked={selection.has(key)}
              onChange={() => toggleSelect(key)}
            />
          )}
          <span className={fileTileClass}>
            <Icon d={fileIconPath(file)} size={22} className={rowIconClass} />
          </span>
          <button
            type="button"
            className="min-h-11 min-w-0 flex-1 text-left"
            aria-label={selecting ? `切换选择文件 ${file.name}` : `预览文件 ${file.name}`}
            onPointerDown={() => {
              if (!selecting) void prefetchPreviewImage(file);
            }}
            onClick={() =>
              selecting
                ? toggleSelect(key)
                : file.status === "ready" && void openPreview(file)
            }
          >
            <span className="flex items-center gap-[6px]">
              <NameText
                name={file.name}
                query={searching ? searchQuery : undefined}
                className={sel ? rowNameSelClass : rowNameClass}
              />
              {file.starred && (
                <span className="shrink-0 text-[var(--amber)]" aria-label="已加星标">
                  <Icon d={PATHS.star} size={16} />
                </span>
              )}
            </span>
            {(file.note || subText || file.collaboratorAccess !== "inherit") && (
              <span className={sel ? rowSubSelClass : rowSubClass}>
                <AccessBadge item={file} />
                {file.note && (
                  <span className="min-w-0 truncate" title={file.note}>
                    备注：
                    <HighlightText
                      text={file.note}
                      query={searching ? searchQuery : undefined}
                    />
                  </span>
                )}
                {subText && (
                  <span className="min-w-0 truncate font-mono-num" title={subText}>
                    {subText}
                  </span>
                )}
              </span>
            )}
            {file.status === "uploading" && (
              <span className="mt-0.5 block truncate text-xs leading-4 text-[var(--amber)]">
                未传完——重新选择同名同大小文件即可断点续传，或删除清理
              </span>
            )}
          </button>
        </div>
        {renderDateCell(file.updatedAt, sel)}
        <span
          className={sel ? rowCellSelClass : rowCellClass}
          title={explorerTypeLabel(file)}
        >
          {explorerTypeLabel(file)}
        </span>
        <span
          className={sel ? rowNumSelClass : rowNumClass}
          title={`${file.size.toLocaleString()} 字节`}
        >
          {formatSize(file.size)}
        </span>
        <span
          className={sel ? rowNumSelClass : rowNumClass}
          aria-label="文件数量不适用"
        >
          —
        </span>
        <span className="flex items-center justify-end gap-0.5">
          {selecting ? (
            renderCheckCircle(key, file.name, false, true)
          ) : (
            <>
              {view !== "trash" && file.status === "ready" && (
                <button
                  type="button"
                  data-no-longpress
                  className={`${rowDotsClass} hidden sm:flex`}
                  aria-label={`下载 ${file.name}`}
                  onClick={() => startDownloadSingle(file)}
                >
                  <Icon d={PATHS.download} />
                </button>
              )}
              {view !== "trash" && (
                <button
                  type="button"
                  data-no-longpress
                  className={sel ? rowDotsSelectedClass : rowDotsClass}
                  aria-label={`${file.name} 的更多操作`}
                  onClick={(e) => openItemMenu(e, { file })}
                >
                  <Icon d={PATHS.dots} />
                </button>
              )}
            </>
          )}
        </span>
      </div>
    );
  };

  // 网格（图标）卡片：列数随屏宽走（手机 3、sm 4、lg 5、xl 6），
  // 只显示预览+名称，不显示大小/日期/备注等副信息（详情看三点菜单
  // 「详情」）。预览置顶、4:3 随卡宽缩放，图片铺满成墙；名称在下
  // 两行省略；三点/多选勾选圈浮在预览右上角、桌面复选框浮左上角、
  // 权限徽标与未传完浮预览底部，卡底不留空占位，同行等高齐整。
  // 选中整卡高亮+描边，点按预览或名称打开/切换勾选。
  const cardNameClass =
    "line-clamp-2 min-h-9 break-words text-[13px] font-medium leading-[18px] sm:min-h-10 sm:text-sm sm:leading-5";
  const cardDotsClass =
    "absolute right-1 top-1 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)]/85 text-[var(--dim)] shadow-sm backdrop-blur hover:bg-[var(--surface)]";
  const cardPreviewClass =
    "relative flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[18px] sm:rounded-[20px]";
  const cardCheckboxClass =
    "absolute left-2 top-2 z-10 hidden h-5 w-5 rounded accent-[#b84e2e] shadow sm:block";
  const cardBadgeWrapClass =
    "absolute bottom-1.5 left-1.5 z-10 rounded-md bg-[var(--surface)]/85 backdrop-blur";
  const renderFolderCard = (folder: FolderItem) => {
    const key = `d:${folder.id}`;
    const selected = selection.has(key);
    const open = () =>
      selecting ? toggleSelect(key) : view !== "trash" && enterFolder(folder.id);
    return (
      <div
        key={key}
        className={`relative flex h-full flex-col rounded-[24px] p-1.5 shadow-[0_2px_10px_rgba(120,72,20,0.07)] transition-shadow select-none [-webkit-touch-callout:none] [touch-action:pan-y] sm:rounded-[26px] sm:p-2 sm:hover:shadow-md ${
          selected
            ? "bg-[var(--accent-soft)]/70 ring-2 ring-[var(--accent)]/60"
            : "bg-[var(--surface-alt)]"
        }`}
        {...longPressProps(key)}
      >
        <div
          className={`${cardPreviewClass} bg-[var(--surface)] text-[var(--amber)]`}
          onClick={open}
        >
          <Icon d={PATHS.folder} size={64} className="h-12 w-12 sm:h-14 sm:w-14" />
          {folder.collaboratorAccess !== "inherit" && (
            <span className={cardBadgeWrapClass}>
              <AccessBadge item={folder} />
            </span>
          )}
        </div>
        {selecting ? (
          renderCheckCircle(key, folder.name, true)
        ) : (
          <>
            {view !== "trash" && (
              <button
                type="button"
                data-no-longpress
                className={cardDotsClass}
                aria-label={`${folder.name} 的更多操作`}
                onClick={(e) => openItemMenu(e, { folder })}
              >
                <Icon d={PATHS.dots} />
              </button>
            )}
            <input
              type="checkbox"
              data-no-longpress
              aria-label={`选择文件夹 ${folder.name}`}
              className={cardCheckboxClass}
              checked={selected}
              onChange={() => toggleSelect(key)}
            />
          </>
        )}
        <button
          type="button"
          className="min-w-0 px-0.5 pt-1.5 text-left sm:pt-2"
          aria-label={selecting ? `切换选择文件夹 ${folder.name}` : `打开文件夹 ${folder.name}`}
          title={folder.name}
          onClick={open}
        >
          <span className={cardNameClass}>
            <HighlightText text={folder.name} query={searching ? searchQuery : undefined} />
            {folder.starred && (
              <span className="ml-1 inline-block align-[-2px] text-[var(--amber)]" aria-label="已加星标">
                <Icon d={PATHS.star} size={15} className="h-3.5 w-3.5 sm:h-[15px] sm:w-[15px]" />
              </span>
            )}
          </span>
          {folder.path && (
            <span
              className="mt-0.5 block truncate text-[11px] leading-4 text-[var(--dim)]"
              title={`位于 ${folder.path}`}
            >
              位于 {folder.path}
            </span>
          )}
        </button>
      </div>
    );
  };

  const renderFileCard = (file: FileItem) => {
    const key = `f:${file.id}`;
    const selected = selection.has(key);
    const isImage = previewKind(file) === "image";
    const open = () =>
      selecting
        ? toggleSelect(key)
        : file.status === "ready" && void openPreview(file);
    return (
      <div
        key={key}
        className={`relative flex h-full flex-col rounded-[24px] border p-1.5 shadow-[0_2px_10px_rgba(120,72,20,0.07)] transition-shadow select-none [-webkit-touch-callout:none] [touch-action:pan-y] sm:rounded-[26px] sm:p-2 sm:hover:shadow-md ${
          selected
            ? "border-transparent bg-[var(--accent-soft)]/70 ring-2 ring-[var(--accent)]/60"
            : "border-[var(--border)] bg-[var(--surface)]"
        }`}
        {...longPressProps(key)}
      >
        <div
          className={`${cardPreviewClass} bg-[var(--surface-alt)] text-[var(--dim)]`}
          onPointerDown={() => {
            if (!selecting) void prefetchPreviewImage(file);
          }}
          onClick={open}
        >
          {isImage && file.size <= 3 * 1024 * 1024 ? (
            <ImageThumb file={file} />
          ) : (
            <Icon d={fileIconPath(file)} size={44} className="h-10 w-10 sm:h-11 sm:w-11" />
          )}
          {file.status === "uploading" && (
            <span className="absolute inset-x-0 bottom-0 z-10 bg-[var(--amber)]/90 px-1.5 py-0.5 text-center text-[11px] font-medium leading-4 text-white">
              未传完，可断点续传
            </span>
          )}
          {file.collaboratorAccess !== "inherit" && file.status !== "uploading" && (
            <span className={cardBadgeWrapClass}>
              <AccessBadge item={file} />
            </span>
          )}
        </div>
        {selecting ? (
          renderCheckCircle(key, file.name, true)
        ) : (
          <>
            {view !== "trash" && (
              <button
                type="button"
                data-no-longpress
                className={cardDotsClass}
                aria-label={`${file.name} 的更多操作`}
                onClick={(e) => openItemMenu(e, { file })}
              >
                <Icon d={PATHS.dots} />
              </button>
            )}
            <input
              type="checkbox"
              data-no-longpress
              aria-label={`选择文件 ${file.name}`}
              className={cardCheckboxClass}
              checked={selected}
              onChange={() => toggleSelect(key)}
            />
          </>
        )}
        <button
          type="button"
          className="min-w-0 px-0.5 pt-1.5 text-left sm:pt-2"
          aria-label={selecting ? `切换选择文件 ${file.name}` : `预览文件 ${file.name}`}
          title={file.name}
          onPointerDown={() => {
            if (!selecting) void prefetchPreviewImage(file);
          }}
          onClick={open}
        >
          <span className={cardNameClass}>
            <HighlightText text={file.name} query={searching ? searchQuery : undefined} />
            {file.starred && (
              <span className="ml-1 inline-block align-[-2px] text-[var(--amber)]" aria-label="已加星标">
                <Icon d={PATHS.star} size={15} className="h-3.5 w-3.5 sm:h-[15px] sm:w-[15px]" />
              </span>
            )}
          </span>
          {file.path && (
            <span
              className="mt-0.5 block truncate text-[11px] leading-4 text-[var(--dim)]"
              title={`位于 ${file.path}`}
            >
              位于 {file.path}
            </span>
          )}
        </button>
      </div>
    );
  };

  const queue = queueRef.current;
  // 传输页任务表：上传队列 + 下载记录合成一张表（与 box 版一致）。
  // 顺序同 box：传输中、等待、暂停在前按入队序，已结束靠后、最近的在前。
  const transferTasks: TransferTaskView[] = [
    ...queue.map((item): TransferTaskView => {
      const running =
        item.status === "queued" ||
        item.status === "uploading" ||
        item.status === "retry-wait";
      const status: TransferStatus = item.paused && running
        ? "paused"
        : item.status === "uploading"
          ? "active"
          : item.status === "queued" || item.status === "retry-wait"
            ? "waiting"
            : item.status === "discarded"
              ? "cancelled"
              : item.status;
      return {
        id: `up-${item.key}`,
        seq: item.key,
        dir: "up",
        name: item.file.name,
        size: item.file.size,
        done:
          item.status === "done" || item.status === "skipped"
            ? item.file.size
            : item.uploadedBytes,
        status,
        note:
          item.status === "done" || item.message === "排队中" ? "" : item.message,
        speed: item.speed,
        running,
        paused: item.paused && running,
        onToggle: running ? () => togglePauseItem(item) : undefined,
        onCancel: running ? () => discardItem(item) : undefined,
      };
    }),
    ...downloadRecordsRef.current.map((rec): TransferTaskView => {
      const running = rec.status === "active" || rec.status === "paused";
      return {
        id: `down-${rec.key}`,
        seq: rec.key,
        dir: "down",
        name: rec.name,
        size: rec.size,
        done: rec.done,
        status: rec.status,
        note: rec.note,
        speed: rec.speed,
        running,
        paused: rec.status === "paused",
        actionsDisabled: running && downloadState?.phase !== "downloading",
        onToggle: running
          ? () => (rec.status === "paused" ? resumeDownload() : pauseDownload())
          : undefined,
        onCancel: running ? () => cancelDownload() : undefined,
      };
    }),
  ].sort((a, b) => {
    const rank = (t: TransferTaskView) =>
      t.status === "active" ? 0 : t.status === "waiting" ? 1 : t.status === "paused" ? 2 : 3;
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return ra < 3 ? a.seq - b.seq : b.seq - a.seq;
  });
  const transferActiveCount = transferTasks.filter((t) => t.running).length;
  const transferFailedCount = transferTasks.filter(
    (t) => t.status === "failed" || t.status === "cancelled",
  ).length;
  const shownTransferTasks = transferTasks.filter((t) =>
    transferInTab(t, transferTab),
  );
  const cancelAllTransfers = () => {
    const running = transferTasks.filter((t) => t.running);
    if (running.length === 0) {
      showToast("没有进行中的传输任务");
      return;
    }
    setModal({
      type: "confirm",
      title: "全部取消",
      body: `取消全部 ${running.length} 个进行中/暂停的上传下载任务？`,
      confirmLabel: "全部取消",
      danger: true,
      onConfirm: () => {
        for (const t of running) t.onCancel?.();
        showToast(`已取消 ${running.length} 个传输任务`);
      },
    });
  };
  const clearFinishedTransfers = () => {
    const before =
      queueRef.current.length + downloadRecordsRef.current.length;
    queueRef.current = queueRef.current.filter(
      (q) =>
        q.status === "queued" || q.status === "uploading" || q.status === "retry-wait",
    );
    downloadRecordsRef.current = downloadRecordsRef.current.filter(
      (r) => r.status === "active" || r.status === "paused",
    );
    const cleared =
      before - queueRef.current.length - downloadRecordsRef.current.length;
    bumpQueue();
    showToast(
      cleared > 0 ? `已清除 ${cleared} 条已完成/失败记录` : "没有可清除的记录",
    );
  };
  // 后台上传胶囊（同 box）：本批还剩个数 + 总进度，点它进传输页
  const activeUploads = queue.filter(
    (q) => q.status === "queued" || q.status === "uploading" || q.status === "retry-wait",
  );
  const pillBatchItems =
    activeUploads.length > 0
      ? queue.filter((q) => q.batch === (activeUploads[0] as QueueItem).batch)
      : [];
  const pillTotal = pillBatchItems.reduce((sum, q) => sum + q.file.size, 0);
  const pillDone = pillBatchItems.reduce(
    (sum, q) =>
      sum +
      (q.status === "done" || q.status === "skipped" ? q.file.size : q.uploadedBytes),
    0,
  );
  const pillPct =
    pillTotal > 0 ? Math.min(100, Math.round((pillDone / pillTotal) * 100)) : 100;
  const capacity = capacityQuery.data;
  const listLoading =
    (globalTypeFilter && typeQuery.isPending) ||
    (searching && searchResult.isPending) ||
    (view === "files" && !searching && !globalTypeFilter && listQuery.isPending) ||
    (view === "recent" && !searching && !globalTypeFilter && recentQuery.isPending) ||
    (view === "starred" && !searching && !globalTypeFilter && starredQuery.isPending) ||
    (view === "trash" && trashQuery.isPending);
  const listError = globalTypeFilter
    ? typeQuery.error
    : searching
      ? searchResult.error
      : view === "trash"
        ? trashQuery.error
        : view === "recent"
          ? recentQuery.error
          : view === "starred"
            ? starredQuery.error
            : listQuery.error;

  // 三点菜单面板：桌面锚定下拉（贴按钮、靠边夹紧、放不下向上翻），移动底部抽屉
  const isItemMenu =
    modal?.type === "item" || modal?.type === "itemAccess" || modal?.type === "itemDetail";
  const menuAnchor = isItemMenu ? modal.anchor : null;
  const menuPanelStyle: React.CSSProperties | undefined =
    isItemMenu && isDesktop && menuAnchor
      ? (() => {
          const width = Math.min(320, window.innerWidth - 16);
          const left = Math.min(
            Math.max(8, menuAnchor.right - width),
            Math.max(8, window.innerWidth - width - 8),
          );
          const spaceBelow = window.innerHeight - menuAnchor.bottom - 12;
          const flipUp = spaceBelow < 260 && menuAnchor.top > window.innerHeight / 2;
          return flipUp
            ? {
                left,
                width,
                bottom: window.innerHeight - menuAnchor.top + 4,
                maxHeight: Math.max(160, menuAnchor.top - 12),
              }
            : {
                left,
                width,
                top: menuAnchor.bottom + 4,
                maxHeight: Math.max(160, spaceBelow),
              };
        })()
      : undefined;

  // 顶部下拉菜单统一样式（我的文件/类型/排序/授权/更多）
  // 四下拉手机等宽一格（w-full 撑满格子、文字截断不溢出），桌面自然宽
  const dropBtnClass =
    "flex h-10 w-full min-w-0 items-center justify-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px] transition-colors hover:bg-[var(--surface-alt)] disabled:opacity-50 sm:w-auto sm:gap-1.5 sm:px-3.5 sm:text-sm";
  const dropBtnActiveClass =
    "flex h-10 w-full min-w-0 items-center justify-center gap-1 rounded-full border border-transparent bg-[#9c3040] px-2 text-[13px] font-medium text-[#fff8f0] transition-colors disabled:opacity-50 sm:w-auto sm:gap-1.5 sm:px-3.5 sm:text-sm";
  const dropPanelClass =
    "menu-pop fixed z-[90] overflow-y-auto rounded-[24px] border border-[var(--border)] bg-[var(--surface)] py-2 shadow-[0_16px_40px_rgba(90,50,15,0.18)]";
  // 面板定位：贴按钮下方，横向夹紧在屏幕内（靠边自动改对齐），
  // 高度只占按钮下方到屏幕底部（手机再预留底部导航 96px），放不下且按钮在下半屏时向上翻。
  const topPanelStyle = (
    preferredWidth: number,
    align: "left" | "right",
  ): React.CSSProperties => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(preferredWidth, vw - 16);
    const a = topMenuAnchor;
    if (!a) return { width, left: 8, top: 8 };
    const rawLeft = align === "right" ? a.right - width : a.left;
    const left = Math.min(Math.max(8, rawLeft), Math.max(8, vw - width - 8));
    const top = a.bottom + 6;
    const spaceBelow = vh - top - (vw < 640 ? 96 : 16);
    if (spaceBelow < 220 && a.top > vh / 2) {
      return { width, left, bottom: vh - a.top + 6, maxHeight: Math.max(160, a.top - 16) };
    }
    return { width, left, top, maxHeight: Math.max(160, spaceBelow) };
  };
  const dropItemClass =
    "flex min-h-11 w-full items-center gap-2.5 px-4 py-2 text-left text-[15px] hover:bg-[var(--surface-alt)] disabled:opacity-60";

  const navTabs: { key: View; label: string; short: string; icon: string }[] = [
    { key: "files", label: "我的文件", short: "我的文件", icon: PATHS.folder },
    { key: "recent", label: "最近使用", short: "最近", icon: PATHS.clock },
    { key: "starred", label: "已加星标", short: "星标", icon: PATHS.star },
    { key: "trash", label: "回收站", short: "回收站", icon: PATHS.trash },
    { key: "storage", label: "存储空间", short: "存储", icon: PATHS.storage },
  ];
  const goView = (key: View) => {
    setSearchInput("");
    setSearchQuery("");
    // 切换入口清类型筛选：不然上个页面选的类型会带过来，
    // 最近使用/星标会被筛得只剩该类型甚至空无一物，看着像没记录。
    setTypeFilter("all");
    if (key === "files") setFolderId(null);
    setView(key);
  };
  // 「我的文件」下拉按钮上显示当前视图（搜索时按我的文件算）
  const currentViewTab = navTabs.find(
    (t) => t.key === (searching ? "files" : view),
  ) ?? { key: "files" as View, label: "我的文件", short: "我的文件", icon: PATHS.folder };

  return (
    <div className="min-h-dvh-safe bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {/* 点外关闭顶部下拉：遮罩放根层全屏，盖住文件卡片/FAB/批量栏，
          菜单打开时 header 抬到遮罩之上，面板可点、菜单可直接切换 */}
      {topMenu && (
        <button
          type="button"
          aria-label="关闭下拉菜单"
          className="fixed inset-0 z-[80] cursor-default"
          onClick={() => setTopMenu(null)}
        />
      )}
      {dragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--accent)]/80 pointer-events-none px-6">
          <p className="text-white text-xl font-display text-center">
            松手上传到{folderId === null ? "「我的文件」" : "当前文件夹"}
          </p>
        </div>
      )}

      {/* 单列布局：入口已合并进顶部「我的文件」下拉，手机/桌面同一行四下拉 */}
      <div className="mx-auto w-full max-w-[1000px]">
        <div className="min-w-0">
      <header className={`${topMenu ? "z-[85]" : "z-30"} relative bg-[var(--bg)] pt-safe lg:sticky lg:top-0`}>
        <div className="px-[14px] pt-2 pb-1 sm:px-6 lg:pt-6 lg:pb-2">
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]">
              <Icon d={PATHS.search} size={20} />
            </span>
            <input
              {...FIELDS.searchFiles.query}
              aria-label="搜索文件名/备注"
              placeholder="搜索文件名/备注"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (
                  e.target.value.trim() &&
                  (view === "trash" || view === "storage" || view === "transfers")
                ) {
                  setView("files");
                }
              }}
              className="h-11 w-full rounded-full bg-[var(--surface)] border border-[var(--border)] pl-11 pr-10 text-sm outline-none focus:bg-[var(--surface)] focus:border-[var(--accent)] lg:h-12"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="清除搜索"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full text-[var(--dim)]"
                onClick={() => setSearchInput("")}
              >
                <Icon d={PATHS.close} size={18} />
              </button>
            )}
          </div>

          {/* 工具行：一行四下拉（我的文件/类型/授权/更多）；多选时变已选状态栏 */}
          {selecting ? (
            <div className="relative z-[60] mt-1.5 flex items-center gap-1 lg:mt-2">
              <button
                type="button"
                aria-label="退出多选"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-alt)]"
                onClick={() => setSelection(new Set())}
              >
                <Icon d={PATHS.close} size={22} />
              </button>
              <span className="min-w-0 truncate text-[17px] font-medium" role="status">
                已选择 {selection.size} 项
              </span>
              <span className="flex-1" />
              <button
                type="button"
                aria-label="下载已选项"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--accent)] hover:bg-[var(--surface-alt)]"
                onClick={() => {
                  if (singleSelected?.kind === "file") {
                    startDownloadSingle(singleSelected.item as FileItem);
                  } else {
                    startDownloadZip(selectedFileIds, selectedFolderIds);
                  }
                }}
              >
                <Icon d={PATHS.download} size={22} />
              </button>
              {view === "trash" ? (
                <button
                  type="button"
                  aria-label="恢复已选项"
                  disabled={!selectedCanWrite}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--accent)] hover:bg-[var(--surface-alt)] disabled:opacity-45"
                  onClick={() =>
                    restoreMut.mutate({ fileIds: selectedFileIds, folderIds: selectedFolderIds })
                  }
                >
                  <Icon d={PATHS.restore} size={22} />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="删除已选项"
                  disabled={!selectedCanWrite}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--brick)] hover:bg-[var(--surface-alt)] disabled:opacity-45"
                  onClick={() =>
                    confirmTrashItems(
                      selectedFileIds,
                      selectedFolderIds,
                      selection.size,
                      selectedBytes,
                    )
                  }
                >
                  <Icon d={PATHS.trash} size={22} />
                </button>
              )}
              <button
                type="button"
                aria-label={allSelected ? "取消全选当前列表" : "全选当前列表"}
                aria-pressed={allSelected}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--accent)] hover:bg-[var(--surface-alt)]"
                onClick={() =>
                  setSelection(allSelected ? new Set() : new Set(visibleKeys))
                }
              >
                <Icon d={PATHS.grid} size={22} />
              </button>
            </div>
          ) : (
            <div className="relative z-[60] mt-2 grid grid-cols-[1.35fr_0.9fr_0.9fr_0.85fr] items-center gap-1.5 sm:flex sm:gap-2">
              {/* 我的文件下拉：入口行合并于此（我的文件/最近/星标/回收站/存储），
                  按钮上显示当前视图 */}
              <div className="relative min-w-0">
                <button
                  type="button"
                  aria-label={`云盘入口，当前${currentViewTab.label}`}
                  aria-haspopup="menu"
                  aria-expanded={topMenu === "view"}
                  className={topMenu === "view" || view !== "files" ? dropBtnActiveClass : dropBtnClass}
                  onClick={(e) => toggleTopMenu("view", e)}
                >
                  <span className="hidden shrink-0 sm:block">
                    <Icon d={currentViewTab.icon} size={17} />
                  </span>
                  <span className="min-w-0 truncate sm:hidden">{currentViewTab.short}</span>
                  <span className="hidden truncate sm:inline">{currentViewTab.label}</span>
                  <span className="shrink-0">
                    <Icon d={PATHS.chevronDown} size={16} />
                  </span>
                </button>
                {topMenu === "view" && (
                  <div role="menu" aria-label="云盘入口" data-top-menu-panel="" style={topPanelStyle(248, "left")} className={dropPanelClass}>
                    {navTabs.map((tab) => {
                      const active = !searching && view === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          aria-label={tab.label}
                          aria-current={active ? "page" : undefined}
                          className={`${dropItemClass} ${active ? "font-medium text-[var(--accent)]" : ""}`}
                          onClick={() => {
                            setTopMenu(null);
                            goView(tab.key);
                          }}
                        >
                          <span className="shrink-0 text-[var(--dim)]">
                            <Icon d={tab.icon} size={19} />
                          </span>
                          <span className="flex-1">{tab.label}</span>
                          {tab.key === "storage" && (
                            <span className="text-[13px] text-[var(--dim)] font-mono-num">
                              {capacity ? formatSize(capacity.usedBytes) : "…"}
                            </span>
                          )}
                          {active && <Icon d={PATHS.check} size={18} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 类型下拉：全部/文件夹/图片/音乐/视频/文档/压缩包/其他，带计数；
                  回收站/存储里不套用筛选，按钮保留占位但禁用明示 */}
              <div className="relative min-w-0">
                  <button
                    type="button"
                    aria-label={
                      view === "trash" || view === "storage" || view === "transfers"
                        ? "类型筛选（当前页面不适用）"
                        : `类型筛选，当前${currentType.label}`
                    }
                    aria-haspopup="menu"
                    aria-expanded={topMenu === "type"}
                    disabled={view === "trash" || view === "storage" || view === "transfers"}
                    title={
                      view === "trash" || view === "storage" || view === "transfers"
                        ? "当前页面不按类型筛选"
                        : undefined
                    }
                    className={typeFilter !== "all" || topMenu === "type" ? dropBtnActiveClass : dropBtnClass}
                    onClick={(e) => toggleTopMenu("type", e)}
                  >
                    <span className="hidden shrink-0 sm:block">
                      <Icon d={currentType.icon} size={17} />
                    </span>
                    <span className="min-w-0 truncate sm:hidden">
                      {typeFilter === "all" ? "类型" : currentType.label}
                    </span>
                    <span className="hidden truncate sm:inline">类型·{currentType.label}</span>
                    <span className="shrink-0">
                      <Icon d={PATHS.chevronDown} size={16} />
                    </span>
                  </button>
                  {topMenu === "type" && (
                    <div role="menu" aria-label="类型筛选" data-top-menu-panel="" style={topPanelStyle(240, "left")} className={dropPanelClass}>
                      <p className="px-4 pb-1 pt-1.5 text-sm font-medium text-[var(--dim)]">
                        {searching
                          ? "按类型查看（搜索结果内）"
                          : view === "recent"
                            ? "按类型查看（最近使用内）"
                            : view === "starred"
                              ? "按类型查看（已加星标内）"
                              : "按类型查看（全云盘）"}
                      </p>
                      {TYPE_FILTERS.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          role="menuitemradio"
                          aria-checked={typeFilter === t.value}
                          aria-label={t.value === "all" ? "全部类型" : `只看${t.label}`}
                          className={`${dropItemClass} ${typeFilter === t.value ? "font-medium text-[var(--accent)]" : ""}`}
                          onClick={() => {
                            setTypeFilter(t.value);
                            setTopMenu(null);
                          }}
                        >
                          <span className="shrink-0 text-[var(--dim)]">
                            <Icon d={t.icon} size={19} />
                          </span>
                          <span className="flex-1">{t.label}</span>
                          <span className="text-[13px] text-[var(--dim)] font-mono-num">
                            {view === "files" && !searching && !globalTypeCounts
                              ? "…"
                              : typeCounts[t.value]}
                          </span>
                          {typeFilter === t.value && <Icon d={PATHS.check} size={18} />}
                        </button>
                      ))}
                    </div>
                  )}
              </div>

              {/* 授权下拉：全局协作者权限生效值，只有主人能改，协作者只看 */}
              <div className="relative min-w-0">
                <button
                  type="button"
                  aria-label={`协作者权限，当前${access ? ACCESS_SHORT[access.collaboratorAccess] : "读取中"}`}
                  aria-haspopup="menu"
                  aria-expanded={topMenu === "access"}
                  className={topMenu === "access" ? dropBtnActiveClass : dropBtnClass}
                  onClick={(e) => toggleTopMenu("access", e)}
                >
                  <span className="hidden shrink-0 sm:block">
                    <Icon d={PATHS.shield} size={17} />
                  </span>
                  <span className="min-w-0 truncate sm:hidden">授权</span>
                  <span className="hidden truncate sm:inline">
                    授权·{access ? ACCESS_SHORT[access.collaboratorAccess] : "…"}
                  </span>
                  <span className="shrink-0">
                    <Icon d={PATHS.chevronDown} size={16} />
                  </span>
                </button>
                {topMenu === "access" && (
                  <div role="menu" aria-label="协作者权限" data-top-menu-panel="" style={topPanelStyle(288, "left")} className={dropPanelClass}>
                    <p className="px-4 pb-1 pt-1.5 text-sm font-medium text-[var(--dim)]">
                      协作者权限（全局）
                    </p>
                    {(
                      [
                        { value: "full", label: "全读写", desc: "协作者可查看、下载和修改" },
                        { value: "readonly", label: "只读", desc: "协作者只能查看和下载" },
                        { value: "off", label: "关闭", desc: "协作者看不到（单独开放的除外）" },
                      ] as { value: "full" | "readonly" | "off"; label: string; desc: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={access?.collaboratorAccess === opt.value}
                        aria-label={`协作者权限设为${opt.label}`}
                        disabled={!access?.canManage || setAccessMut.isPending}
                        className={`${dropItemClass} ${access?.collaboratorAccess === opt.value ? "font-medium text-[var(--accent)]" : ""}`}
                        onClick={() => {
                          if (access && access.collaboratorAccess !== opt.value) {
                            setAccessMut.mutate(opt.value);
                          }
                          setTopMenu(null);
                        }}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block">{opt.label}</span>
                          <span className="block truncate text-[13px] font-normal text-[var(--dim)]">
                            {opt.desc}
                          </span>
                        </span>
                        {access?.collaboratorAccess === opt.value && (
                          <Icon d={PATHS.check} size={18} />
                        )}
                      </button>
                    ))}
                    {!access?.canManage && (
                      <p className="px-4 pb-1.5 pt-1 text-[13px] text-[var(--dim)]">
                        只有主人能修改权限，你当前只能查看。
                      </p>
                    )}
                    {view === "files" && !searching && folderId !== null && currentFolder && (
                      <>
                        <div className="mx-4 my-1.5 border-t border-[var(--border)]" />
                        <p className="px-4 pb-1 text-sm font-medium text-[var(--dim)]">本文件夹</p>
                        <div className="flex items-center gap-2 px-4 py-1.5 text-[15px]">
                          <span className="flex-1">
                            {ACCESS_LABEL[currentFolder.effectiveAccess]}
                            <span className="text-[13px] text-[var(--dim)]">
                              （{accessSourceLabel("folder", currentFolder.effectiveSource)}）
                            </span>
                          </span>
                          {isOwner && (
                            <button
                              type="button"
                              aria-label="设置本文件夹协作者权限"
                              className="shrink-0 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-medium text-[var(--accent)]"
                              onClick={() => {
                                setTopMenu(null);
                                setModal({ type: "folderAccess" });
                              }}
                            >
                              单独设置
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <span className="hidden sm:block sm:flex-1" />

              {/* 更多下拉：新建/打包下载/全选收纳于此（存储只在「我的文件」下拉，不重复） */}
              <div className="relative min-w-0">
                <button
                  type="button"
                  aria-label="更多"
                  aria-haspopup="menu"
                  aria-expanded={topMenu === "more"}
                  className={topMenu === "more" ? dropBtnActiveClass : dropBtnClass}
                  onClick={(e) => toggleTopMenu("more", e)}
                >
                  <span className="min-w-0 truncate">更多</span>
                  <span className="shrink-0">
                    <Icon d={PATHS.chevronDown} size={16} />
                  </span>
                </button>
                {topMenu === "more" && (
                  <div role="menu" aria-label="更多" data-top-menu-panel="" style={topPanelStyle(256, "right")} className={dropPanelClass}>
                    {view !== "trash" && view !== "storage" && (
                      <button
                        type="button"
                        role="menuitem"
                        aria-label="新建文件或文件夹"
                        className={dropItemClass}
                        onClick={() => {
                          setTopMenu(null);
                          openNewModal();
                        }}
                      >
                        <span className="shrink-0 text-[var(--dim)]"><Icon d={PATHS.plus} size={19} /></span>
                        新建文件/文件夹
                      </button>
                    )}
                    {view === "files" && !searching && folderId !== null && currentFolder && (
                      <button
                        type="button"
                        role="menuitem"
                        aria-label="打包下载本文件夹 ZIP"
                        className={dropItemClass}
                        onClick={() => {
                          setTopMenu(null);
                          startDownloadZip([], [currentFolder.id], {
                            zipName: `${currentFolder.name}.zip`,
                            title: `打包下载「${currentFolder.name}」`,
                          });
                        }}
                      >
                        <span className="shrink-0 text-[var(--dim)]"><Icon d={PATHS.download} size={19} /></span>
                        打包下载本文件夹
                      </button>
                    )}
                    {view !== "storage" && visibleKeys.length > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        aria-label="全选当前列表"
                        className={dropItemClass}
                        onClick={() => {
                          setTopMenu(null);
                          setSelection(new Set(visibleKeys));
                        }}
                      >
                        <span className="shrink-0 text-[var(--dim)]"><Icon d={PATHS.check} size={19} /></span>
                        全选当前列表（{visibleKeys.length} 项）
                      </button>
                    )}
                    <p className="px-4 pb-1.5 pt-2 text-[13px] leading-relaxed text-[var(--dim)]">
                      长按文件或文件夹可进入多选，之后点按逐个加选。
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
          {access && !access.canManage && (
            <p className="mt-1 truncate px-1 text-xs text-[var(--dim)] lg:text-[13px]">
              {access.collaboratorAccess === "off"
                ? access.hasOpenOverrides
                  ? "全局已关闭，单独开放的文件夹/文件仍可访问"
                  : "主人已关闭协作者访问"
                : access.canWrite
                  ? "你可以查看、下载和修改文件（单独设置的位置以其权限为准）"
                  : "你可以查看和下载，不能修改（单独开放的位置除外）"}
            </p>
          )}
          <div className="flex items-center gap-2 lg:flex-col lg:items-stretch lg:gap-0">
          <nav aria-label="面包屑" className="flex shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:min-w-0 lg:shrink">
            {view === "files" && !searching && !globalTypeFilter &&
              (listQuery.data?.breadcrumb ?? [
                { id: null, name: "我的文件", accessible: true },
              ]).map((crumb, i, arr) => (
                <span key={`${crumb.id}-${i}`} className="flex items-center gap-1">
                  {i > 0 && <span className="text-[var(--dim)]">/</span>}
                  {crumb.accessible ? (
                    <button
                      type="button"
                      aria-label={`返回 ${crumb.name}`}
                      className={`px-1 py-0.5 rounded-full text-base ${
                        i === arr.length - 1
                          ? "font-display text-[17px] font-bold"
                          : "text-[var(--dim)] hover:bg-[var(--surface-alt)]"
                      }`}
                      onClick={() => enterFolder(crumb.id)}
                    >
                      {crumb.name}
                    </button>
                  ) : (
                    // 被关闭的祖先文件夹：名字打码、不可点（当前文件夹是单独开放的）
                    <span className="px-1 py-0.5 text-base text-[var(--dim)]" aria-label="已关闭的文件夹">
                      {crumb.name}
                    </span>
                  )}
                </span>
              ))}
            {searching && (
              <span className="px-1 font-display text-[17px] font-bold">
                搜索「{searchQuery}」
                <span className="ml-2 text-[13px] font-normal text-[var(--dim)]">
                  按文件名/备注匹配
                </span>
              </span>
            )}
            {globalTypeFilter && (
              <span className="px-1 font-display text-[17px] font-bold">
                全云盘 · {currentType.label}
                <span className="ml-2 text-[13px] font-normal text-[var(--dim)]">
                  选「全部」回到当前文件夹
                </span>
              </span>
            )}
            {!searching && !globalTypeFilter && view === "recent" && (
              <span className="font-display text-[17px] font-bold px-1">最近使用</span>
            )}
            {!searching && !globalTypeFilter && view === "starred" && (
              <span className="font-display text-[17px] font-bold px-1">已加星标</span>
            )}
            {view === "trash" && <span className="font-display text-[17px] font-bold px-1">回收站</span>}
            {view === "storage" && <span className="font-display text-[17px] font-bold px-1">存储空间</span>}
            {view === "transfers" && <span className="font-display text-[17px] font-bold px-1">传输</span>}
            {(view === "files" || searching || globalTypeFilter) && (
              <span className="px-1 text-[13px] text-[var(--dim)] font-mono-num">
                {visibleFolders.length + visibleFiles.length} 项
              </span>
            )}
          </nav>

          </div>

          {/* 排序行（参考云端硬盘）：左「名称 ↑」开两段式排序下拉，
              右传输按钮紧贴连体胶囊分段切换列表/网格前面
              （选中浅底深图标、未选深底浅图标） */}
          {view !== "storage" && (
            <div className="relative z-50 flex items-center justify-between gap-2 pb-1 pt-0.5">
              <div className="relative">
                <button
                  type="button"
                  aria-label={`排序，当前${currentSort.label}，文件夹置顶`}
                  aria-haspopup="menu"
                  aria-expanded={topMenu === "sort"}
                  className="flex h-11 items-center gap-2 rounded-full px-2 text-[15px] font-medium hover:bg-[var(--surface-alt)]"
                  onClick={(e) => toggleTopMenu("sort", e)}
                >
                  {currentSort.short}
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]">
                    <Icon
                      d={currentSort.dir === "asc" ? PATHS.arrowUp : PATHS.arrowDown}
                      size={17}
                    />
                  </span>
                </button>
                {topMenu === "sort" && (
                  <div role="menu" aria-label="排序" data-top-menu-panel="" style={topPanelStyle(240, "left")} className={dropPanelClass}>
                    <p className="px-4 pb-1 pt-1.5 text-sm font-medium text-[var(--dim)]">
                      排序方式（文件夹始终置顶）
                    </p>
                    {SORT_FIELDS.map((f) => {
                      const active = sortFieldOf(sortKey) === f.value;
                      return (
                        <button
                          key={f.value}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          aria-label={`按${f.label}排序`}
                          className={`${dropItemClass} ${active ? "font-medium text-[var(--accent)]" : ""}`}
                          onClick={() =>
                            setSortKey(sortKeyOf(f.value, currentSort.dir))
                          }
                        >
                          <span className="shrink-0 text-[var(--dim)]">
                            <Icon d={f.icon} size={19} />
                          </span>
                          <span className="flex-1">{f.label}</span>
                          {active && <Icon d={PATHS.check} size={18} />}
                        </button>
                      );
                    })}
                    <div className="mx-4 my-1.5 border-t border-[var(--border)]" />
                    {(
                      [
                        { dir: "asc" as const, label: "升序", icon: PATHS.arrowUp },
                        { dir: "desc" as const, label: "降序", icon: PATHS.arrowDown },
                      ]
                    ).map((d) => {
                      const active = currentSort.dir === d.dir;
                      return (
                        <button
                          key={d.dir}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          aria-label={`${currentSort.short}${d.label}`}
                          className={`${dropItemClass} ${active ? "font-medium text-[var(--accent)]" : ""}`}
                          onClick={() => {
                            setSortKey(sortKeyOf(sortFieldOf(sortKey), d.dir));
                            setTopMenu(null);
                          }}
                        >
                          <span className="shrink-0 text-[var(--dim)]">
                            <Icon d={d.icon} size={19} />
                          </span>
                          <span className="flex-1">{d.label}</span>
                          {active && <Icon d={PATHS.check} size={18} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {/* 传输按钮：放在列表/网格切换胶囊前面，点它进整页传输
                    （与 box 版一致），再点返回文件；进行中显示数量徽标，
                    失败保留红徽标。 */}
                <button
                  type="button"
                  aria-label={
                    view === "transfers"
                      ? "返回文件列表"
                      : transferActiveCount > 0
                        ? `传输，进行中 ${transferActiveCount} 个，点按查看`
                        : transferFailedCount > 0
                          ? `传输，失败 ${transferFailedCount} 个，点按查看原因`
                          : "打开传输"
                  }
                  aria-pressed={view === "transfers"}
                  title="传输"
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    view === "transfers"
                      ? "border-transparent bg-[var(--seg-on)] text-[var(--seg-on-text)]"
                      : transferActiveCount > 0
                        ? "border-transparent bg-[var(--accent)] text-[var(--on-accent)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--accent)]"
                  }`}
                  onClick={() => {
                    if (view === "transfers") {
                      setView("files");
                    } else {
                      setSelection(new Set());
                      setSearchInput("");
                      setSearchQuery("");
                      setTopMenu(null);
                      setView("transfers");
                    }
                  }}
                >
                  <Icon d={PATHS.transfer} size={22} />
                  {(transferActiveCount > 0 || transferFailedCount > 0) && (
                    <span
                      aria-hidden="true"
                      className={`absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold text-white ${
                        transferActiveCount > 0
                          ? "bg-[var(--amber)] motion-safe:animate-pulse"
                          : "bg-[var(--danger)]"
                      }`}
                    >
                      {transferActiveCount > 0
                        ? transferActiveCount
                        : transferFailedCount}
                    </span>
                  )}
                </button>
                <div
                  role="group"
                  aria-label="视图切换"
                  className="flex shrink-0 rounded-full bg-[var(--seg-bg)] p-0"
                >
                  <button
                    type="button"
                    aria-label="列表视图"
                    aria-pressed={layout === "list"}
                    className={`flex h-10 w-14 items-center justify-center rounded-full transition-colors ${
                      layout === "list"
                        ? "bg-[var(--seg-on)] text-[var(--seg-on-text)]"
                        : "text-[var(--seg-text)]"
                    }`}
                    onClick={() => setLayout("list")}
                  >
                    <Icon d={PATHS.list} size={20} />
                  </button>
                  <button
                    type="button"
                    aria-label="网格视图"
                    aria-pressed={layout === "grid"}
                    className={`flex h-10 w-14 items-center justify-center rounded-full transition-colors ${
                      layout === "grid"
                        ? "bg-[var(--seg-on)] text-[var(--seg-on-text)]"
                        : "text-[var(--seg-text)]"
                    }`}
                    onClick={() => setLayout("grid")}
                  >
                    <Icon d={PATHS.grid} size={20} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="px-[14px] pb-64 sm:px-6">
        {view !== "storage" && view !== "transfers" && (
          <>
            {view === "trash" && (
              <div className="mt-3 rounded-[var(--radius)] bg-[var(--surface-alt)] px-4 py-3">
                <p className="text-sm leading-relaxed">
                  回收站里的文件不会自动删除。删除超过 30 天的可以一键清理；恢复时若原位置已有同名，恢复项会自动改名为「原名 (已恢复)」，不会覆盖。
                </p>
                <div className="flex gap-2 mt-2.5 flex-wrap">
                  {capacity && capacity.trashExpiredCount > 0 && (
                    <button
                      type="button"
                      className={`${toolbarBtnClass} !text-[var(--danger)]`}
                      aria-label="清理删除超过30天的文件"
                      onClick={() =>
                        setModal({
                          type: "confirm",
                          title: "清理过期文件？",
                          body: `回收站里删除超过 30 天的 ${capacity.trashExpiredCount} 项将被彻底删除，无法恢复。30 天内的一律不动。`,
                          confirmLabel: "清理过期",
                          danger: true,
                          onConfirm: () => purgeExpiredMut.mutate(),
                        })
                      }
                    >
                      清理超过 30 天（{capacity.trashExpiredCount} 项）
                    </button>
                  )}
                  {allVisibleCanWrite && (
                    <button
                      type="button"
                      className={`${toolbarBtnClass} !text-[var(--danger)]`}
                      aria-label="清空回收站"
                      onClick={() =>
                        setModal({
                          type: "confirm",
                          title: "清空回收站？",
                          body: "回收站里全部文件与文件夹将被永久删除，无法恢复。",
                          confirmLabel: "清空回收站",
                          danger: true,
                          onConfirm: () =>
                            purgeMut.mutate({
                              fileIds: visibleFiles.map((f) => f.id),
                              folderIds: visibleFolders.map((f) => f.id),
                            }),
                        })
                      }
                    >
                      清空回收站
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-1 hidden items-center gap-2 sm:flex">
              <label className="flex items-center gap-2 px-1 py-1.5 text-sm cursor-pointer min-h-9">
                <input
                  type="checkbox"
                  aria-label="全选"
                  className="w-5 h-5 accent-[#b84e2e]"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  onChange={(e) => setSelection(e.target.checked ? new Set(visibleKeys) : new Set())}
                />
                全选
              </label>
              <span className="text-sm text-[var(--dim)] font-mono-num">
                {visibleFolders.length > 0 ? `${visibleFolders.length} 个文件夹 · ` : ""}
                {visibleFiles.length} 个文件
                {selection.size > 0 ? ` · 已选 ${selection.size} 项` : ""}
              </span>
              <span className="ml-auto min-w-0 truncate text-xs text-[var(--dim)] font-mono-num lg:hidden">
                {capacity
                  ? `已用 ${formatSize(capacity.usedBytes)} · ${capacity.fileCount} 个文件`
                  : "读取容量…"}
              </span>
            </div>

            {listLoading && (
              <p className="px-4 py-10 text-center text-[var(--dim)]">正在读取…</p>
            )}
            {!listLoading && listError && (
              <p className="px-4 py-10 text-center text-[var(--danger)]">
                读取失败：{listError instanceof Error ? listError.message : "未知错误"}
              </p>
            )}
            {!listLoading && !listError && visibleKeys.length === 0 && (
              <div className="px-4 py-14 text-center">
                <p className="text-lg font-medium">
                  {globalTypeFilter
                    ? effectiveTypeFilter === "folder"
                      ? "全云盘还没有文件夹"
                      : `全云盘没有${currentType.label}类型的文件`
                    : effectiveTypeFilter !== "all" && (rawFolders.length > 0 || rawFiles.length > 0)
                      ? effectiveTypeFilter === "folder"
                        ? "这里没有文件夹"
                        : `没有${TYPE_FILTERS.find((t) => t.value === effectiveTypeFilter)?.label ?? ""}类型的文件`
                      : view === "trash"
                    ? "回收站是空的"
                    : searching
                      ? "没有找到匹配的文件"
                      : view === "recent"
                        ? "还没有最近使用的文件"
                        : view === "starred"
                          ? "还没有星标文件"
                          : "这里还没有文件"}
                </p>
                <p className="text-[13px] text-[var(--dim)] mt-2 leading-relaxed">
                  {globalTypeFilter
                    ? "换个类型筛选，或选「全部」回到当前文件夹。"
                    : effectiveTypeFilter !== "all" && (rawFolders.length > 0 || rawFiles.length > 0)
                      ? "换个类型筛选，或选「全部」看所有文件。"
                    : searching
                    ? "搜索按文件名/备注匹配，换个关键词试试。"
                    : view === "starred"
                      ? "在文件的更多操作里点「加星标」，就会出现在这里。"
                      : view === "recent"
                        ? "预览或下载过的文件会出现在这里，按最近打开排序。"
                        : view === "trash"
                          ? "删除的文件先到这里，可以恢复或彻底删除。"
                          : !canWriteHere
                            ? "你当前在这个位置是只读权限，可以查看和下载文件；要上传请先进入可写文件夹。"
                            : "点右下「+」上传文件或整个文件夹，也可以把文件拖进来、粘贴进来。单文件上限 2 GB，8 MiB 分片断点续传。"}
                </p>
                {view === "files" && !searching && !globalTypeFilter && (
                  <button
                    type="button"
                    aria-label="新建"
                    title="新建"
                    className="mt-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--fab)] text-[var(--on-fab)] shadow-[0_8px_20px_rgba(184,78,46,0.35)]"
                    onClick={openNewModal}
                  >
                    <Icon d={PATHS.plus} size={28} />
                  </button>
                )}
              </div>
            )}

            {/* 图标版：文件夹/文件分段标题+三列卡片（只显示图标与名称）；
                列表版：文件夹与文件合并一张详情表（表头名称/修改日期/类型/
                大小/文件数量，文件夹在前），手机贴边全宽不横滑。 */}
            {!listLoading &&
              !listError &&
              (visibleFolders.length > 0 || visibleFiles.length > 0) &&
              (layout === "grid" ? (
                <>
                  {visibleFolders.length > 0 && (
                    <>
                      <h2 className="mt-2 mb-1.5 px-1 font-display text-base font-bold">
                        文件夹
                        <span className="ml-1.5 font-normal text-[var(--dim)]">{visibleFolders.length}</span>
                      </h2>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5 xl:grid-cols-6">
                        {visibleFolders.map(renderFolderCard)}
                      </div>
                    </>
                  )}
                  {visibleFiles.length > 0 && (
                    <>
                      <h2 className="mt-3 mb-1.5 px-1 font-display text-base font-bold lg:mt-4">
                        文件
                        <span className="ml-1.5 font-normal text-[var(--dim)]">{visibleFiles.length}</span>
                      </h2>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5 xl:grid-cols-6">
                        {visibleFiles.map(renderFileCard)}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <section
                  aria-label={view === "trash" ? "回收站列表" : "文件列表"}
                  className="-mx-2 mt-2 overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] sm:mx-0"
                >
                  {renderDetailHeader()}
                  <div className="divide-y divide-[var(--border)]/70">
                    {visibleFolders.map(renderFolderRow)}
                    {visibleFiles.map(renderFileRow)}
                  </div>
                </section>
              ))}
          </>
        )}

        {/* 传输页（与 box 版一致）：全部上传与下载进程一张表，
            五页签带计数，手机堆叠、桌面表格列。 */}
        {view === "transfers" && (
          <section aria-label="传输" className="mt-2">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-[17px]">传输</strong>
              <span className="text-sm text-[var(--dim)]">全部上传与下载进程</span>
              <span className="flex-1" />
              <button
                type="button"
                aria-label="全部取消"
                className={toolbarBtnClass}
                onClick={cancelAllTransfers}
              >
                全部取消
              </button>
              <button
                type="button"
                aria-label="清除已完成/失败记录"
                className={toolbarBtnClass}
                onClick={clearFinishedTransfers}
              >
                清除已完成/失败记录
              </button>
            </div>
            <div
              role="tablist"
              aria-label="传输分类"
              className="my-3 flex flex-wrap justify-center gap-2"
            >
              {TRANSFER_TABS.map((tab) => {
                const selected = transferTab === tab.key;
                const count = transferTasks.filter((t) =>
                  transferInTab(t, tab.key),
                ).length;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={`${tab.label}，${count} 个`}
                    className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors ${
                      selected
                        ? "border-transparent bg-[var(--seg-on)] font-medium text-[var(--seg-on-text)]"
                        : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-alt)]"
                    }`}
                    onClick={() => setTransferTab(tab.key)}
                  >
                    {tab.label}
                    <span
                      aria-hidden="true"
                      className={`min-w-5 rounded-full px-1 text-center text-[11px] leading-5 font-mono-num ${
                        selected
                          ? "bg-white/25 text-white"
                          : "bg-[var(--surface-alt)] text-[var(--dim)]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            {shownTransferTasks.length === 0 ? (
              <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-14 text-center">
                <span
                  aria-hidden="true"
                  className="mb-3.5 inline-flex h-[72px] w-[72px] items-center justify-center rounded-[24px] text-[34px] text-white"
                  style={{
                    background:
                      "linear-gradient(135deg,#60a5fa,#2563eb 55%,#7c3aed)",
                  }}
                >
                  ⇅
                </span>
                <p className="text-lg font-medium">暂无传输任务</p>
                <p className="mt-1.5 text-sm text-[var(--dim)]">
                  上传或下载时这里会列出全部进程
                </p>
              </div>
            ) : (
              <div className="-mx-2 overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] sm:mx-0">
                <div
                  aria-hidden="true"
                  className="hidden border-b border-[var(--border)] px-4 py-2.5 text-[13px] text-[var(--dim)] sm:grid sm:grid-cols-[minmax(0,2fr)_84px_150px_minmax(150px,1.2fr)_110px_148px] sm:gap-3"
                >
                  <span>文件</span>
                  <span>方向</span>
                  <span>大小</span>
                  <span>进度</span>
                  <span>速度/状态</span>
                  <span className="text-right">操作</span>
                </div>
                <div className="divide-y divide-[var(--border)]/70">
                  {shownTransferTasks.map((t) => {
                    const pct =
                      t.size > 0
                        ? Math.min(100, Math.round((t.done / t.size) * 100))
                        : t.status === "done"
                          ? 100
                          : 0;
                    const statusText =
                      t.status === "active" && t.speed > 0
                        ? `${formatSize(t.speed)}/s`
                        : TRANSFER_LABEL[t.status];
                    const direction = t.dir === "up" ? "上传" : "下载";
                    return (
                      <div
                        key={t.id}
                        className="px-4 py-3 sm:grid sm:grid-cols-[minmax(0,2fr)_84px_150px_minmax(150px,1.2fr)_110px_148px] sm:items-center sm:gap-3"
                      >
                        <div className="min-w-0">
                          <p className="break-all text-[15px]">{t.name}</p>
                          {t.note && (
                            <p
                              className={`mt-0.5 break-all text-xs ${
                                t.status === "failed"
                                  ? "text-[var(--danger)]"
                                  : "text-[var(--dim)]"
                              }`}
                            >
                              {t.note}
                            </p>
                          )}
                        </div>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-[var(--dim)] sm:hidden">
                          <span className="inline-flex items-center gap-1">
                            <Icon
                              d={t.dir === "up" ? PATHS.upload : PATHS.download}
                              size={14}
                            />
                            {direction}
                          </span>
                          <span className="font-mono-num">
                            {formatSize(t.done)} /{" "}
                            {t.size > 0 ? formatSize(t.size) : "未知"}
                          </span>
                          <span
                            className={
                              t.status === "failed"
                                ? "text-[var(--danger)]"
                                : undefined
                            }
                          >
                            {statusText}
                          </span>
                        </p>
                        <span className="hidden items-center gap-1 text-sm sm:inline-flex">
                          <Icon
                            d={t.dir === "up" ? PATHS.upload : PATHS.download}
                            size={15}
                          />
                          {direction}
                        </span>
                        <span className="hidden text-sm font-mono-num sm:block">
                          {formatSize(t.done)} /{" "}
                          {t.size > 0 ? formatSize(t.size) : "未知"}
                        </span>
                        <span className="mt-2 flex items-center gap-2 sm:mt-0">
                          <span
                            role="progressbar"
                            aria-label={`${t.name} ${direction}进度`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={pct}
                            className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]"
                          >
                            <span
                              className={`block h-full rounded-full transition-all ${
                                t.status === "failed"
                                  ? "bg-[var(--danger)]"
                                  : t.status === "paused"
                                    ? "bg-[var(--dim)]"
                                    : "bg-[var(--transfer-progress)]"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                          <span className="shrink-0 text-[13px] font-mono-num">
                            {pct}%
                          </span>
                        </span>
                        <span
                          className={`hidden text-sm sm:block ${
                            t.status === "failed"
                              ? "text-[var(--danger)]"
                              : t.status === "done"
                                ? "text-[var(--ok)]"
                                : ""
                          }`}
                        >
                          {statusText}
                        </span>
                        <span className="mt-2 flex justify-end gap-2 sm:mt-0">
                          {t.running && (
                            <>
                              <button
                                type="button"
                                aria-label={`${t.paused ? "继续" : "暂停"} ${t.name}`}
                                disabled={t.actionsDisabled}
                                title={
                                  t.actionsDisabled
                                    ? "正在生成 ZIP，不能暂停"
                                    : undefined
                                }
                                className="flex h-9 items-center gap-1 rounded-full bg-[var(--surface-alt)] px-3 text-[13px] font-medium disabled:opacity-50"
                                onClick={t.onToggle}
                              >
                                <Icon
                                  d={t.paused ? PATHS.play : PATHS.pause}
                                  size={15}
                                />
                                {t.paused ? "继续" : "暂停"}
                              </button>
                              <button
                                type="button"
                                aria-label={`取消 ${t.name}`}
                                disabled={t.actionsDisabled}
                                title={
                                  t.actionsDisabled
                                    ? "正在生成 ZIP，不能取消"
                                    : undefined
                                }
                                className="flex h-9 items-center rounded-full border border-[var(--danger)] px-3 text-[13px] font-medium text-[var(--danger)] disabled:opacity-50"
                                onClick={t.onCancel}
                              >
                                取消
                              </button>
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {view === "storage" && (
          <div className="mt-3 space-y-4">
            <section aria-label="容量" className="rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] px-4 py-4">
              <p className="text-sm text-[var(--dim)]">实测已用空间（按实际存储分片计算）</p>
              <p className="font-display text-4xl font-bold mt-1 font-mono-num">
                {capacity ? formatSize(capacity.usedBytes) : "…"}
              </p>
              <p className="text-[13px] text-[var(--dim)] mt-2 leading-relaxed">
                总配额：平台未公布，未知——这里不编数字。界面单文件上限 2 GB 是配置上限，
                不是已证实的平台上限。分片大小 8 MiB。
              </p>
              {capacity && (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-4 text-sm font-mono-num">
                  <div><dt className="text-[var(--dim)]">文件</dt><dd>{capacity.fileCount} 个</dd></div>
                  <div><dt className="text-[var(--dim)]">文件夹</dt><dd>{capacity.folderCount} 个</dd></div>
                  <div><dt className="text-[var(--dim)]">回收站</dt><dd>{capacity.trashFileCount} 个 · {formatSize(capacity.trashBytes)}</dd></div>
                  <div><dt className="text-[var(--dim)]">未传完</dt><dd>{capacity.uploadingCount} 个</dd></div>
                </dl>
              )}
              <button
                type="button"
                className={`${toolbarBtnClass} mt-4`}
                aria-label="检查全部文件完整性"
                onClick={() => {
                  void (async () => {
                    const [foldersRes, rootRes] = await Promise.all([
                      api.listAllFolders({}),
                      api.listFolder({ folderId: null }),
                    ]);
                    const topFolderIds = foldersRes.folders.filter((f) => f.parentId === null).map((f) => f.id);
                    const rootFileIds = rootRes.files.filter((f) => f.status === "ready").map((f) => f.id);
                    await runIntegrity(rootFileIds, topFolderIds);
                  })();
                }}
              >
                <Icon d={PATHS.shield} size={16} /> 检查全部文件完整性
              </button>
            </section>

            <section aria-label="按类型占用" className="rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] px-4 py-4">
              <h2 className="text-lg font-medium">按类型占用</h2>
              {capacity ? (
                capacity.byType.some((t) => t.count > 0) ? (
                  <ul className="mt-3 space-y-3">
                    {/* 只显示有文件的类型，0 个的类型行隐藏 */}
                    {capacity.byType
                      .filter((t) => t.count > 0)
                      .map((t) => {
                        const label = {
                          image: "图片",
                          audio: "音乐",
                          video: "视频",
                          doc: "文档",
                          archive: "压缩包",
                          skill: "技能",
                          other: "其他",
                        }[t.category];
                        // 百分比分母与 byType 同口径（未删除文件逻辑大小
                        // 合计，不含回收站），各类型合计约 100%；不足 1%
                        // 且有占用显示「<1%」，进度条按精确比例画。
                        const exactPct =
                          capacity.logicalBytes > 0
                            ? (t.bytes / capacity.logicalBytes) * 100
                            : 0;
                        const pctLabel =
                          t.bytes > 0 && exactPct < 1
                            ? "<1%"
                            : `${Math.round(exactPct)}%`;
                        return (
                          <li key={t.category}>
                            <div className="flex items-baseline justify-between text-sm">
                              <span>{label}</span>
                              <span className="text-[var(--dim)] font-mono-num">
                                {t.count} 个 · {formatSize(t.bytes)} · {pctLabel}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[var(--surface-alt)] mt-1 overflow-hidden">
                              <div
                                className="h-full bg-[var(--accent)]"
                                style={{
                                  width: `${t.bytes > 0 ? Math.max(2, exactPct) : 0}%`,
                                }}
                              />
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                ) : (
                  <p className="text-sm text-[var(--dim)] mt-2">暂无文件。</p>
                )
              ) : (
                <p className="text-sm text-[var(--dim)] mt-2">正在统计…</p>
              )}
              <p className="text-xs text-[var(--dim)] mt-3">
                按文件逻辑大小统计，百分比以未删除文件合计为分母（不含回收站）；
                实际存储因分片去重可能更小。
              </p>
            </section>

            {capacity && capacity.largestFiles.length > 0 && (
              <section aria-label="最大的文件" className="rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] px-4 py-4">
                <h2 className="text-lg font-medium">最大的文件</h2>
                <ul className="mt-2">
                  {capacity.largestFiles.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center gap-2 py-2 border-b border-[var(--border)] last:border-b-0"
                    >
                      <span className="shrink-0 text-[var(--dim)]">
                        <Icon d={fileIconPath(f)} size={22} />
                      </span>
                      <button
                        type="button"
                        className="flex-1 min-w-0 text-left"
                        aria-label={`预览文件 ${f.name}`}
                        onClick={() => void openPreview(f, capacity.largestFiles)}
                      >
                        <NameText name={f.name} className="text-sm font-medium" />
                        <span className="block text-xs text-[var(--dim)] font-mono-num">
                          {formatSize(f.size)}
                          {f.path ? ` · 位于 ${f.path}` : ""} · {formatDate(f.updatedAt)}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={iconBtnClass}
                        aria-label={`下载 ${f.name}`}
                        onClick={() => startDownloadSingle(f)}
                      >
                        <Icon d={PATHS.download} size={19} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="重复文件" className="rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] px-4 py-4">
              <h2 className="font-display text-lg font-bold">重复文件</h2>
              <p className="text-sm text-[var(--dim)] mt-1">
                同名 + 同大小视为重复。上传时自动跳过不弹窗；这里可批量清理（经回收站，可恢复）。
              </p>
              {duplicatesQuery.isPending && <p className="text-sm text-[var(--dim)] mt-3">正在扫描…</p>}
              {duplicatesQuery.data && duplicatesQuery.data.groups.length === 0 && (
                <p className="text-sm mt-3">没有重复文件。</p>
              )}
              {duplicatesQuery.data && duplicatesQuery.data.groups.length > 0 && (
                <>
                  <ul className="mt-3 space-y-2">
                    {duplicatesQuery.data.groups.map((g) => (
                      <li key={`${g.name}-${g.size}`} className="text-sm border-b border-[var(--border)] pb-2 last:border-b-0">
                        <NameText name={g.name} className="font-medium" />
                        <span className="text-[var(--dim)] font-mono-num"> · {formatSize(g.size)} · {g.files.length} 份</span>
                        <span className="block text-xs text-[var(--dim)] mt-0.5">
                          {g.files.map((f) => `${f.path ? `${f.path}/` : ""}${formatDate(f.createdAt)}`).join("；")}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {dupCanWrite && (
                  <div className="flex gap-2 mt-4 flex-wrap">
                    <button
                      type="button"
                      className={toolbarBtnClass}
                      aria-label="批量删除重复文件保留最旧"
                      onClick={() =>
                        setModal({
                          type: "confirm",
                          title: "删新留旧？",
                          body: "每组重复文件保留最旧一份，其余移入回收站（可恢复）。",
                          confirmLabel: "删新留旧",
                          onConfirm: () => dedupeMut.mutate("oldest"),
                        })
                      }
                    >
                      删新留旧
                    </button>
                    <button
                      type="button"
                      className={toolbarBtnClass}
                      aria-label="批量删除重复文件保留最新"
                      onClick={() =>
                        setModal({
                          type: "confirm",
                          title: "删旧留新？",
                          body: "每组重复文件保留最新一份，其余移入回收站（可恢复）。",
                          confirmLabel: "删旧留新",
                          onConfirm: () => dedupeMut.mutate("newest"),
                        })
                      }
                    >
                      删旧留新
                    </button>
                  </div>
                  )}
                </>
              )}
            </section>

            <section aria-label="说明" className="rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] px-4 py-4 text-sm leading-relaxed space-y-2">
              <h2 className="font-display text-lg font-bold">访问模型与边界</h2>
              <p>主人与主人的助手始终可以列出、读取、下载、修改这里的文件。已分享的协作者按三级权限访问：文件单独设置优先于所在文件夹，文件夹单独设置优先于工具行的全局开关；子文件夹默认跟随父文件夹、文件默认跟随所在文件夹。每一级都可以设为全读写（只读角色仍只能看和下载）、只读或关闭，关闭的项协作者看不到也打不开。只有主人能改权限；无关人员与公开链接访客一律拦截。</p>
              <p>这不是端到端加密保险箱，平台层可见。密码、密钥、证件不要放。</p>
              <p>删除这个空间 = 永久删除全部文件。重要文件请另留一份备份。</p>
            </section>
          </div>
        )}
      </main>
        </div>
      </div>

      {/* 悬浮新建按钮：圆形「+」号（只显 +，悬停/无障碍标签保留新建），
          右下避开底部导航（手机底边 96 = 88 导航 + 8 间距，桌面 offset-6） */}
      {view !== "trash" && view !== "storage" && selection.size === 0 && (
        <button
          type="button"
          aria-label="新建"
          title="新建"
          className="fixed right-4 bottom-[96px] sm:bottom-safe-offset-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--fab)] text-[var(--on-fab)] shadow-[0_8px_20px_rgba(184,78,46,0.35)]"
          onClick={openNewModal}
        >
          <Icon d={PATHS.plus} size={28} />
        </button>
      )}

      {/* 多选底部操作栏：状态栏已去掉，未多选不显示；多选操作一行
          （复制/移动/星标/删除，回收站为恢复/彻底删除，等宽完整可见
          不横滑），下面加一行小字居中显示已选数量与总大小（回收站
          同样），高度压缩。手机底边 88px 预留应用底部导航，桌面
          offset-4；上传队列/提示坐在它上方。非模态，列表可继续勾选。 */}
      {view !== "storage" && view !== "transfers" && selection.size > 0 && (
        <div className="fixed left-[2%] right-[2%] sm:left-1/2 sm:right-auto sm:w-[min(640px,96vw)] sm:-translate-x-1/2 bottom-[88px] sm:bottom-safe-offset-4 z-40 rounded-[24px] bg-[var(--batch-bg)] px-1.5 py-1.5 text-[var(--batch-text)] shadow-xl">
          <div role="toolbar" aria-label="批量操作" className="flex items-center gap-1">
            {view !== "trash" ? (
              <>
                <button
                  type="button"
                  aria-label="复制选中项"
                  disabled={!selectedCanWrite}
                  title={
                    selectedCanWrite
                      ? undefined
                      : `含只读项 ${selectedReadonlyCount} 项，不能复制`
                  }
                  className="flex h-9 flex-1 items-center justify-center gap-0.5 rounded-full bg-[var(--batch-btn)] px-1 text-[12px] sm:gap-1 sm:px-1.5 sm:text-[13px] font-medium text-[var(--batch-text)] disabled:opacity-45"
                  onClick={() =>
                    openTransfer(
                      "copy",
                      selectedFileIds,
                      selectedFolderIds,
                      view === "files" && !searching ? folderId : null,
                    )
                  }
                >
                  <Icon d={PATHS.copy} size={16} /> 复制
                </button>
                <button
                  type="button"
                  aria-label="移动选中项"
                  disabled={!selectedCanWrite}
                  title={
                    selectedCanWrite
                      ? undefined
                      : `含只读项 ${selectedReadonlyCount} 项，不能移动`
                  }
                  className="flex h-9 flex-1 items-center justify-center gap-0.5 rounded-full bg-[var(--batch-btn)] px-1 text-[12px] sm:gap-1 sm:px-1.5 sm:text-[13px] font-medium text-[var(--batch-text)] disabled:opacity-45"
                  onClick={() =>
                    openTransfer("move", selectedFileIds, selectedFolderIds, null)
                  }
                >
                  <Icon d={PATHS.move} size={16} /> 移动
                </button>
                <button
                  type="button"
                  aria-label="批量重命名选中项"
                  disabled={!selectedCanWrite}
                  title={
                    selectedCanWrite
                      ? undefined
                      : `含只读项 ${selectedReadonlyCount} 项，不能批量重命名`
                  }
                  className="flex h-9 flex-1 items-center justify-center gap-0.5 rounded-full bg-[var(--batch-btn)] px-1 text-[12px] font-medium text-[var(--batch-text)] disabled:opacity-45 sm:gap-1 sm:px-1.5 sm:text-[13px]"
                  onClick={openBatchRename}
                >
                  <Icon d={PATHS.rename} size={16} /> 重命名
                </button>
                <button
                  type="button"
                  aria-label="给选中项加星标"
                  disabled={!selectedCanWrite}
                  title={
                    selectedCanWrite
                      ? undefined
                      : `含只读项 ${selectedReadonlyCount} 项，不能加星标`
                  }
                  className="flex h-9 flex-1 items-center justify-center gap-0.5 rounded-full bg-[var(--batch-btn)] px-1 text-[12px] sm:gap-1 sm:px-1.5 sm:text-[13px] font-medium text-[var(--batch-text)] disabled:opacity-45"
                  onClick={() =>
                    starMut.mutate({
                      fileIds: selectedFileIds,
                      folderIds: selectedFolderIds,
                      starred: true,
                    })
                  }
                >
                  <Icon d={PATHS.star} size={16} /> 星标
                </button>
                <button
                  type="button"
                  aria-label="删除选中项到回收站"
                  disabled={!selectedCanWrite}
                  title={
                    selectedCanWrite
                      ? undefined
                      : `含只读项 ${selectedReadonlyCount} 项，不能删除`
                  }
                  className="flex h-9 flex-1 items-center justify-center gap-0.5 rounded-full bg-[var(--batch-btn)] px-1 text-[12px] sm:gap-1 sm:px-1.5 sm:text-[13px] font-medium text-[var(--brick)] disabled:opacity-45"
                  onClick={() =>
                    confirmTrashItems(
                      selectedFileIds,
                      selectedFolderIds,
                      selection.size,
                      selectedBytes,
                    )
                  }
                >
                  <Icon d={PATHS.trash} size={16} /> 删除
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label="恢复选中项"
                  disabled={!selectedCanWrite}
                  title={
                    selectedCanWrite
                      ? undefined
                      : `含只读项 ${selectedReadonlyCount} 项，不能恢复`
                  }
                  className="flex h-9 flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-1.5 text-[13px] font-semibold text-[var(--on-accent)] disabled:opacity-45"
                  onClick={() =>
                    restoreMut.mutate({ fileIds: selectedFileIds, folderIds: selectedFolderIds })
                  }
                >
                  <Icon d={PATHS.restore} size={16} /> 恢复
                </button>
                <button
                  type="button"
                  aria-label="彻底删除选中项"
                  disabled={!selectedCanWrite}
                  title={
                    selectedCanWrite
                      ? undefined
                      : `含只读项 ${selectedReadonlyCount} 项，不能彻底删除`
                  }
                  className="flex h-9 flex-1 items-center justify-center gap-0.5 rounded-full bg-[var(--batch-btn)] px-1 text-[12px] sm:gap-1 sm:px-1.5 sm:text-[13px] font-medium text-[var(--brick)] disabled:opacity-45"
                  onClick={() =>
                    setModal({
                      type: "confirm",
                      title: "彻底删除？",
                      body: `选中的 ${selection.size} 项将被永久删除，无法恢复。`,
                      confirmLabel: "彻底删除",
                      danger: true,
                      onConfirm: () =>
                        purgeMut.mutate({
                          fileIds: selectedFileIds,
                          folderIds: selectedFolderIds,
                        }),
                    })
                  }
                >
                  <Icon d={PATHS.trash} size={16} /> 彻底删除
                </button>
              </>
            )}
          </div>
          <div className="mt-1 text-center text-[11px] leading-[14px] text-[var(--batch-text)] opacity-70 font-mono-num">
            已选 {selection.size} 项 · {formatSize(selectedBytes)}
            {selectedReadonlyCount > 0
              ? view === "trash"
                ? ` · 含只读 ${selectedReadonlyCount} 项，恢复/彻底删除不可用`
                : ` · 含只读 ${selectedReadonlyCount} 项，复制/移动/重命名/星标/删除不可用`
              : ""}
          </div>
        </div>
      )}

      {/* 后台上传胶囊（与 box 版一致）：左下角显示还剩个数与本批总进度，
          点它进传输页；不在传输页时才显示，免得和任务表重复。 */}
      {activeUploads.length > 0 && view !== "transfers" && (
        <button
          type="button"
          aria-label={`后台上传中，还剩 ${activeUploads.length} 个，点按查看传输`}
          className={`fixed left-3 z-40 flex max-w-[88vw] items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm shadow-xl sm:left-4 ${
            selection.size > 0
              ? "bottom-[160px] sm:bottom-safe-offset-24"
              : "bottom-[96px] sm:bottom-safe-offset-6"
          }`}
          onClick={() => {
            setSelection(new Set());
            setSearchInput("");
            setSearchQuery("");
            setView("transfers");
          }}
        >
          <span className="shrink-0 font-medium">
            后台上传中 · 还剩 {activeUploads.length} 个
          </span>
          <span
            aria-hidden="true"
            className="h-2 w-[110px] shrink-0 overflow-hidden rounded-full bg-[var(--surface-alt)]"
          >
            <span
              className="block h-full rounded-full bg-[var(--transfer-progress)] transition-all"
              style={{ width: `${pillPct}%` }}
            />
          </span>
          <span className="shrink-0 font-mono-num">{pillPct}%</span>
        </button>
      )}

      {/* 下载进度弹窗（居中）：进度条 + 暂停/继续/取消。
          暂停在分片之间生效；生成 ZIP/保存阶段不可暂停/取消。 */}
      {downloadState && (() => {
        const pct =
          downloadState.total === 0
            ? downloadState.phase !== "downloading"
              ? 100
              : 0
            : Math.min(100, Math.round((downloadState.done / downloadState.total) * 100));
        const packing = downloadState.phase !== "downloading";
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center px-4 py-10 bg-black/50"
            role="dialog"
            aria-modal="true"
            aria-label="下载进度"
          >
            <div className="relative w-full max-w-md rounded-[28px] bg-[var(--surface)] shadow-2xl p-5">
              <button
                type="button"
                aria-label="关闭并取消下载"
                title="关闭并取消下载"
                disabled={packing}
                className="absolute right-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)] disabled:opacity-50"
                onClick={cancelDownload}
              >
                <Icon d={PATHS.close} size={20} />
              </button>
              <h2 className="flex items-center gap-2 pr-10 text-base font-medium">
                <span className="text-[var(--accent)]">
                  <Icon d={PATHS.download} size={20} />
                </span>
                <span className="flex-1 min-w-0 break-all">{downloadState.title}</span>
                {downloadState.paused && (
                  <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs text-[var(--dim)]">
                    已暂停
                  </span>
                )}
              </h2>
              <p className="mt-2 min-h-10 text-sm text-[var(--dim)] break-all line-clamp-2">
                {downloadState.current}
              </p>
              <div
                role="progressbar"
                aria-label="下载进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="h-2.5 rounded-full bg-[var(--surface-alt)] mt-2 overflow-hidden"
              >
                <div
                  className={`h-full transition-all ${downloadState.paused ? "bg-[var(--dim)]" : "bg-[var(--accent)]"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="flex flex-wrap gap-x-2 text-xs text-[var(--dim)] mt-1.5 font-mono-num">
                <span className="font-medium text-[var(--text)]">{pct}%</span>
                <span>
                  {formatSize(downloadState.done)} / {formatSize(downloadState.total)}
                </span>
                {downloadState.fileCount > 1 && (
                  <span>
                    第 {downloadState.fileIndex} / {downloadState.fileCount} 个文件
                  </span>
                )}
              </p>
              {/* 正常下载只显示文件名与进度百分比，不显示校验文字；
                  打包/保存/已暂停才出一行状态提示 */}
              {(packing || downloadState.paused) && (
                <p className="text-xs text-[var(--dim)] mt-1">
                  {downloadState.phase === "packing"
                    ? "正在生成 ZIP，马上就好…"
                    : downloadState.phase === "saving"
                      ? "正在保存…"
                      : "已暂停，点「继续」接着下，不用重来。"}
                </p>
              )}
              <div className="flex gap-2 mt-5">
                {downloadState.paused ? (
                  <button
                    type="button"
                    aria-label="继续下载"
                    className={`${primaryBtnClass} flex flex-1 items-center justify-center gap-1.5`}
                    onClick={resumeDownload}
                  >
                    <Icon d={PATHS.play} size={18} /> 继续
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label="暂停下载"
                    disabled={packing}
                    className="flex flex-1 items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[var(--surface-alt)] font-medium disabled:opacity-50"
                    onClick={pauseDownload}
                  >
                    <Icon d={PATHS.pause} size={18} /> 暂停
                  </button>
                )}
                <button
                  type="button"
                  aria-label="取消下载"
                  disabled={packing}
                  className="flex-1 px-4 py-2 rounded-full border border-[var(--danger)] text-[var(--danger)] font-medium disabled:opacity-50"
                  onClick={cancelDownload}
                >
                  取消下载
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* toast 固定在顶部、短文案、不挡点按，永不叠在弹窗按钮上 */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-4 z-[90] max-w-[92vw] -translate-x-1/2 rounded-2xl bg-[var(--accent)] px-4 py-2.5 text-center text-sm text-[var(--on-accent)] shadow-lg"
        >
          {toast}
        </div>
      )}

      {/* 弹窗：三点菜单桌面锚定下拉/移动底部抽屉；其余菜单类（新建/协作者
          权限/移动/复制选择）居中。菜单类点外任意区域或 Esc 关闭（整屏遮罩按钮，
          面板盖在遮罩上，点面板内不关）；表单与删除确认不外点关闭。 */}
      {modal && (
        <div
          className={
            isItemMenu
              ? "fixed inset-0 z-50"
              : `fixed inset-0 ${modal.type === "confirm" ? "z-[80]" : "z-50"} flex items-center justify-center px-4 py-10 bg-black/50`
          }
          role="dialog"
          aria-modal="true"
        >
          {(modal.type === "new" ||
            modal.type === "item" ||
            modal.type === "itemAccess" ||
            modal.type === "itemDetail" ||
            modal.type === "folderAccess" ||
            modal.type === "move" ||
            modal.type === "copy") && (
            <button
              type="button"
              aria-label="点击空白处关闭菜单"
              className={`absolute inset-0 cursor-default ${
                isItemMenu ? "bg-black/40 sm:bg-black/20" : ""
              }`}
              onClick={() => setModal(null)}
            />
          )}
          <div
            style={menuPanelStyle}
            className={
              isItemMenu
                ? isDesktop
                  ? "absolute overflow-y-auto rounded-[28px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
                  : "absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-[var(--surface)] shadow-2xl pb-[88px]"
                : "relative w-full max-w-md max-h-full overflow-y-auto rounded-[28px] bg-[var(--surface)] shadow-2xl"
            }
          >
            {isItemMenu && !isDesktop && (
              <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-[var(--border)]" />
            )}
            {/* 右上角 ❌ 关闭（底部取消/完成保留）：点按即关弹窗，不执行任何操作 */}
            <button
              type="button"
              aria-label="关闭"
              title="关闭"
              className="absolute right-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]"
              onClick={() => setModal(null)}
            >
              <Icon d={PATHS.close} size={20} />
            </button>
            {modal.type === "new" && (
              <div className="p-5">
                <h2 className="pr-10 font-display text-xl font-bold">新建</h2>
                {/* input 透明铺满整个按钮、点按直达 input 本身调起选择器，
                    不靠 label 转发、不用 display:none；文件夹统一走
                    webkitdirectory input（桌面/手机同路），只有 input
                    不支持选文件夹时才用 showDirectoryPicker 兜底。
                    只读时点按给简短 toast，不用 disabled 静默吞掉点按 */}
                <label
                  className={`relative mt-3 flex items-center gap-3 w-full px-4 py-3.5 rounded-[var(--radius)] bg-[var(--amber)] text-[var(--on-amber)] font-medium min-h-11 transition focus-within:ring-2 focus-within:ring-[var(--accent)] active:ring-2 active:ring-[var(--accent)] active:opacity-80 ${
                    canWriteHere ? "cursor-pointer" : "opacity-45 cursor-not-allowed"
                  }`}
                >
                  <Icon d={PATHS.upload} /> 上传文件（可多选）
                  {!canWriteHere && <span className="ml-auto shrink-0 whitespace-nowrap text-xs">只读</span>}
                  <input
                    type="file"
                    multiple
                    aria-label="选择要上传的文件"
                    aria-disabled={!canWriteHere}
                    className={`absolute inset-0 h-full w-full opacity-0 ${
                      canWriteHere ? "cursor-pointer" : "cursor-not-allowed"
                    }`}
                    onClick={(e) => {
                      if (!canWriteHere) {
                        e.preventDefault();
                        showToast("当前文件夹只读，不能上传");
                        return;
                      }
                      onPickerLabelClick("file");
                    }}
                    onChange={onPickerChange}
                    ref={attachCancel}
                  />
                </label>
                {!SUPPORTS_DIRECTORY_PICKER && HAS_SHOW_DIRECTORY_PICKER ? (
                  <button
                    type="button"
                    aria-label="选择要上传的文件夹"
                    aria-disabled={!canWriteHere}
                    title={canWriteHere ? undefined : "当前文件夹只读，不能上传"}
                    className={`mt-3 flex items-center gap-3 w-full px-4 py-3.5 rounded-[var(--radius)] bg-[var(--surface-alt)] font-medium text-left transition active:ring-2 active:ring-[var(--accent)] active:opacity-80 ${
                      canWriteHere ? "" : "opacity-45 cursor-not-allowed"
                    }`}
                    onClick={() => void onPickDirectory()}
                  >
                    <span className="text-[var(--dim)]"><Icon d={PATHS.folder} /></span>
                    上传整个文件夹（保留目录结构）
                    {!canWriteHere && <span className="ml-auto text-xs text-[var(--dim)]">只读</span>}
                  </button>
                ) : (
                  <label
                    className={`relative mt-3 flex items-center gap-3 w-full px-4 py-3.5 rounded-[var(--radius)] bg-[var(--surface-alt)] font-medium min-h-11 transition focus-within:ring-2 focus-within:ring-[var(--accent)] active:ring-2 active:ring-[var(--accent)] active:opacity-80 ${
                      canWriteHere ? "cursor-pointer" : "opacity-45 cursor-not-allowed"
                    }`}
                  >
                    <span className="text-[var(--dim)]"><Icon d={PATHS.folder} /></span>
                    上传整个文件夹（保留目录结构）
                    {!canWriteHere && <span className="ml-auto shrink-0 whitespace-nowrap text-xs">只读</span>}
                    <input
                      type="file"
                      multiple
                      aria-label="选择要上传的文件夹"
                      aria-disabled={!canWriteHere}
                      className={`absolute inset-0 h-full w-full opacity-0 ${
                        canWriteHere ? "cursor-pointer" : "cursor-not-allowed"
                      }`}
                      onClick={(e) => {
                        if (!canWriteHere) {
                          e.preventDefault();
                          showToast("当前文件夹只读，不能上传");
                          return;
                        }
                        onPickerLabelClick("folder");
                      }}
                      onChange={onFolderPickerChange}
                      ref={(el) => {
                        attachCancel(el);
                        if (el && SUPPORTS_DIRECTORY_PICKER) {
                          // webkitdirectory/directory 在挂载时用 ref 双写
                          // （属性+特性），点按前就位；不靠 React 渲染
                          // 非标准属性，选择器才认得出选文件夹
                          el.setAttribute("webkitdirectory", "");
                          el.setAttribute("directory", "");
                          (el as HTMLInputElement & { webkitdirectory?: boolean }).webkitdirectory =
                            true;
                        }
                      }}
                    />
                  </label>
                )}
                <button
                  type="button"
                  aria-label="新建文件夹"
                  disabled={!canWriteHere}
                  title={canWriteHere ? undefined : "当前文件夹只读，不能新建"}
                  className="mt-3 flex items-center gap-3 w-full px-4 py-3.5 rounded-[var(--radius)] bg-[var(--surface-alt)] font-medium text-left disabled:opacity-45"
                  onClick={() => {
                    setFolderNameError("");
                    setModal({ type: "folder" });
                  }}
                >
                  <span className="text-[var(--amber)]"><Icon d={PATHS.folder} /></span>
                  新建文件夹
                  {!canWriteHere && <span className="ml-auto text-xs text-[var(--dim)]">只读</span>}
                </button>
                <button
                  type="button"
                  aria-label="新建文本文件"
                  disabled={!canWriteHere}
                  title={canWriteHere ? undefined : "当前文件夹只读，不能新建"}
                  className="mt-3 flex items-center gap-3 w-full px-4 py-3.5 rounded-[var(--radius)] bg-[var(--surface-alt)] font-medium text-left disabled:opacity-45"
                  onClick={() => {
                    setTextFileError("");
                    setModal({ type: "textfile" });
                  }}
                >
                  <span className="text-[var(--dim)]"><Icon d={PATHS.doc} /></span>
                  新建文本文件
                  {!canWriteHere && <span className="ml-auto text-xs text-[var(--dim)]">只读</span>}
                </button>
                <button
                  type="button"
                  aria-label="取消新建"
                  className="mt-4 w-full px-4 py-2.5 rounded-full text-[var(--dim)]"
                  onClick={() => setModal(null)}
                >
                  取消
                </button>
              </div>
            )}

            {modal.type === "folder" && (
              <form
                className="p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = folderName.trim();
                  if (!name) {
                    setFolderNameError("文件夹名不能为空");
                    return;
                  }
                  if (name.includes("/") || name.includes("\\")) {
                    setFolderNameError("文件夹名不能包含 / 或 \\");
                    return;
                  }
                  createFolderMut.mutate(name);
                }}
              >
                <h2 className="font-display text-xl font-bold">新建文件夹</h2>
                <label htmlFor="folder-name" className="block text-sm text-[var(--dim)] mt-3">文件夹名</label>
                <input
                  id="folder-name"
                  {...FIELDS.createFolder.name}
                  aria-label="文件夹名"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  className="mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
                  autoFocus
                />
                {folderNameError && <p className="text-sm text-[var(--danger)] mt-1.5">{folderNameError}</p>}
                <div className="flex gap-2 mt-5 justify-end">
                  <button type="button" aria-label="取消新建文件夹" className="px-4 py-2 rounded-full text-[var(--dim)]" onClick={() => setModal(null)}>
                    取消
                  </button>
                  <button type="submit" aria-label="确认新建文件夹" className={primaryBtnClass} disabled={createFolderMut.isPending}>
                    新建
                  </button>
                </div>
              </form>
            )}

            {(modal.type === "move" || modal.type === "copy") && (() => {
              const isCopy = modal.type === "copy";
              const verb = isCopy ? "复制" : "移动";
              const folders = allFoldersQuery.data?.folders ?? [];
              const byId = new Map(folders.map((f) => [f.id, f]));
              // 不能选被操作文件夹自身或其子文件夹（移动/复制都会成环）
              const excluded = new Set<number>(modal.folderIds);
              let grew = true;
              while (grew) {
                grew = false;
                for (const f of folders) {
                  if (f.parentId !== null && excluded.has(f.parentId) && !excluded.has(f.id)) {
                    excluded.add(f.id);
                    grew = true;
                  }
                }
              }
              // 树形展开与上传目标选择器共用；只读/被排除的位置禁用但仍占树位。
              const rows = folderTreeRows(folders);
              const rootWritable = globalCanWrite || isOwner;
              const targetFolder =
                transferTarget !== null ? byId.get(transferTarget) : undefined;
              const targetValid =
                transferTarget === null
                  ? rootWritable
                  : targetFolder !== undefined &&
                    targetFolder.canWrite &&
                    !excluded.has(targetFolder.id);
              const hasWritableTarget =
                rootWritable ||
                folders.some((f) => f.canWrite && !excluded.has(f.id));
              const pending = isCopy ? copyMut.isPending : moveMut.isPending;
              const itemCount = modal.fileIds.length + modal.folderIds.length;
              return (
                <div className="p-5">
                  <h2 className="font-display text-xl font-bold">{verb}到</h2>
                  <p className="text-sm text-[var(--dim)] mt-1">
                    已选 {itemCount} 项，先选目标文件夹，确认后才{verb}；取消不{verb}。
                    {isCopy &&
                      "目标已有同名项会跳过不覆盖；复制回原位置自动加「副本」后缀。"}
                  </p>
                  <div
                    role="radiogroup"
                    aria-label={`${verb}目标文件夹`}
                    className="mt-3 max-h-72 overflow-y-auto rounded-[var(--radius)] border border-[var(--border)]"
                  >
                    <label
                      className={`flex items-center gap-3 px-3 py-2.5 border-b border-[var(--border)] min-h-11 ${
                        rootWritable ? "cursor-pointer" : "opacity-45"
                      }`}
                    >
                      <input
                        type="radio"
                        name="transfer-target"
                        aria-label={`${verb}到我的文件根目录`}
                        className="w-5 h-5 shrink-0 accent-[#b84e2e]"
                        checked={transferTarget === null}
                        disabled={!rootWritable}
                        onChange={() => setTransferTarget(null)}
                      />
                      <span className="text-[var(--amber)] shrink-0">
                        <Icon d={PATHS.folder} size={20} />
                      </span>
                      <span className="flex-1">我的文件（根目录）</span>
                      {!rootWritable && (
                        <span className="text-xs text-[var(--dim)]">只读</span>
                      )}
                    </label>
                    {rows.map(({ folder: f, depth }) => {
                      const disabled = !f.canWrite || excluded.has(f.id);
                      return (
                        <label
                          key={f.id}
                          style={{ paddingLeft: `${12 + depth * 20}px` }}
                          className={`flex items-center gap-3 pr-3 py-2.5 border-b border-[var(--border)] last:border-b-0 min-h-11 ${
                            disabled ? "opacity-45" : "cursor-pointer"
                          }`}
                        >
                          <input
                            type="radio"
                            name="transfer-target"
                            aria-label={`${verb}到 ${f.path ?? f.name}`}
                            className="w-5 h-5 shrink-0 accent-[#b84e2e]"
                            checked={transferTarget === f.id}
                            disabled={disabled}
                            onChange={() => setTransferTarget(f.id)}
                          />
                          <span className="text-[var(--amber)] shrink-0">
                            <Icon d={PATHS.folder} size={20} />
                          </span>
                          <span className="flex-1 min-w-0 break-all">{f.name}</span>
                          {excluded.has(f.id) ? (
                            <span className="shrink-0 text-xs text-[var(--dim)]">
                              不能选自身或子文件夹
                            </span>
                          ) : (
                            !f.canWrite && (
                              <span className="shrink-0 text-xs text-[var(--dim)]">只读</span>
                            )
                          )}
                        </label>
                      );
                    })}
                    {allFoldersQuery.isPending && (
                      <p className="px-3 py-3 text-sm text-[var(--dim)]">正在读取文件夹…</p>
                    )}
                    {allFoldersQuery.isError && (
                      <p className="px-3 py-3 text-sm text-[var(--danger)]">
                        文件夹读取失败。
                        <button
                          type="button"
                          aria-label="重新读取文件夹"
                          className="ml-2 underline"
                          onClick={() => void allFoldersQuery.refetch()}
                        >
                          重试
                        </button>
                      </p>
                    )}
                    {!allFoldersQuery.isPending &&
                      !allFoldersQuery.isError &&
                      folders.length === 0 &&
                      rootWritable && (
                        <p className="px-3 py-3 text-sm text-[var(--dim)]">
                          没有文件夹，可{verb}到根目录，确认后{verb}。
                        </p>
                      )}
                    {!allFoldersQuery.isPending &&
                      !allFoldersQuery.isError &&
                      !hasWritableTarget && (
                        <p className="px-3 py-3 text-sm text-[var(--dim)]">
                          没有你可写的位置可{verb}到（只读/已关闭的位置不能放文件）。
                        </p>
                      )}
                  </div>
                  <div className="flex gap-2 mt-5 justify-end">
                    <button
                      type="button"
                      aria-label={`取消${verb}`}
                      className="px-4 py-2 rounded-full text-[var(--dim)]"
                      onClick={() => setModal(null)}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      aria-label={`确认${verb}`}
                      className={primaryBtnClass}
                      disabled={pending || allFoldersQuery.isPending || !targetValid}
                      onClick={() => {
                        const args = {
                          fileIds: modal.fileIds,
                          folderIds: modal.folderIds,
                          targetFolderId: transferTarget,
                        };
                        if (isCopy) copyMut.mutate(args);
                        else moveMut.mutate(args);
                      }}
                    >
                      {verb}到这里
                    </button>
                  </div>
                </div>
              );
            })()}

            {modal.type === "item" && (modal.file || modal.folder) && (() => {
              const item = (modal.file ?? modal.folder) as FileItem | FolderItem;
              const kind = modal.file ? ("file" as const) : ("folder" as const);
              const canWrite = item.canWrite;
              const menuItemClass =
                "flex w-full items-center gap-3 px-3 py-3 rounded-[var(--radius)] text-left hover:bg-[var(--surface-alt)] disabled:opacity-45 disabled:hover:bg-transparent";
              const readonlyTitle = canWrite ? undefined : "只读权限，不能修改";
              return (
                <div className="p-4">
                  <h2 className="px-2 pr-10 text-base font-medium">
                    <NameText name={item.name} isFolder={kind === "folder"} />
                  </h2>
                  <p className="px-2 mt-0.5 text-xs text-[var(--dim)] font-mono-num">
                    {modal.file
                      ? `${fileKindLabel(modal.file)}${modal.file.ext ? `（.${modal.file.ext}）` : ""} · ${formatSize(modal.file.size)} · 修改于 ${formatDate(modal.file.updatedAt)}`
                      : `文件夹 · ${modal.folder?.fileCount} 个文件 · ${formatSize(modal.folder?.totalSize ?? 0)} · 修改于 ${formatDate(item.updatedAt)}`}
                    {item.path ? ` · 位于 ${item.path}` : ""}
                  </p>
                  {modal.file && (
                    <NoteEditor
                      key={`note-${modal.file.id}-${modal.file.note}`}
                      file={modal.file}
                      pending={setNoteMut.isPending}
                      onSave={async (note) => {
                        const f = modal.file as FileItem;
                        await setNoteMut.mutateAsync({ fileId: f.id, note });
                        // 同步回弹窗里的文件，保存后不再显示未保存状态
                        setModal((prev) =>
                          prev?.type === "item" && prev.file
                            ? { ...prev, file: { ...prev.file, note } }
                            : prev,
                        );
                      }}
                    />
                  )}
                  <div role="menu" aria-label={`${item.name} 的操作菜单`} className="mt-2">
                    {modal.folder && (
                      <button type="button" role="menuitem" aria-label="打开文件夹" className={menuItemClass} onClick={() => { const d = modal.folder as FolderItem; setModal(null); enterFolder(d.id); }}>
                        <Icon d={PATHS.folder} size={20} /> 打开
                      </button>
                    )}
                    {modal.file && modal.file.status === "ready" && (
                      <button type="button" role="menuitem" aria-label="预览" className={menuItemClass} onClick={() => { const f = modal.file as FileItem; setModal(null); void openPreview(f); }}>
                        <Icon d={PATHS.doc} size={20} /> 预览
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      aria-label="详情"
                      className={menuItemClass}
                      onClick={() =>
                        setModal({
                          type: "itemDetail",
                          file: modal.file,
                          folder: modal.folder,
                          anchor: modal.anchor,
                        })
                      }
                    >
                      <Icon d={PATHS.info} size={20} /> 详情
                    </button>
                    {/* 协作者权限二级菜单入口：显示当前生效值，点进去选跟随上级/全读写/只读/关闭 */}
                    <button
                      type="button"
                      role="menuitem"
                      aria-haspopup="menu"
                      aria-label={`协作者权限：${ACCESS_SHORT[item.effectiveAccess]}`}
                      className={menuItemClass}
                      onClick={() => setModal({ type: "itemAccess", file: modal.file, folder: modal.folder, anchor: modal.anchor })}
                    >
                      <Icon d={PATHS.shield} size={20} />
                      <span className="flex-1">
                        协作者权限：{ACCESS_SHORT[item.effectiveAccess]}
                      </span>
                      <span className="text-xs text-[var(--dim)]">
                        {accessSourceLabel(kind, item.effectiveSource)}
                      </span>
                      <span className="text-[var(--dim)]">
                        <Icon d={PATHS.chevronRight} size={18} />
                      </span>
                    </button>
                    {/* 完整性检查紧跟协作者权限后面（主人定版位置） */}
                    {modal.file && modal.file.status === "ready" && (
                      <button type="button" role="menuitem" aria-label="完整性检查" className={menuItemClass} onClick={() => { const f = modal.file as FileItem; void runIntegrity([f.id], []); }}>
                        <Icon d={PATHS.check} size={20} /> 完整性检查
                      </button>
                    )}
                    {modal.folder && (
                      <button type="button" role="menuitem" aria-label="完整性检查文件夹" className={menuItemClass} onClick={() => { const d = modal.folder as FolderItem; void runIntegrity([], [d.id]); }}>
                        <Icon d={PATHS.check} size={20} /> 完整性检查
                      </button>
                    )}
                    <>
                        <button
                          type="button"
                          role="menuitem"
                          aria-label={item.starred ? "取消星标" : "加星标"}
                          disabled={!canWrite}
                          title={readonlyTitle}
                          className={menuItemClass}
                          onClick={() => {
                            const starred = !item.starred;
                            setModal(null);
                            starMut.mutate({
                              fileIds: modal.file ? [modal.file.id] : [],
                              folderIds: modal.folder ? [modal.folder.id] : [],
                              starred,
                            });
                          }}
                        >
                          <Icon d={item.starred ? PATHS.star : PATHS.starOutline} size={20} />
                          {item.starred ? "取消星标" : "加星标"}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          aria-label="重命名"
                          disabled={!canWrite}
                          title={readonlyTitle}
                          className={menuItemClass}
                          onClick={() => {
                            setRenameName(item.name);
                            setRenameError("");
                            setModal({ type: "rename", file: modal.file, folder: modal.folder });
                          }}
                        >
                          <Icon d={PATHS.rename} size={20} /> 重命名
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          aria-label="移动"
                          disabled={!canWrite}
                          title={readonlyTitle}
                          className={menuItemClass}
                          onClick={() =>
                            openTransfer(
                              "move",
                              modal.file ? [modal.file.id] : [],
                              modal.folder ? [modal.folder.id] : [],
                              null,
                            )
                          }
                        >
                          <Icon d={PATHS.move} size={20} /> 移动到…
                          {!canWrite && (
                            <span className="ml-auto text-xs text-[var(--dim)]">只读</span>
                          )}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          aria-label="复制"
                          disabled={!canWrite || modal.file?.status === "uploading"}
                          title={
                            modal.file?.status === "uploading"
                              ? "文件还没传完，不能复制"
                              : readonlyTitle
                          }
                          className={menuItemClass}
                          onClick={() =>
                            openTransfer(
                              "copy",
                              modal.file ? [modal.file.id] : [],
                              modal.folder ? [modal.folder.id] : [],
                              modal.file ? modal.file.folderId : (modal.folder?.parentId ?? null),
                            )
                          }
                        >
                          <Icon d={PATHS.copy} size={20} /> 复制到…
                          {!canWrite && (
                            <span className="ml-auto text-xs text-[var(--dim)]">只读</span>
                          )}
                        </button>
                    </>
                    {modal.file && modal.file.status === "ready" && (
                      <>
                        <button type="button" role="menuitem" aria-label="下载" className={menuItemClass} onClick={() => { const f = modal.file as FileItem; startDownloadSingle(f); }}>
                          <Icon d={PATHS.download} size={20} /> 下载
                        </button>
                      </>
                    )}
                    {modal.folder && (
                      <button type="button" role="menuitem" aria-label="打包下载文件夹 ZIP" className={menuItemClass} onClick={() => { const d = modal.folder as FolderItem; startDownloadZip([], [d.id], { zipName: `${d.name}.zip`, title: `打包下载「${d.name}」` }); }}>
                        <Icon d={PATHS.download} size={20} />
                        <span className="flex-1">打包下载 ZIP</span>
                        <span className="text-xs text-[var(--dim)] font-mono-num">
                          {formatSize(modal.folder.totalSize)}
                          {modal.folder.totalSize > ZIP_MAX_BYTES ? " · 超 512 MB" : ""}
                        </span>
                      </button>
                    )}
                    <button
                        type="button"
                        role="menuitem"
                        aria-label="删除到回收站"
                        disabled={!canWrite}
                        title={readonlyTitle}
                        className={`${menuItemClass} text-[var(--danger)]`}
                        onClick={() => {
                          const fileIds = modal.file ? [modal.file.id] : [];
                          const folderIds = modal.folder ? [modal.folder.id] : [];
                          confirmTrashItems(
                            fileIds,
                            folderIds,
                            1,
                            modal.file ? modal.file.size : (modal.folder?.totalSize ?? 0),
                            item.name,
                            modal.file?.status === "uploading",
                          );
                        }}
                      >
                        <Icon d={PATHS.trash} size={20} />
                        {modal.file?.status === "uploading" ? "删除并清理未完成分片" : "删除（进回收站）"}
                        {!canWrite && <span className="ml-auto text-xs text-[var(--dim)]">只读</span>}
                    </button>
                  </div>
                  <button type="button" aria-label="关闭操作菜单" className="mt-2 w-full px-4 py-2.5 rounded-full text-[var(--dim)]" onClick={() => setModal(null)}>
                    取消
                  </button>
                </div>
              );
            })()}

            {modal.type === "itemDetail" && (modal.file || modal.folder) && (() => {
              const item = (modal.file ?? modal.folder) as FileItem | FolderItem;
              const kind = modal.file ? ("file" as const) : ("folder" as const);
              const sizeBytes = modal.file ? modal.file.size : (modal.folder?.totalSize ?? 0);
              const sizeText =
                sizeBytes >= 1024
                  ? `${formatSize(sizeBytes)}（${sizeBytes.toLocaleString()} 字节）`
                  : formatSize(sizeBytes);
              const location = item.path
                ? item.path
                : modal.file
                  ? modal.file.folderId === null
                    ? "我的文件（根目录）"
                    : currentFolder && currentFolder.id === modal.file.folderId
                      ? currentFolder.name
                      : "文件夹"
                  : modal.folder?.parentId === null
                    ? "我的文件（根目录）"
                    : currentFolder && modal.folder?.parentId === currentFolder.id
                      ? currentFolder.name
                      : "文件夹";
              const rows: { label: string; value: string }[] = [
                {
                  label: "类型",
                  value: modal.file
                    ? `${explorerTypeLabel(modal.file)}${modal.file.ext ? `（.${modal.file.ext}）` : ""}`
                    : "文件夹",
                },
                { label: "大小", value: sizeText },
                ...(modal.folder
                  ? [
                      {
                        label: "文件数量",
                        value: `${modal.folder.fileCount} 个（含子文件夹）`,
                      },
                    ]
                  : []),
                ...(modal.file
                  ? [
                      { label: "分片", value: `${modal.file.chunkCount} 片（8 MiB/片）` },
                      { label: "MIME", value: modal.file.mime },
                      {
                        label: "状态",
                        value:
                          modal.file.status === "uploading"
                            ? "未传完（可断点续传）"
                            : "完整可用",
                      },
                    ]
                  : []),
                { label: "修改日期", value: formatDate(item.updatedAt) },
                { label: "创建日期", value: formatDate(item.createdAt) },
                ...(modal.file?.lastOpenedAt
                  ? [{ label: "最近打开", value: formatDate(modal.file.lastOpenedAt) }]
                  : []),
                ...(item.trashedAt
                  ? [{ label: "删除日期", value: formatDate(item.trashedAt) }]
                  : []),
                { label: "位置", value: location },
                ...(modal.file
                  ? [{ label: "备注", value: modal.file.note || "无" }]
                  : []),
                { label: "星标", value: item.starred ? "已加星标" : "未加星标" },
                {
                  label: "协作者权限",
                  value: `${ACCESS_LABEL[item.effectiveAccess]}（${accessSourceLabel(kind, item.effectiveSource)}）`,
                },
              ];
              return (
                <div className="p-4">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="返回操作菜单"
                      className="flex items-center justify-center w-9 h-9 rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]"
                      onClick={() => setModal({ type: "item", file: modal.file, folder: modal.folder, anchor: modal.anchor })}
                    >
                      <Icon d={PATHS.back} size={20} />
                    </button>
                    <span className={`shrink-0 ${modal.folder ? "text-[var(--amber)]" : "text-[var(--dim)]"}`}>
                      <Icon
                        d={modal.folder ? PATHS.folder : fileIconPath(modal.file as FileItem)}
                        size={24}
                      />
                    </span>
                    <h2 className="flex-1 min-w-0 pr-10 text-base font-medium">
                      <NameText name={item.name} isFolder={kind === "folder"} />
                    </h2>
                  </div>
                  <p className="px-2 mt-1 text-xs text-[var(--dim)]">详情</p>
                  <dl className="mt-1 px-2">
                    {rows.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-start justify-between gap-4 border-b border-[var(--border)]/70 py-2 text-sm last:border-b-0"
                      >
                        <dt className="shrink-0 text-[var(--dim)]">{row.label}</dt>
                        <dd className="min-w-0 break-words text-right font-mono-num">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <button
                    type="button"
                    aria-label="关闭详情"
                    className="mt-3 w-full px-4 py-2.5 rounded-full text-[var(--dim)]"
                    onClick={() => setModal(null)}
                  >
                    完成
                  </button>
                </div>
              );
            })()}

            {modal.type === "itemAccess" && (modal.file || modal.folder) && (() => {
              const item = (modal.file ?? modal.folder) as FileItem | FolderItem;
              const kind = modal.file ? ("file" as const) : ("folder" as const);
              return (
                <div className="p-4">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="返回操作菜单"
                      className="flex items-center justify-center w-9 h-9 rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]"
                      onClick={() => setModal({ type: "item", file: modal.file, folder: modal.folder, anchor: modal.anchor })}
                    >
                      <Icon d={PATHS.back} size={20} />
                    </button>
                    <h2 className="flex-1 min-w-0 pr-10 text-base font-medium">
                      <NameText name={item.name} isFolder={kind === "folder"} />
                    </h2>
                  </div>
                  {isOwner ? (
                    <AccessControl
                      key={`${modal.file ? `f${modal.file.id}` : `d${modal.folder?.id}`}-${access?.collaboratorAccess ?? ""}`}
                      kind={kind}
                      itemName={item.name}
                      initialSetting={item.collaboratorAccess}
                      initialEffective={item.effectiveAccess}
                      initialSource={item.effectiveSource}
                      pending={setItemAccessMut.isPending}
                      onSet={async (setting) => {
                        const res = await setItemAccessMut.mutateAsync({
                          fileId: modal.file ? modal.file.id : null,
                          folderId: modal.folder ? modal.folder.id : null,
                          collaboratorAccess: setting,
                          itemName: item.name,
                        });
                        // 同步回弹窗里的项，返回一级菜单时显示新生效值
                        setModal((prev) =>
                          prev?.type === "itemAccess"
                            ? {
                                ...prev,
                                file: prev.file
                                  ? { ...prev.file, collaboratorAccess: setting, effectiveAccess: res.effectiveAccess, effectiveSource: res.effectiveSource }
                                  : undefined,
                                folder: prev.folder
                                  ? { ...prev.folder, collaboratorAccess: setting, effectiveAccess: res.effectiveAccess, effectiveSource: res.effectiveSource }
                                  : undefined,
                              }
                            : prev,
                        );
                        return res;
                      }}
                    />
                  ) : (
                    <div className="mt-3 rounded-[var(--radius)] border border-[var(--border)] px-3 py-3">
                      <p className="flex items-center gap-1.5 text-sm font-medium">
                        <Icon d={PATHS.shield} size={16} />
                        协作者权限：{ACCESS_SHORT[item.effectiveAccess]}
                      </p>
                      <p className="text-xs text-[var(--dim)] mt-1">
                        当前生效{ACCESS_LABEL[item.effectiveAccess]}（{accessSourceLabel(kind, item.effectiveSource)}）。
                        {item.effectiveAccess === "off"
                          ? "协作者看不到也打不开这一项。"
                          : item.effectiveAccess === "readonly"
                            ? "协作者只能查看和下载，不能修改。"
                            : "协作者可以查看、下载和修改（只读角色只能看和下载）。"}
                        只有主人能改权限。
                      </p>
                    </div>
                  )}
                  <button type="button" aria-label="关闭协作者权限设置" className="mt-3 w-full px-4 py-2.5 rounded-full text-[var(--dim)]" onClick={() => setModal(null)}>
                    完成
                  </button>
                </div>
              );
            })()}

            {modal.type === "folderAccess" && currentFolder && (
              <div className="p-5">
                <h2 className="pr-10 text-lg font-medium break-all">{currentFolder.name}</h2>
                <AccessControl
                  key={`cur-${currentFolder.id}-${access?.collaboratorAccess ?? ""}`}
                  kind="folder"
                  itemName={currentFolder.name}
                  initialSetting={currentFolder.collaboratorAccess}
                  initialEffective={currentFolder.effectiveAccess}
                  initialSource={currentFolder.effectiveSource}
                  pending={setItemAccessMut.isPending}
                  onSet={(setting) =>
                    setItemAccessMut.mutateAsync({
                      fileId: null,
                      folderId: currentFolder.id,
                      collaboratorAccess: setting,
                      itemName: currentFolder.name,
                    })
                  }
                />
                <button
                  type="button"
                  aria-label="关闭文件夹权限设置"
                  className="mt-3 w-full px-4 py-2.5 rounded-full text-[var(--dim)]"
                  onClick={() => setModal(null)}
                >
                  完成
                </button>
              </div>
            )}

            {modal.type === "rename" && (
              <form
                className="p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = renameName.trim();
                  if (!name) {
                    setRenameError("名称不能为空");
                    return;
                  }
                  if (name.includes("/") || name.includes("\\")) {
                    setRenameError("名称不能包含 / 或 \\");
                    return;
                  }
                  renameMut.mutate({
                    fileId: modal.file ? modal.file.id : null,
                    folderId: modal.folder ? modal.folder.id : null,
                    name,
                  });
                }}
              >
                <h2 className="text-xl font-medium">重命名</h2>
                <label htmlFor="rename-input" className="block text-sm text-[var(--dim)] mt-3">
                  新名称
                </label>
                <input
                  id="rename-input"
                  aria-label="新名称"
                  {...FIELDS.renameItem.name}
                  value={renameName}
                  onChange={(e) => {
                    setRenameName(e.target.value);
                    setRenameError("");
                  }}
                  ref={(el) => {
                    // 默认只选中主文件名，扩展名不选，防误改
                    if (el && document.activeElement !== el) {
                      el.focus();
                      const dot = el.value.lastIndexOf(".");
                      el.setSelectionRange(0, dot > 0 ? dot : el.value.length);
                    }
                  }}
                  className="mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
                />
                {modal.file &&
                  (() => {
                    const oldExt = modal.file.ext;
                    const dot = renameName.trim().lastIndexOf(".");
                    const newExt = dot > 0 ? renameName.trim().slice(dot + 1).toLowerCase() : "";
                    return newExt !== oldExt ? (
                      <p className="text-sm text-[var(--amber)] mt-2 leading-relaxed">
                        注意：扩展名将从「{oldExt ? `.${oldExt}` : "无"}」改成「
                        {newExt ? `.${newExt}` : "无"}」，改错可能导致文件打不开。确认无误再保存。
                      </p>
                    ) : null;
                  })()}
                {renameError && (
                  <p role="alert" className="text-sm text-[var(--danger)] mt-2 leading-relaxed">
                    {renameError}
                  </p>
                )}
                <div className="flex gap-2 mt-5 justify-end">
                  <button
                    type="button"
                    aria-label="取消重命名"
                    className="px-4 py-2 rounded-full text-[var(--dim)]"
                    onClick={() => setModal(null)}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    aria-label="确认重命名"
                    className={primaryBtnClass}
                    disabled={renameMut.isPending}
                  >
                    保存
                  </button>
                </div>
              </form>
            )}

            {modal.type === "batchRename" && (
              <form
                className="p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (batchHasProblem || batchPreview.length === 0) return;
                  setBatchRenameNote("");
                  batchRenameMut.mutate({
                    snapshot: batchRenameItems,
                    items: batchPreview.map((row) => ({
                      fileId: row.item.kind === "file" ? row.item.id : null,
                      folderId: row.item.kind === "folder" ? row.item.id : null,
                      name: row.newName,
                    })),
                  });
                }}
              >
                <h2 className="pr-10 text-xl font-medium">
                  批量重命名（{batchRenameItems.length} 项）
                </h2>
                <div className="mt-3 flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <label htmlFor="batch-prefix" className="block text-sm text-[var(--dim)]">
                      前缀
                    </label>
                    <input
                      id="batch-prefix"
                      aria-label="批量重命名前缀"
                      placeholder="如 照片-"
                      maxLength={200}
                      value={batchPrefix}
                      onChange={(e) => setBatchPrefix(e.target.value)}
                      className="mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="w-[76px] shrink-0">
                    <label htmlFor="batch-start" className="block text-sm text-[var(--dim)]">
                      起始序号
                    </label>
                    <input
                      id="batch-start"
                      aria-label="起始序号"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={batchStart}
                      onChange={(e) => setBatchStart(e.target.value)}
                      className="mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="w-[76px] shrink-0">
                    <label htmlFor="batch-digits" className="block text-sm text-[var(--dim)]">
                      序号位数
                    </label>
                    <select
                      id="batch-digits"
                      aria-label="序号位数"
                      value={batchDigits}
                      onChange={(e) => setBatchDigits(Number(e.target.value))}
                      className="mt-1 h-[46px] w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-2 text-base outline-none focus:border-[var(--accent)]"
                    >
                      {[1, 2, 3, 4, 5, 6].map((d) => (
                        <option key={d} value={d}>
                          {d} 位
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                  文件保留扩展名，文件夹整名替换。用上移/下移（桌面也可拖拽）调整顺序，序号按顺序重排；重名或不合法的新名标红，改好才能确认。
                </p>
                <ul
                  aria-label="批量重命名预览"
                  className="mt-3 max-h-[42dvh] divide-y divide-[var(--border)] overflow-y-auto rounded-[var(--radius)] border border-[var(--border)]"
                >
                  {batchPreview.map((row, i) => (
                    <li
                      key={row.item.key}
                      draggable={!batchRenameMut.isPending}
                      onDragStart={() => setBatchDragKey(row.item.key)}
                      onDragEnd={() => setBatchDragKey(null)}
                      onDragOver={(e) => e.preventDefault()}
                      onDragEnter={() => {
                        if (!batchDragKey || batchDragKey === row.item.key) return;
                        setBatchRenameItems((prev) => {
                          const from = prev.findIndex((x) => x.key === batchDragKey);
                          const to = prev.findIndex((x) => x.key === row.item.key);
                          if (from < 0 || to < 0 || from === to) return prev;
                          const next = [...prev];
                          const [moved] = next.splice(from, 1);
                          if (!moved) return prev;
                          next.splice(to, 0, moved);
                          return next;
                        });
                      }}
                      className={`flex items-center gap-1 px-2 py-1.5 ${
                        batchDragKey === row.item.key ? "opacity-50" : ""
                      } ${row.problem ? "bg-[var(--danger)]/10" : ""}`}
                    >
                      <span
                        aria-hidden="true"
                        title="拖拽排序"
                        className="hidden shrink-0 cursor-grab text-[var(--dim)] sm:block"
                      >
                        <Icon d={PATHS.grip} size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-[var(--dim)]" title={row.item.name}>
                          {row.item.kind === "folder" ? "文件夹 · " : ""}
                          {row.item.name}
                        </span>
                        <span
                          className={`block truncate text-sm font-medium ${
                            row.problem ? "text-[var(--danger)]" : "text-[var(--text)]"
                          }`}
                          title={row.newName}
                        >
                          → {row.newName || "（空）"}
                          {row.problem ? `（${row.problem}）` : ""}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`上移 ${row.item.name}`}
                        title="上移"
                        disabled={i === 0 || batchRenameMut.isPending}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)] disabled:opacity-30"
                        onClick={() => moveBatchItem(i, -1)}
                      >
                        <Icon d={PATHS.chevronUp} size={20} />
                      </button>
                      <button
                        type="button"
                        aria-label={`下移 ${row.item.name}`}
                        title="下移"
                        disabled={i === batchPreview.length - 1 || batchRenameMut.isPending}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)] disabled:opacity-30"
                        onClick={() => moveBatchItem(i, 1)}
                      >
                        <Icon d={PATHS.chevronDown} size={20} />
                      </button>
                    </li>
                  ))}
                </ul>
                {batchRenameNote && (
                  <p role="alert" className="mt-2 text-sm leading-relaxed text-[var(--danger)]">
                    {batchRenameNote}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    aria-label="取消批量重命名"
                    className="rounded-full px-4 py-2 text-[var(--dim)]"
                    onClick={() => setModal(null)}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    aria-label="确认批量重命名"
                    className={primaryBtnClass}
                    disabled={
                      batchHasProblem || batchPreview.length === 0 || batchRenameMut.isPending
                    }
                  >
                    {batchRenameMut.isPending ? "重命名中…" : "确认重命名"}
                  </button>
                </div>
              </form>
            )}

            {modal.type === "textfile" && (
              <form
                className="p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = textFileName.trim();
                  if (!name) {
                    setTextFileError("文件名不能为空");
                    return;
                  }
                  if (name.includes("/") || name.includes("\\")) {
                    setTextFileError("文件名不能包含 / 或 \\");
                    return;
                  }
                  const finalName = name.includes(".") ? name : `${name}.txt`;
                  const file = new File([textFileContent], finalName, {
                    type: "text/plain;charset=utf-8",
                  });
                  setModal(null);
                  setTextFileName("");
                  setTextFileContent("");
                  enqueueFiles([file], folderId);
                }}
              >
                <h2 className="text-xl font-medium">新建文本文件</h2>
                <label htmlFor="textfile-name" className="block text-sm text-[var(--dim)] mt-3">
                  文件名（不写扩展名自动加 .txt）
                </label>
                <input
                  id="textfile-name"
                  aria-label="文本文件名"
                  value={textFileName}
                  onChange={(e) => setTextFileName(e.target.value)}
                  className="mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
                  autoFocus
                />
                <label htmlFor="textfile-content" className="block text-sm text-[var(--dim)] mt-3">
                  内容
                </label>
                <textarea
                  id="textfile-content"
                  aria-label="文本文件内容"
                  value={textFileContent}
                  onChange={(e) => setTextFileContent(e.target.value)}
                  rows={6}
                  className="mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
                />
                {textFileError && (
                  <p role="alert" className="text-sm text-[var(--danger)] mt-2">
                    {textFileError}
                  </p>
                )}
                <div className="flex gap-2 mt-5 justify-end">
                  <button
                    type="button"
                    aria-label="取消新建文本文件"
                    className="px-4 py-2 rounded-full text-[var(--dim)]"
                    onClick={() => setModal(null)}
                  >
                    取消
                  </button>
                  <button type="submit" aria-label="确认新建文本文件" className={primaryBtnClass}>
                    创建
                  </button>
                </div>
              </form>
            )}

            {modal.type === "confirm" && (
              <div className="p-5">
                <h2 className="pr-10 font-display text-xl font-bold">{modal.title}</h2>
                <p className="text-[13px] text-[var(--dim)] mt-2 leading-relaxed">{modal.body}</p>
                <div className="flex flex-wrap gap-2 mt-5 justify-end">
                  {!modal.hideCancel && (
                    <button
                      type="button"
                      aria-label={modal.cancelLabel ?? "取消确认"}
                      className="px-4 py-2 rounded-full text-[var(--dim)]"
                      onClick={() => {
                        const fn = modal.onCancel;
                        setModal(null);
                        fn?.();
                      }}
                    >
                      {modal.cancelLabel ?? "取消"}
                    </button>
                  )}
                  {modal.extraLabel && (
                    <button
                      type="button"
                      aria-label={modal.extraLabel}
                      className="px-4 py-2 rounded-full bg-[var(--surface-alt)] font-medium"
                      onClick={() => {
                        const fn = modal.onExtra;
                        setModal(null);
                        fn?.();
                      }}
                    >
                      {modal.extraLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={modal.confirmLabel}
                    className={modal.danger ? dangerBtnClass : primaryBtnClass}
                    onClick={() => {
                      const fn = modal.onConfirm;
                      setModal(null);
                      fn();
                    }}
                  >
                    {modal.confirmLabel}
                  </button>
                </div>
              </div>
            )}

            {modal.type === "integrity" && (
              <div className="p-5">
                <h2 className="font-display text-xl font-bold">完整性检查</h2>
                <p className="text-sm text-[var(--dim)] mt-1">
                  {modal.running
                    ? `逐个校验中…已查 ${modal.results.length} 个`
                    : `完好 ${modal.results.filter((r) => r.ok).length} / ${modal.results.length} 个`}
                </p>
                <ul className="mt-3 max-h-80 overflow-y-auto space-y-1.5">
                  {modal.results.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <span className={r.ok ? "text-[var(--ok)]" : "text-[var(--danger)]"}>
                        <Icon d={r.ok ? PATHS.check : PATHS.close} size={18} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="break-all">{r.name}</span>
                        <span className="block text-xs text-[var(--dim)]">{r.detail}</span>
                      </span>
                    </li>
                  ))}
                  {modal.results.length === 0 && !modal.running && (
                    <li className="text-sm text-[var(--dim)]">没有可检查的已传完文件。</li>
                  )}
                </ul>
                <button
                  type="button"
                  aria-label="关闭完整性检查"
                  className={`${primaryBtnClass} mt-5 w-full`}
                  onClick={() => setModal(null)}
                >
                  {modal.running ? "后台继续，关闭" : "完成"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 预览弹窗（居中）：加载进度/取消/重试 + 文本在线编辑 */}
      {preview && (() => {
        const pct =
          preview.progressTotal > 0
            ? Math.min(100, Math.round((preview.progressDone / preview.progressTotal) * 100))
            : null;
        const progressText =
          preview.kind === "text"
            ? `${preview.progressDone} / ${preview.progressTotal} 字符`
            : `${formatSize(preview.progressDone)} / ${formatSize(preview.progressTotal)}`;
        // 连续预览位置（图片/视频且同列不止一个时才显示两侧箭头与计数）
        const galleryIdx = preview.gallery.findIndex((f) => f.id === preview.file.id);
        const galleryTotal = preview.gallery.length;
        const showGalleryNav =
          (preview.kind === "image" || preview.kind === "video") &&
          galleryTotal > 1 &&
          galleryIdx >= 0;
        // 在线编辑禁用原因（只读/回收站/过大），禁用时明示，不让用户猜
        const editDisabledReason =
          preview.kind !== "text"
            ? ""
            : !preview.file.canWrite
              ? "只读权限，不能在线编辑，只能查看和下载。"
              : preview.file.trashedAt
                ? "文件在回收站里，恢复后才能在线编辑。"
                : preview.file.size > EDIT_MAX_BYTES
                  ? `文件 ${formatSize(preview.file.size)} 超过在线编辑上限 2 MiB，请下载修改后再上传。`
                  : preview.totalChars > EDIT_MAX_CHARS
                    ? `共 ${preview.totalChars} 字符，超过在线编辑上限 ${EDIT_MAX_CHARS} 字符，请下载修改后再上传。`
                    : "";
        const progressBar = (label: string) => (
          <div className="my-auto py-8">
            <p className="text-center text-[var(--dim)]">
              {label}
              {pct !== null ? ` ${pct}%（${progressText}）` : ""}
            </p>
            <div
              className="mx-auto mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]"
              role="progressbar"
              aria-label={label}
              aria-valuenow={pct ?? undefined}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full bg-[var(--accent)] transition-[width] ${pct === null ? "w-1/3 animate-pulse" : ""}`}
                style={pct === null ? undefined : { width: `${pct}%` }}
              />
            </div>
            <div className="mt-4 text-center">
              <button
                type="button"
                aria-label="取消预览加载"
                className="px-4 py-2 rounded-full border border-[var(--border)] text-[var(--dim)]"
                onClick={cancelPreviewLoad}
              >
                取消加载
              </button>
            </div>
          </div>
        );
        // 图片：全屏黑底灯箱（菜菜的预览模式），不进下面的卡片弹窗。
        if (preview.kind === "image") {
          const zoomed = previewZoom.scale > 1;
          const chromeClass = previewChrome
            ? "opacity-100"
            : "pointer-events-none opacity-0";
          return (
            <div
              className="fixed inset-0 z-50 bg-black"
              role="dialog"
              aria-modal="true"
              aria-label={`预览 ${preview.file.name}`}
            >
              {/* 图片区铺满全屏：点图片周围空白关闭、左右滑切张、下滑关闭；
                  放大后改为拖动平移，不切张也不关闭 */}
              <div
                className="absolute inset-0 flex touch-none items-center justify-center overflow-hidden"
                onClick={(e) => {
                  if (e.target === e.currentTarget) closePreview();
                }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  previewTouchRef.current = t ? { x: t.clientX, y: t.clientY } : null;
                }}
                onTouchEnd={(e) => {
                  const start = previewTouchRef.current;
                  previewTouchRef.current = null;
                  const t = e.changedTouches[0];
                  if (!start || !t || zoomed) return;
                  const dx = t.clientX - start.x;
                  const dy = t.clientY - start.y;
                  if (showGalleryNav && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                    stepPreview(dx < 0 ? 1 : -1);
                  } else if (dy >= 90 && dy > Math.abs(dx) * 1.5) {
                    closePreview();
                  }
                }}
              >
                {preview.loading && !preview.thumbUrl && (
                  <div className="px-6 text-center">
                    <p className="text-white/85">
                      {preview.progressLabel}
                      {pct !== null ? ` ${pct}%（${progressText}）` : ""}
                    </p>
                    <div
                      className="mx-auto mt-3 h-1.5 w-56 max-w-[70vw] overflow-hidden rounded-full bg-white/20"
                      role="progressbar"
                      aria-label={preview.progressLabel}
                      aria-valuenow={pct ?? undefined}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`h-full rounded-full bg-white transition-[width] ${pct === null ? "w-1/3 animate-pulse" : ""}`}
                        style={pct === null ? undefined : { width: `${pct}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      aria-label="取消预览加载"
                      className="mt-5 rounded-full bg-white/12 px-5 py-2 text-sm text-white backdrop-blur"
                      onClick={cancelPreviewLoad}
                    >
                      取消加载
                    </button>
                  </div>
                )}
                {!preview.loading && preview.cancelled && (
                  <div className="px-6 text-center">
                    <p className="text-white/85">已取消加载。</p>
                    <button
                      type="button"
                      aria-label="重试预览加载"
                      className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-medium text-black"
                      onClick={() => void openPreview(preview.file, preview.gallery)}
                    >
                      重试加载
                    </button>
                  </div>
                )}
                {!preview.loading && !preview.cancelled && preview.error && (
                  <div className="px-6 text-center">
                    <p className="text-white/90">{preview.error}</p>
                    <button
                      type="button"
                      aria-label="重试预览加载"
                      className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-medium text-black"
                      onClick={() => void openPreview(preview.file, preview.gallery)}
                    >
                      重试加载
                    </button>
                  </div>
                )}
                {!preview.cancelled && !preview.error && (preview.url || preview.thumbUrl) && (
                  <>
                    <img
                      src={preview.url || preview.thumbUrl}
                      alt={preview.file.name}
                      draggable={false}
                      fetchPriority="high"
                      decoding="async"
                      className={`block max-h-full max-w-full object-contain select-none ${zoomed ? "cursor-grab active:cursor-grabbing" : ""}`}
                      style={{
                        transform: `translate(${previewZoom.x}px, ${previewZoom.y}px) scale(${previewZoom.scale})`,
                        transition: previewPanRef.current ? "none" : "transform 200ms ease-out",
                      }}
                      onClick={() => {
                        // 刚拖动平移完的那次 click 不算点按
                        if (previewPannedRef.current) {
                          previewPannedRef.current = false;
                          return;
                        }
                        if (previewTapTimerRef.current !== null) {
                          // 第二下（双击/双点）：放大 <-> 还原
                          window.clearTimeout(previewTapTimerRef.current);
                          previewTapTimerRef.current = null;
                          setPreviewZoom((z) =>
                            z.scale > 1 ? { scale: 1, x: 0, y: 0 } : { scale: 2.5, x: 0, y: 0 },
                          );
                          return;
                        }
                        // 单击先等双击窗口，过后才显隐工具栏
                        previewTapTimerRef.current = window.setTimeout(() => {
                          previewTapTimerRef.current = null;
                          setPreviewChrome((c) => !c);
                        }, 260);
                      }}
                      onPointerDown={(e) => {
                        if (!zoomed) return;
                        previewPanRef.current = {
                          startX: e.clientX,
                          startY: e.clientY,
                          baseX: previewZoom.x,
                          baseY: previewZoom.y,
                          moved: false,
                        };
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        const pan = previewPanRef.current;
                        if (!pan) return;
                        const dx = e.clientX - pan.startX;
                        const dy = e.clientY - pan.startY;
                        if (Math.abs(dx) + Math.abs(dy) > 4) pan.moved = true;
                        const maxX = (window.innerWidth * (previewZoom.scale - 1)) / 2;
                        const maxY = (window.innerHeight * (previewZoom.scale - 1)) / 2;
                        setPreviewZoom((z) => ({
                          ...z,
                          x: Math.max(-maxX, Math.min(maxX, pan.baseX + dx)),
                          y: Math.max(-maxY, Math.min(maxY, pan.baseY + dy)),
                        }));
                      }}
                      onPointerUp={() => {
                        if (previewPanRef.current?.moved) previewPannedRef.current = true;
                        previewPanRef.current = null;
                      }}
                      onPointerCancel={() => {
                        previewPanRef.current = null;
                      }}
                    />
                    {preview.loading && (
                      <span className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-3 py-1 text-xs text-white font-mono-num">
                        正在加载原图{pct !== null ? ` ${pct}%` : "…"}
                      </span>
                    )}
                  </>
                )}
              </div>

              {/* 顶部工具栏：文件名/大小/计数 + 下载/关闭，点图片显隐 */}
              <div
                className={`absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent px-4 pb-8 pt-safe transition-opacity duration-200 ${chromeClass}`}
              >
                <div className="flex items-start gap-2 pt-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-medium text-white">
                      <NameText name={preview.file.name} />
                    </h2>
                    <p className="text-xs text-white/70 font-mono-num">
                      {formatSize(preview.file.size)}
                      {showGalleryNav ? ` · 第 ${galleryIdx + 1} / ${galleryTotal} 张` : ""}
                    </p>
                    {preview.file.note && (
                      <p className="mt-0.5 truncate text-xs text-white/70" title={preview.file.note}>
                        备注：{preview.file.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="下载预览文件"
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur"
                    onClick={() => startDownloadSingle(preview.file)}
                  >
                    <Icon d={PATHS.download} />
                  </button>
                  <button
                    type="button"
                    aria-label="关闭预览"
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur"
                    onClick={closePreview}
                  >
                    <Icon d={PATHS.close} />
                  </button>
                </div>
              </div>

              {showGalleryNav && (
                <>
                  {/* 桌面两侧箭头 */}
                  <button
                    type="button"
                    aria-label="灯箱上一张"
                    disabled={galleryIdx <= 0}
                    className={`absolute left-3 top-1/2 hidden min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur transition-opacity duration-200 disabled:opacity-30 md:flex ${chromeClass}`}
                    onClick={() => stepPreview(-1)}
                  >
                    <Icon d={PATHS.chevronLeft} size={22} />
                  </button>
                  <button
                    type="button"
                    aria-label="灯箱下一张"
                    disabled={galleryIdx >= galleryTotal - 1}
                    className={`absolute right-3 top-1/2 hidden min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur transition-opacity duration-200 disabled:opacity-30 md:flex ${chromeClass}`}
                    onClick={() => stepPreview(1)}
                  >
                    <Icon d={PATHS.chevronRight} size={22} />
                  </button>
                </>
              )}
            </div>
          );
        }
        // 视频：全屏黑底灯箱（与图片一致），不进下面的卡片弹窗。
        if (preview.kind === "video") {
          return (
            <div
              className="fixed inset-0 z-50 bg-black"
              role="dialog"
              aria-modal="true"
              aria-label={`预览 ${preview.file.name}`}
            >
              {!preview.loading && preview.cancelled && (
                <div className="flex h-full items-center justify-center px-6 text-center">
                  <div>
                    <p className="text-white/85">已取消加载。</p>
                    <button
                      type="button"
                      aria-label="重试预览加载"
                      className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-medium text-black"
                      onClick={() => void openPreview(preview.file, preview.gallery)}
                    >
                      重试加载
                    </button>
                  </div>
                </div>
              )}
              {!preview.loading && !preview.cancelled && preview.error && (
                <div className="flex h-full items-center justify-center px-6 text-center">
                  <div>
                    <p className="text-white/90">{preview.error}</p>
                    <button
                      type="button"
                      aria-label="重试预览加载"
                      className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-medium text-black"
                      onClick={() => void openPreview(preview.file, preview.gallery)}
                    >
                      重试加载
                    </button>
                  </div>
                </div>
              )}
              {!preview.cancelled &&
                !preview.error &&
                (preview.loading || preview.url) && (
                  <VideoPreviewPlayer
                    name={preview.file.name}
                    url={preview.loading ? "" : preview.url}
                    bufferPct={pct}
                    bufferText={
                      pct !== null
                        ? `已缓冲 ${pct}%（${progressText}）`
                        : "正在缓冲…"
                    }
                    onCancel={cancelPreviewLoad}
                    onSwipe={(dir) => stepPreview(dir)}
                    onSwipeDown={closePreview}
                  />
                )}

              {/* 顶部工具栏：文件名/大小/计数 + 下载/关闭（与图片灯箱一致） */}
              <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent px-4 pb-8 pt-safe">
                <div className="flex items-start gap-2 pt-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-medium text-white">
                      <NameText name={preview.file.name} />
                    </h2>
                    <p className="text-xs text-white/70 font-mono-num">
                      {formatSize(preview.file.size)}
                      {showGalleryNav ? ` · 第 ${galleryIdx + 1} / ${galleryTotal} 个` : ""}
                    </p>
                    {preview.file.note && (
                      <p className="mt-0.5 truncate text-xs text-white/70" title={preview.file.note}>
                        备注：{preview.file.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="下载预览文件"
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur"
                    onClick={() => startDownloadSingle(preview.file)}
                  >
                    <Icon d={PATHS.download} />
                  </button>
                  <button
                    type="button"
                    aria-label="关闭预览"
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur"
                    onClick={closePreview}
                  >
                    <Icon d={PATHS.close} />
                  </button>
                </div>
              </div>

              {showGalleryNav && (
                <>
                  {/* 桌面两侧箭头（底部不放上一个/下一个翻页，与图片灯箱一致） */}
                  <button
                    type="button"
                    aria-label="灯箱上一个视频"
                    disabled={galleryIdx <= 0}
                    className="absolute left-3 top-1/2 hidden min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur disabled:opacity-30 md:flex"
                    onClick={() => stepPreview(-1)}
                  >
                    <Icon d={PATHS.chevronLeft} size={22} />
                  </button>
                  <button
                    type="button"
                    aria-label="灯箱下一个视频"
                    disabled={galleryIdx >= galleryTotal - 1}
                    className="absolute right-3 top-1/2 hidden min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur disabled:opacity-30 md:flex"
                    onClick={() => stepPreview(1)}
                  >
                    <Icon d={PATHS.chevronRight} size={22} />
                  </button>
                </>
              )}
            </div>
          );
        }
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-3 py-4 sm:py-6 bg-black/60"
          role="dialog"
          aria-modal="true"
          aria-label={`预览 ${preview.file.name}`}
        >
          {/* 文本/PDF/音频/其他类型走卡片弹窗；图片/视频已在上方走全屏灯箱。
              音频卡片拉到和底层页面内容同宽（max-w-[1000px]），播放器不挤。 */}
          <div className={`max-h-full w-full ${preview.kind === "audio" ? "max-w-[1000px]" : "max-w-3xl"} flex flex-col rounded-[28px] bg-[var(--surface)] shadow-2xl overflow-hidden`}>
            <div className="flex shrink-0 items-start gap-2 px-4 py-3 border-b border-[var(--border)]">
              <div className="flex-1 min-w-0">
                <h2 className="min-w-0 flex-1 font-medium"><NameText name={preview.file.name} /></h2>
                <p className="text-xs text-[var(--dim)] font-mono-num">
                  {formatSize(preview.file.size)}
                  {preview.kind === "text" && preview.encoding ? ` · 识别编码 ${preview.encoding} · 共 ${preview.totalChars} 字符` : ""}
                </p>
                {preview.file.note && (
                  <p className="mt-0.5 truncate text-xs text-[var(--dim)]" title={preview.file.note}>
                    备注：{preview.file.note}
                  </p>
                )}
              </div>
              <button type="button" aria-label="下载预览文件" className={iconBtnClass} onClick={() => startDownloadSingle(preview.file)}>
                <Icon d={PATHS.download} />
              </button>
              <button type="button" aria-label="关闭预览" className={iconBtnClass} onClick={closePreview}>
                <Icon d={PATHS.close} />
              </button>
            </div>
            <div className="overflow-y-auto px-4 py-4">
              {/* 音频不走通用加载条：单条进度（蓝已播放/灰已缓冲）
                  自绘播放器，拼完 url 就绪后自动播放。 */}
              {preview.loading && preview.kind !== "audio" && progressBar(preview.progressLabel)}
              {preview.kind === "audio" &&
                !preview.cancelled &&
                !preview.error &&
                (preview.loading || preview.url) && (
                  <AudioPreviewPlayer
                    name={preview.file.name}
                    url={preview.loading ? "" : preview.url}
                    bufferPct={pct}
                    bufferText={
                      pct !== null
                        ? `已缓冲 ${pct}%（${progressText}）`
                        : "正在缓冲…"
                    }
                    onCancel={cancelPreviewLoad}
                  />
                )}
              {!preview.loading && preview.cancelled && (
                <div className="my-auto py-10 text-center">
                  <p className="text-[var(--dim)]">已取消加载。</p>
                  <button type="button" aria-label="重试预览加载" className={`${primaryBtnClass} mt-4`} onClick={() => void openPreview(preview.file, preview.gallery)}>
                    重试加载
                  </button>
                </div>
              )}
              {!preview.loading && !preview.cancelled && preview.error && (
                <div className="my-auto py-10 text-center">
                  <p className="text-[var(--danger)]">{preview.error}</p>
                  <button type="button" aria-label="重试预览加载" className={`${primaryBtnClass} mt-4`} onClick={() => void openPreview(preview.file, preview.gallery)}>
                    重试加载
                  </button>
                </div>
              )}
              {!preview.loading && !preview.cancelled && !preview.error && preview.kind === "text" && !preview.editing && (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-label="在线编辑文本"
                      disabled={editDisabledReason !== "" || preview.loadingMore}
                      title={editDisabledReason || undefined}
                      className={`${primaryBtnClass} disabled:opacity-45`}
                      onClick={() => void startEditText()}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Icon d={PATHS.rename} size={16} /> 在线编辑
                      </span>
                    </button>
                    {editDisabledReason && (
                      <span className="text-xs text-[var(--dim)]">{editDisabledReason}</span>
                    )}
                  </div>
                  <pre className="whitespace-pre-wrap break-words text-[15px] leading-relaxed font-sans">{preview.text}</pre>
                  {preview.loadingMore
                    ? progressBar(preview.progressLabel)
                    : preview.nextOffset !== null && (
                        <button type="button" aria-label="加载更多文本" className={`${primaryBtnClass} mt-4 w-full`} onClick={() => void loadMoreText()}>
                          加载更多（已显示 {preview.text.length} / {preview.totalChars} 字符）
                        </button>
                      )}
                </>
              )}
              {!preview.loading && !preview.cancelled && !preview.error && preview.kind === "text" && preview.editing && (
                <div>
                  <p className="mb-2 text-xs text-[var(--dim)]">
                    {preview.encoding.includes("BOM")
                      ? `识别编码 ${preview.encoding}，保存时保留 BOM。`
                      : preview.encoding && preview.encoding !== "UTF-8"
                        ? `识别编码 ${preview.encoding}，保存后将转为 UTF-8。`
                        : `识别编码 ${preview.encoding || "UTF-8"}。`}
                    {preview.draft !== preview.text ? " 有未保存修改。" : ""}
                  </p>
                  <textarea
                    {...FIELDS.saveTextFile.text}
                    aria-label={`编辑 ${preview.file.name}`}
                    value={preview.draft}
                    rows={18}
                    disabled={preview.saving}
                    onChange={(e) =>
                      setPreview((prev) =>
                        prev ? { ...prev, draft: e.target.value, confirmDiscard: false } : prev,
                      )
                    }
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[15px] leading-relaxed outline-none focus:border-[var(--accent)] disabled:opacity-60"
                  />
                  <p className="mt-1 text-xs text-[var(--dim)] font-mono-num">
                    {preview.draft.length} / {EDIT_MAX_CHARS} 字符
                  </p>
                  {preview.editError && (
                    <div className="mt-2 rounded-lg bg-[var(--danger)]/10 px-3 py-2 text-sm text-[var(--danger)]">
                      {preview.editError}
                      {preview.editError.includes("保存冲突") && (
                        <button
                          type="button"
                          aria-label="放弃草稿并重新加载最新内容"
                          className="ml-2 underline font-medium"
                          onClick={() => void openPreview(preview.file, preview.gallery)}
                        >
                          放弃草稿，重新加载最新内容
                        </button>
                      )}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-label="保存编辑"
                      disabled={preview.saving || preview.draft === preview.text}
                      className={`${primaryBtnClass} disabled:opacity-45`}
                      onClick={() => void saveEditText()}
                    >
                      {preview.saving ? "保存中…" : "保存"}
                    </button>
                    <button
                      type="button"
                      aria-label={preview.confirmDiscard ? "确认放弃修改" : "取消编辑"}
                      disabled={preview.saving}
                      className="px-4 py-2 rounded-full border border-[var(--border)] text-[var(--dim)] disabled:opacity-45"
                      onClick={() => {
                        if (preview.draft !== preview.text && !preview.confirmDiscard) {
                          setPreview({ ...preview, confirmDiscard: true });
                          return;
                        }
                        setPreview({ ...preview, editing: false, draft: "", editError: "", confirmDiscard: false });
                      }}
                    >
                      {preview.confirmDiscard ? "有未保存修改，确认放弃？" : "取消编辑"}
                    </button>
                  </div>
                </div>
              )}
              {!preview.loading && !preview.cancelled && !preview.error && preview.kind === "pdf" && preview.url && (
                <PdfViewer
                  src={preview.url}
                  ariaLabel={preview.file.name}
                  labels={{
                    loading: "正在加载 PDF…",
                    loadError: "PDF 加载失败，请下载后查看。",
                    pageError: "这一页渲染失败。",
                    previousPage: "上一页",
                    nextPage: "下一页",
                    pageIndicator: (p, total) => `第 ${p} / ${total} 页`,
                    navigationAriaLabel: "PDF 翻页",
                    pageAriaLabel: (p, total) => `PDF 第 ${p} 页，共 ${total} 页`,
                  }}
                />
              )}
              {!preview.loading && !preview.cancelled && !preview.error && preview.kind === "other" && (
                <div className="text-center py-10">
                  <p className="text-[var(--dim)]">这个类型不支持内嵌预览（支持文本、图片、PDF、音频、视频）。</p>
                  <button type="button" aria-label="下载该文件" className={`${primaryBtnClass} mt-4`} onClick={() => startDownloadSingle(preview.file)}>
                    下载文件
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
