# Changelog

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
