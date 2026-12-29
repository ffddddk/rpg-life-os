# Changelog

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
