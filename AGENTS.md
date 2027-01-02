# 项目固定开发规范（AGENTS.md）

本文件为 `rpg-life-os`（LifeRPG 人生控制台）项目的强制性固定规则，适用于本项目内的所有修改与任务。

## 一、任何修改都必须更新版本并写好更新内容

对本项目的**任何修改**（包括功能新增、Bug 修复、UI/样式调整、构建脚本或规范文档改动），在完成时都必须同步更新版本号并写清更新内容：

1. **版本号递增规范（语义化版本 `MAJOR.MINOR.PATCH`）**
   - 文档/规范调整、Bug 修复、小幅优化：`PATCH` + 1（例如 `1.2.0` → `1.2.1`）
   - 新增功能或较大交互改进：`MINOR` + 1，`PATCH` 归零（例如 `1.2.1` → `1.3.0`）
   - 破坏性更新或架构级重构：`MAJOR` + 1，`MINOR` / `PATCH` 归零（例如 `1.3.0` → `2.0.0`）

2. **必须同步更新以下 4 处文件**
   - `package.json`：更新 `"version": "x.y.z"`（`scripts/build-apk.ps1` 会自动读取此字段作为 APK 归档版本号）
   - `android/app/build.gradle`：`versionCode` 每次严格 +1（整数），`versionName "x.y.z"` 与 `package.json` 保持一致
     - 注意：保持 `applicationId "com.liferpg.console"`、`STORAGE_KEY`（`liferpg_console_save_v1`）与调试签名证书不变，确保真机覆盖安装不丢存档
   - `src/components/SettingsModal.tsx`：同步更新诊断日志复制信息中的 `version: 'x.y.z'`
   - `docs/CHANGELOG.md`：在文件顶部新增 `## [x.y.z] - YYYY-MM-DD`，按 `Added` / `Changed` / `Fixed` / `Improved` 等分类写清本次更新的用户可见变化、修复点与关键技术改动

3. **提交信息规范**
   - Git 提交信息必须写明更新内容并附带版本号，例如：
     - `feat: ... (v1.3.0)`
     - `fix: ... (v1.2.2)`
     - `docs: ... (v1.2.1)`

4. **提交范围检查**
   - 提交前先运行 `git status` 检查变更，确保只暂存与本次更新相关的文件，不要把无关或尚未完成的改动混入本次版本提交。

## 二、每次更新版本完成立刻连同 APK 一起推送至 Gitee 和 GitHub

本项目已配置双远端仓库：

- **Gitee**：`gitee` → `https://gitee.com/ffddddk/rpg-life-os.git`
- **GitHub**：`origin` → `https://github.com/ffddddk/rpg-life-os.git`

标准发布顺序为：**更新代码与 4 处版本号/日志 → 自动打包 APK 并更新 `README.md` 下载信息 → 连同 `dist-apk/LifeRPG-latest-debug.apk` 一并提交 → 立刻同时推送到 Gitee 和 GitHub**（当前默认分支为 `master`）：

```powershell
git push gitee master
git push origin master
```

- 每次提交必须包含最新构建的 `dist-apk/LifeRPG-latest-debug.apk`（若构建了正式包，一并包含 `dist-apk/LifeRPG-latest-release.apk`）与同步更新后的 `README.md`（版本号、`versionCode`、大小、APK SHA-256 与更新日期），保证用户在 Gitee 和 GitHub 首页即可一键直链下载最新安装包。
- 如果本次版本同时创建了 Git tag，也必须一并推送到两个远端（`git push gitee <tag>` 与 `git push origin <tag>`）。
- **禁止**在未获得用户明确同意的情况下使用 `--force` / `-f` 强制推送。
- 如果任意一个远端推送失败（网络、认证或冲突），**不得静默跳过**，必须如实向用户汇报失败原因及具体错误信息，保留本地提交并等待处理。
- 推送完成后，核对两个远端均已成功更新（汇报最新 commit、APK 文件状态与双端推送结果）。

## 三、每次更新完后自动打包 APK 文件并同步下载入口

每次完成版本更新（在提交/推送之前），必须**自动打包对应版本的 Android APK 文件**：

```powershell
npm.cmd run apk:debug
```

- 该命令调用 `scripts/build-apk.ps1 -Variant debug`，自动读取 `package.json` 的 `version`，依次执行 `typecheck` → `vite build` → `npx.cmd cap sync android` → Gradle `assembleDebug` → 签名校验与文件 SHA-256 计算，并同时输出：
  - `dist-apk/LifeRPG-v<version>-debug.apk`（本地版本归档，被 `.gitignore` 忽略，避免仓库因历史版本 APK 重复提交而膨胀）
  - `dist-apk/LifeRPG-latest-debug.apk`（**固定文件名，纳入 Git 追踪**，随每次版本提交同步上传至 Gitee 与 GitHub，提供永久稳定的直链下载）
- 若用户明确要求正式包，改用 `npm.cmd run apk:release`（同步输出并追踪 `dist-apk/LifeRPG-latest-release.apk`）。
- **下载入口同步**：每次打包成功后，同步更新仓库根目录 `README.md` 顶部「APK 直接下载」区域的当前版本号、`versionCode`、构建日期、文件大小与 APK SHA-256，并在最终回复中附带 Gitee 与 GitHub 的直链下载地址。
- **失败处理与汇报**：若构建环境缺失或 Gradle 编译失败，**不得静默跳过**，必须如实汇报具体报错原因；打包成功后需向用户汇报 APK 归档路径、文件大小、APK SHA-256 及签名校验结果。
- 若工作区存在未提交的其他改动，打包结果会包含当前工作区内容，汇报时需明确说明。

## 四、改动验证参考

- 涉及 TypeScript / React / 逻辑改动时，在提交与推送前执行 `npm.cmd run check`（`typecheck` + `test:run` + `build`）。
- 每次更新版本完成后的 APK 打包（`npm.cmd run apk:debug`）会自动覆盖 `typecheck`、`vite build` 与 Capacitor 同步校验。

## 五、每次更新确保安装包更新不销毁已有数据

每次更新与打包都必须保证真机覆盖安装后**完整保留用户已有数据**（包括设置、课表、日程、打卡、连胜、子任务、备注、金币/等级/经验/属性、背包与成就等），严禁因升级导致数据被清空或重置：

1. **Android 覆盖安装身份与签名不变**
   - `android/app/build.gradle` 中的 `applicationId` 与 `capacitor.config.ts` 中的 `appId` 必须永久保持 `"com.liferpg.console"`。
   - `versionCode` 每次严格 +1（整数），禁止回退或重复。
   - **签名证书一致**：每次打包必须沿用同一签名证书（当前 Debug 证书 SHA-256：`31172ef7f2b35c495e4f1a66285a76fba811ecb29d695adc843cf22b22c7f928`）；禁止擅自更换签名证书，否则会导致无法覆盖安装或被迫卸载丢数据。
   - 保持 `android/app/src/main/AndroidManifest.xml` 中 `android:allowBackup="true"` 不变（除非用户明确要求调整）。

2. **WebView 存储源与键名不变**
   - 禁止随意修改 `capacitor.config.ts` 中影响 WebView Origin 的配置（如 `server.androidScheme`、`server.hostname`），以免切换源后原 `localStorage` 数据不可见。
   - `src/state/useGameStore.ts` 中的 `STORAGE_KEY` 必须永久保持 `'liferpg_console_save_v1'`；不得改名、清空或在新版本首次启动时重置已有存档。

3. **存档 Schema 向后兼容与幂等迁移**
   - 任何涉及 `SaveData` 结构（`hero` 金币/等级/属性、`quests` 课表/日程/子任务/打卡/备注、`preferences` 设置/学期配置/节次时间/传送门/教务导入等）的改动，必须在 `src/domain/migrations.ts` 中递增 `CURRENT_SCHEMA_VERSION` 并编写幂等的兼容迁移逻辑（只补齐缺失字段或做无损转换，不丢弃旧数据）。
   - 避免在迁移中因缺少可选字段或旧版格式抛错而触发回退到初始种子存档（导致后续写入覆盖用户原有数据）。
   - 重新导入课表等操作继续遵循非破坏性增量合并策略，保留原有打卡、连胜、子任务与备注。

4. **升级前核查与测试要求**
   - 涉及存档结构或迁移改动时，必须在 `tests/migrations.test.ts` 中覆盖旧版存档升级测试（验证设置、课表、日程、金币等关键字段无损保留），并执行 `npm.cmd run test:run`。
   - 每次自动打包 APK 后，必须核对 `apksigner` 校验输出的证书 SHA-256 指纹与上一版本一致，并在汇报中确认升级覆盖安装安全性。
