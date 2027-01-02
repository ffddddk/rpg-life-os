# Changelog

## [1.6.1] - 2027-01-02
### Added & Changed
- **APK 随版本同步上传与一键直链下载**：
  - 调整 `.gitignore`，放行固定文件名 `dist-apk/LifeRPG-latest-debug.apk`（及 `LifeRPG-latest-release.apk`），同时继续忽略历史版本归档 `dist-apk/LifeRPG-v*.apk`，兼顾一键直链下载与仓库体积控制。
  - 更新 `scripts/build-apk.ps1`：打包完成后同步更新 `dist-apk/LifeRPG-latest-<Variant>.apk` 并输出 APK 文件的 `SHA-256` 校验值。
  - 新增仓库根目录 `README.md`，顶部提供 **Gitee 与 GitHub 双端直链下载入口**、当前版本信息、APK SHA-256 与覆盖安装保留数据说明。
  - 更新 `AGENTS.md` 第二、三条固定规范：每次更新须先打包生成最新 APK、同步更新 `README.md` 下载信息，再连同 `dist-apk/LifeRPG-latest-debug.apk` 一起提交并同时推送至 Gitee 与 GitHub。
- **版本号同步**：`package.json` 与 `SettingsModal.tsx` 更新为 `1.6.1`，`android/app/build.gradle` 递增为 `versionCode 14` / `versionName "1.6.1"`（不改动 `SaveData`、`applicationId`、`STORAGE_KEY` 与签名证书，真机覆盖安装不丢存档）。

## [1.6.0] - 2027-01-02
### Added & Improved
- **全尺寸屏幕自适应与方向旋转适配**：
  - **Android 原生解除竖屏锁定与无重启旋转**：`AndroidManifest.xml` 中 `MainActivity` 从 `screenOrientation="portrait"` 升级为 `screenOrientation="fullUser"`（跟随系统自动旋转，支持竖屏、横屏、折叠屏、平板及分屏），并在 `MainActivity` 与 `EduImportActivity` 的 `configChanges` 补充 `density`，旋转屏幕不重启 Activity、不丢失状态。
  - **四边安全区与动态视口高度**：`src/index.css` 补充 `--safe-left` / `--safe-right`（适配横屏挖孔屏/刘海屏安全边距）及 `100dvh` 动态高度，新增极窄屏（`<= 359px`）与大屏流式字号缩放。
  - **响应式断点引擎与实时视口 Hook**：新增 `src/domain/responsive.ts`（`computeViewportLayout`）与 `src/utils/useViewport.ts`（监听 `resize`、`orientationchange`、`visualViewport`），并新增 `tests/responsive.test.ts` 覆盖小屏、标准竖屏、横屏手机、平板与大屏 5 类场景。
  - **自适应导航壳层（底部栏 ↔ 左侧导航栏）**：重构 `App.tsx` 与 `BottomNav.tsx`——竖屏手机保留底部导航栏；横屏手机自动切换为左侧 `72px` 紧凑导航轨以释放宝贵纵向高度；大屏平板/桌面端展开为 `188px` 侧边栏，悬浮 `+` 按钮与 `LootToast` 同步避让导航轨与四边安全区。
  - **全页面与弹窗多尺寸/横屏重构**：
    - `HomeSchedulePage`：横屏及宽屏下当日视图自动切换双栏（左侧状态/伙伴/传送门/待办，右侧时间轴）；当周课表通栏铺展。
    - `WeekScheduleView` 与 `DayTimelineView`：课表左轴宽度、单节行高、字体密度按屏宽与横竖屏动态调整，宽屏卡片额外展示任课教师，非节次日程自动双列排布。
    - `FocusPage`：横屏/宽屏切换双栏桌面番茄钟布局，矮横屏自动收紧倒计时环尺寸防止纵向裁切。
    - `QuestsPage` / `HeroPage` / `ShopPage` / `RadarChart`：任务列表、属性雷达与热力图、三系技能树、装备背包、成就墙与营地装饰均支持多列自适应与 SVG 等比缩放。
    - `SettingsModal` / `QuickAddSheet` / `QuickImportModal` / `LevelUpModal` 与课程详情弹窗统一采用 `max-h-[90dvh]`、四边安全区与宽屏居中弹窗，横屏下完整可滚动不遮挡。
- **版本号同步**：`package.json` 与 `SettingsModal.tsx` 更新为 `1.6.0`，`android/app/build.gradle` 递增为 `versionCode 13` / `versionName "1.6.0"`（不改动 `SaveData`、`applicationId`、`STORAGE_KEY` 与签名证书，真机覆盖安装不丢存档）。

## [1.5.1] - 2026-12-31
### Fixed & Improved
- **Antigravity 传送门直达 Web 应用（`https://antigravity.google.com`）**：
  - 将默认传送门地址与 `normalizeUrl` 兜底地址从宣传落地页 `https://antigravity.google` 升级为官方 Web 应用直达地址 `https://antigravity.google.com`，点击后直接进入 Antigravity Web 工作台。
  - 存档 `CURRENT_SCHEMA_VERSION` 递增至 `3`（`src/domain/migrations.ts`）：新增幂等无损迁移 `upgradeAntigravityPortalUrl`，老版本升级后自动将默认 `https://antigravity.google` 升级为 `https://antigravity.google.com`，同时完整保留自定义子路径、其他传送门书签及全部用户存档数据；补充 `tests/migrations.test.ts` v2 → v3 迁移回归测试。
- **修复进入反重力后切后台再切回自动刷新/退回的问题**：
  - 新增原生 Capacitor 插件 `PortalBrowserPlugin.java`（并在 `MainActivity.java` 注册、`android/app/build.gradle` 引入 `androidx.browser:browser:1.8.0`），直接由当前 `Activity` 启动 Chrome Custom Tabs，彻底绕开 `@capacitor/browser` 透明中转页 `BrowserControllerActivity`（`singleTask` + `onResume` 自动 `finish()`）导致的切后台返回被退回或重新加载问题。
  - 优先选用已安装的 Chrome Custom Tabs（支持完整 Google 账号登录态与高稳定性会话保持），启用地址栏滚动自动隐藏与明暗主题同步，并在 `AndroidManifest.xml` 补充 `<queries>` 发现声明。
  - 将 `MainActivity` 启动模式从 `singleTask` 调整为 `singleTop` 并启用 `android:alwaysRetainTaskState="true"`，无论从最近任务切换还是点击桌面图标切回，均保留 Antigravity 页面现场不清空栈、不刷新退回。
- **版本号同步**：`package.json` 与 `SettingsModal.tsx` 更新为 `1.5.1`，`android/app/build.gradle` 递增为 `versionCode 12` / `versionName "1.5.1"`（保持 `applicationId`、`STORAGE_KEY` 与签名证书不变，真机覆盖安装不丢存档）。

## [1.5.0] - 2026-12-30
### Changed & Added
- **全新网格化每周课表视图（WakeUp 课程表风格）**：
  - 新增 `src/domain/weekTimetable.ts` 课表网格排布与配色引擎，支持将双节/多节预设（如 `1-2节 08:00–09:40`）自动拆分为单节坐标行（`1: 08:00–08:45`、`2: 08:55–09:40` 等），精准映射 `periodRange` 或按时钟区间对齐无节次日程，并保留非课表时段日程（如午间/清晨安排）至底部独立列表避免遗漏。
  - 重构 `WeekScheduleView.tsx` 为 7 列星期 × 左侧单节次时间轴的通栏网格视图：顶部展示「第 X 周 周X + YYYY/MM/DD」与周次切换控件；表头左侧竖排显示月份（如 `12 / 月`），7 天日期列高亮当日深色胶囊角标；课程/日程以圆角纯色卡片跨节次展示，居中显示课程名称与 `@教室`，同名课程自动分配统一高辨识度配色，不同课程自动避让撞色。
  - 支持时间冲突课程同列自动并排分列与冲突提示标记；点击任意课程卡片弹出详情面板（含时间、节次、教室、教师、周次及冲突信息，当日支持一键打卡/取消打卡、开启番茄专注与跳转当日时间轴），点击日期表头可切换聚焦日期或直达当日时间轴。
- **测试与版本号同步**：新增 `tests/weekTimetable.test.ts`（6 项单节拆分、时段映射、同名同色、冲突分列与非节次兜底测试）；`package.json` 与 `SettingsModal.tsx` 更新为 `1.5.0`，`android/app/build.gradle` 递增为 `versionCode 11` / `versionName "1.5.0"`（不改动 `SaveData` 结构、`applicationId`、`STORAGE_KEY` 与签名证书，真机覆盖安装不丢存档）。

## [1.4.0] - 2026-12-30
### Added
- **课表导入检测去重与一键去重**：
  - 新增 `src/domain/scheduleAudit.ts` 调度审计引擎：`findDuplicateQuestGroups`、`deduplicateQuests`、`deduplicateImportDrafts`。
  - 导入预览 `markDuplicates` 升级为同时检测「与已有课表重复」及「本批导入内部同时间重复」；预览顶部提供 **「一键去重」** 按钮，一键移除所有同时间完全重复条目（仍保留不同周次段如 `1-8周` 与 `11-18周` 为独立排课）。
  - 首页日程（`HomeSchedulePage`）新增已存课表重复项检测与 **「一键去重」** 入口（`useGameStore.deduplicateSavedQuests`），合并时自动保留连胜最高、完成状态与子任务最完整的记录并补齐缺失教室/教师/备注信息，不销毁用户进度。
- **全链路时间冲突提醒**：
  - 导入预览（`QuickImportModal`）实时检测待导入项目与已有课表或本批其他课程的时间重叠（考虑星期、日期及 `activeWeeks` 周次重叠），顶部提示冲突数量并在卡片上标红展示具体冲突课程与时段。
  - 当日时间轴（`DayTimelineView`）与当周课表（`WeekScheduleView`）新增时间冲突提示条与「冲突」标记；当日时间轴重叠卡片支持自动并排分列展示（`layoutDayTimelineColumns`），避免互相遮挡。
  - 手动新增任务/日程弹窗（`QuickAddSheet`）新增实时时间冲突检测提醒（`findConflictsForCandidate`）。

### Improved
- **优化多门课虚线单元格与局部截图识别**：
  - 优化 `timetableGrid.ts` 的 `splitCellByDashedDividers`：放宽抗锯齿浅灰阈值（`< 222`）并结合虚线段数（`>= 4` 段）与横向跨度检测，精准切分宽列多教师单元格中居中的 1px 细虚线（如 `自动化专业导论` 与 `人工智能基础及应用`）。
  - 增强 `splitBlockTextByDashes`：即使 Tesseract 漏识虚线，也能依据多个周次行（如 `1-8(周)` 与 `11-18(周)`）自动拆分为独立课程块。
  - 新增 `recognizeSingleCellCourseCardsFromCanvas` 与 `parseMultiCourseCardText`：上传单格/局部课表截图（无完整外框）时自动按虚线分块并 2.5 倍放大识别，解析完整课程名、教师、周次与教室，并在预览卡片支持快捷补选星期与节次；同步修复自由文本模式把独立周次行误认成任务的问题。
- **测试与版本号同步**：新增 `tests/scheduleAudit.test.ts` 并补充宽列虚线多课单元格回归用例；`package.json` 与 `SettingsModal.tsx` 更新为 `1.4.0`，`android/app/build.gradle` 递增为 `versionCode 10` / `versionName "1.4.0"`（保持 `applicationId`、`STORAGE_KEY` 与签名证书不变，覆盖安装不丢存档）。

## [1.3.4] - 2026-12-30
### Fixed
- **修复课表识别将教室/地点单独识别成课程的问题**：
  - 在 `src/domain/academic.ts` 新增统一的教室识别、清洗与行内拆分工具（`isLocationLine`、`cleanLocationLine`、`extractInlineLocation`），覆盖校区前缀（如 `新校区A座401`）、常见 OCR 误识（如 `C坐311` / `C座3ll`）、`教一105`/`1号楼302`/`A1-302`/`B-203`、户外场馆（`田径场`/`体育馆`）、括号注释（`B座107(多媒体)`）、多教室分隔（`C座311/312`）与 `教室：` / `@` 前缀，同时避免误伤《建筑楼宇自动化》《实验室安全教育》等真实课程名。
  - 修复 `src/domain/timetableGrid.ts` 原先地点正则过窄且仅匹配首个地点行，导致单独教室块、带校区前缀或括号注释的教室以及行内拼接教室漏入课程标题的问题。
  - 修复 `src/domain/eduImport.ts` 在教室排在课程名前或跨课切分时将教室误作课程名的问题。
  - 修复 `src/domain/importer.ts`（自由文本 OCR 兜底）会生成教室名称任务条目的问题。
- **测试与版本号同步**：补充单独教室块、校区前缀、OCR 误识、括号注释、行内拼接及教务表格跨课教室回归用例；`package.json` 与 `SettingsModal.tsx` 更新为 `1.3.4`，`android/app/build.gradle` 递增为 `versionCode 9` / `versionName "1.3.4"`（保持 `applicationId`、`STORAGE_KEY` 与签名证书不变，覆盖安装不丢存档）。

## [1.3.3] - 2026-12-30
### Fixed
- **修复课表识别将教师误认成课程的问题**：
  - 在 `src/domain/academic.ts` 新增统一的教师行识别与清洗工具（`isTeacherLine`、`isBareTeacherNameLine`、`cleanTeacherNames`、`extractInlineTeacher`），支持带职称括号（含常见 OCR 误识如 `l副教投]`）、无括号职称（`徐富新 教授` / `张教授`）、`教师：` 前缀、逗号分隔多教师姓名及行内拼接教师片段；保留单姓称谓（如 `张教授` / `刘老师`），且避免误伤《教师职业道德与法规》《大学物理实验》等真实课程名。
  - 修复 `src/domain/timetableGrid.ts` 原先只匹配首条教师行（导致换行后的教师列表混入课程标题）、无法过滤单独教师块以及无周次行时漏识教师的问题。
  - 修复 `src/domain/eduImport.ts` 未能识别 `姓名[职称]` 导致教师排在课程名前或跨课切分时被误作课程名的问题。
  - 修复 `src/domain/importer.ts`（自由文本 OCR 兜底）会生成教师名称任务条目的问题。
- **测试与版本号同步**：补充多行教师、OCR 误识职称、教师单独成块、行内拼接、教师排在课名前等回归用例；`package.json` 与 `SettingsModal.tsx` 更新为 `1.3.3`，`android/app/build.gradle` 递增为 `versionCode 8` / `versionName "1.3.3"`（保持 `applicationId`、`STORAGE_KEY` 与签名证书不变，覆盖安装不丢存档）。

## [1.3.2] - 2026-12-30
### Added & Changed
- **新增固定规范（`AGENTS.md` 第五条）**：明确每次更新与打包必须确保覆盖安装不销毁用户已有数据（设置、课表、日程、打卡、连胜、金币、属性、背包与成就等），固化 4 项强制核查要求：保持 `applicationId`/`appId`、递增 `versionCode` 与签名证书 SHA-256 不变；保持 WebView 存储源与 `STORAGE_KEY`（`liferpg_console_save_v1`）不变；`SaveData` 结构变更必须递增 `CURRENT_SCHEMA_VERSION` 并编写幂等无损迁移；升级前需补充/运行迁移回归测试并校验 APK 签名指纹。
- **版本号同步**：`package.json` 与 `SettingsModal.tsx` 更新为 `1.3.2`，`android/app/build.gradle` 递增为 `versionCode 7` / `versionName "1.3.2"`。

## [1.3.1] - 2026-12-30
### Added & Changed
- **新增固定规范（`AGENTS.md` 第三条）**：明确每次更新完成后必须自动执行 `npm.cmd run apk:debug` 打包对应版本的 Android APK（归档至 `dist-apk/LifeRPG-v<version>-debug.apk`，不纳入 Git 追踪），若构建失败需如实汇报。
- **版本号同步**：`package.json` 与 `SettingsModal.tsx` 更新为 `1.3.1`，`android/app/build.gradle` 递增为 `versionCode 6` / `versionName "1.3.1"`。

## [1.3.0] - 2026-12-30
### Added
- **教务课表导入框架（参考 WakeUp 课程表架构）**：
  - 新增纯 TS 领域解析层 `src/domain/eduImport.ts` 与适配器注册表 `src/registries/eduAdapterRegistry.ts`，定义统一中间结构 `EduCourseEntry` / `EduParseResult` 并复用现有 `resolvePeriodTime`、`markDuplicates` 与 `applyMergeDraftsToQuests` 安全增量合并流程（保留打卡、连胜、子任务与备注）。
  - 内置通用 HTML 课表表格启发式解析器（零 DOM 依赖，支持 `rowspan`/`colspan`、单格多课、中英文星期表头、节次、周次范围、教师与教室），并兼容 WakeUp `DxParseBean` / `DxClassItem[]` JSON 与自定义脚本输出。
  - 支持可选的 **HTTPS 远程适配清单**热更新（`validateEduManifest` / `fetchEduManifestFromHttps`），严格限制清单仅允许 `https://` 地址，默认纯离线运行。
  - 新增 Android 原生 Capacitor 插件 `EduWebViewPlugin` 与独立浏览器页面 `EduImportActivity`（网址栏、PC/手机 UA 切换、加载进度条、系统栏 insets 适配、同源 `iframe` 脚本提取、退出自动清理 Cookie/缓存/表单历史；SSL 证书异常改为弹窗由用户显式确认）。
  - `QuickImportModal` 新增「教务导入」标签，支持学校预设、网址记忆、适配器选择、电脑版 UA 开关、粘贴网页 HTML/JSON 兜底及远程 HTTPS 清单管理。
- **校园内网 HTTP 兼容配置**：新增 `android/app/src/main/res/xml/network_security_config.xml` 并在 `AndroidManifest.xml` 中挂载，允许教务内置浏览器访问仅支持 `http://` 的校内教务门户（保留系统 CA 校验；远程适配清单仍强制要求 `https://`，主 WebView 保持 `allowMixedContent: false`）。
- **测试与存档迁移**：存档 `CURRENT_SCHEMA_VERSION` 升至 `2`（幂等补齐 `preferences.eduImport` 并过滤非 HTTPS 的 `manifestUrl`）；新增 `tests/eduImport.test.ts` 与 v1→v2 迁移测试用例。

### Changed
- **版本号同步**：`package.json` 与 `SettingsModal.tsx` 更新为 `1.3.0`，`android/app/build.gradle` 递增为 `versionCode 5` / `versionName "1.3.0"`。

## [1.2.1] - 2026-12-30
### Added & Changed
- **项目固定开发规范（`AGENTS.md`）**：新增仓库根目录规范文件，明确两条强制要求：
  1. 任何修改都必须按语义化版本同步更新 `package.json`、`android/app/build.gradle`（`versionCode` / `versionName`）、`src/components/SettingsModal.tsx`（诊断日志版本号）与 `docs/CHANGELOG.md`（写清更新内容），并在提交信息中携带版本号；
  2. 每次更新版本并提交后，立刻同时推送至 Gitee（`gitee`）和 GitHub（`origin`），禁止静默跳过失败远端或未经授权强制推送。
- **版本号同步**：`package.json` 与 `SettingsModal.tsx` 更新为 `1.2.1`，`android/app/build.gradle` 递增为 `versionCode 4` / `versionName "1.2.1"`。

## [1.2.0] - 2026-12-29
### Added & Improved
- **学期第一周与周次计算**：在「设置 → 课表学期」支持选择开学第 1 周起始日（自动对齐周一）与总周数，首页、日时间轴、周课表自动显示当前「第 X 周」，并支持在周视图中翻看上一周/下一周/返回本周，按课程 `activeWeeks` 精确筛选当周实际有课的日程。
- **自定义课程节次时间**：内置 3 套高校常用双节预设（含 `1-2节 08:00–09:40`），支持逐节修改时间、增删节次，并可一键「同步更新已导入课程时间（保留原记录）」。
- **表格课表精准网格 OCR**：新增 `timetableGrid.ts` 引擎，自动检测教务课表细边框（兼容省略顶/右外框的截图）、识别星期表头（兼容周日/周一开头）、识别左侧节次栏、按单元格内虚线分隔拆分多门课、跳过空白格加速、使用单个复用 Tesseract Worker 逐格识别，并自动提取周次（`3-12周`、`8,12周`、`17周`、`3-9,11-18周`、`单/双周`）、教师与教室，按预设节次映射上课时间。
- **同课不同周次去重优化**：去重与合并逻辑支持 `activeWeeks`，同时间段不同周次段（如 `3-10周` 与 `11-18周`）自动保留为独立排课记录，互不冲突。

## [1.1.0] - 2026-12-29
### Added & Improved
- **课表拍照导入**：魔法抄录台新增独立的「拍照导入」（`capture="environment"`）与「相册选图」双入口；Android 11+ 补充 `<queries>` `IMAGE_CAPTURE` 可见性与 `FileProvider` `external-files-path`，确保真机可直接调起系统相机拍照。
- **照片预处理与预览**：支持照片缩略图预览、90° 旋转、重新识别；超大手机照片自动等比缩放至 2000px 内防 WebView 内存溢出。
- **增量安全合并（保留原记录）**：重新导入课表时自动比对原记录（完全重复 / 同名课程），支持「跳过保留原样 / 更新信息（保留原打卡、连胜、子任务与备注）/ 另存新条目」；未提及的已有任务与课表始终保留。
- **升级覆盖保留存档**：保持 `applicationId`（`com.liferpg.console`）、调试签名证书与 `STORAGE_KEY`（`liferpg_console_save_v1`）完全不变，递增 `versionCode`（1 → 2）/ `versionName`（1.0 → 1.1），并在导入与切后台时立即刷写 `localStorage`。

## [1.0.0] - 2026-12-29
### Added
- **工程骨架**：React 18 + TypeScript + Vite + Tailwind v4 + Zustand + Capacitor 7 Android。
- **插件化注册表**：`navRegistry`、`homeWidgetRegistry`、`themeRegistry`、`importerRegistry`。
- **RPG 核心引擎**：等级曲线、六维属性、技能树、装备掉落、24 项成就、连胜加成与豁免券、番茄专注远征时间戳状态机、幽默/治愈/硬核系统三套文案语气。
- **首页日程交互**：默认显示当日时间安排，左滑切换当周时间安排（右滑返回），严格禁止通过滑动切换其他底部页面。
- **深度个性化设置**：3 套布局预设（经典手账 / 极简日程 / 仪表盘 HUD）、6 套主题色盘、三态明暗模式、4 种背景纹理、3 档圆角、3 档字号密度、首页模块开关与排序、底部栏标签与顺序自定义。
- **魔法抄录台（智能导入）**：课表截图端侧 OCR（`tesseract.js` + Canvas 对比度预处理）、`.ics` 日历、`.csv`/`.json` 及自由文本智能解析与批量预览去重。
- **Google Antigravity 传送门**：通过 `@capacitor/browser`（Chrome Custom Tabs）在 App 内快速打开 `https://antigravity.google`，支持自定义网址与书签。
- **诊断与备份**：全局 `ErrorBoundary`、诊断日志面板、版本化 JSON 导出/导入/系统分享。
- **一键脚本**：`scripts/build-apk.ps1` 自动构建、同步、编译、校验并归档 APK。
