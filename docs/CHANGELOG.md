# Changelog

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
