# LifeRPG「人生控制台」架构与扩展指南

## 1. 分层架构（单向依赖）

```
UI Pages / Components (src/pages, src/components)
        ↓ 读取/调用
State Store (src/state/useGameStore.ts)
        ↓ 调用纯函数
Domain Engine (src/domain/*)   ← 零 React / DOM / Android 依赖，100% 可单测
        ↑ 注册扩展点
Registries (src/registries/*)  ← nav / homeWidget / theme / importer
        ↓ 适配原生能力
Platform Adapter (src/utils/native.ts, src/utils/sound.ts)
```

- **修 Bug 定位**：
  - 数值/连胜/课表解析异常 → 查 `src/domain/` 与 `tests/`。
  - 页面显示/手势/布局异常 → 查 `src/pages/`、`src/components/`、`src/registries/themeRegistry.ts`。
  - 震动/通知/内置浏览器/返回键异常 → 查 `src/utils/native.ts` 与 `android/`。
  - 真机崩溃 → 设置页 → **诊断日志面板** → 复制最近异常堆栈。

## 2. 快速新增功能 3 步清单

### 新增首页卡片模块
1. 在 `src/domain/types.ts` 的 `HomeWidgetId` 联合类型中添加新 ID。
2. 在 `src/registries/homeWidgetRegistry.ts` 中登记标签、描述和默认显示状态。
3. 在 `src/pages/HomeSchedulePage.tsx` 渲染对应组件即可——设置中的开关与排序会自动出现。

### 新增底部导航页面
1. 在 `src/pages/` 新建页面组件。
2. 在 `src/registries/navRegistry.ts` 登记图标、名称、顺序（**注**：仅通过底部栏点击切换，禁止加全局滑动切页）。
3. 在 `src/App.tsx` 的页面映射表挂接组件。

### 新增皮肤 / 色盘 / 纹理 / 布局预设
1. 在 `src/registries/themeRegistry.ts` 添加新配置项。
2. 在 `src/index.css` 中补充对应 CSS 变量规则。

### 新增课表/待办导入格式（如某教务系统专用解析器）
1. 在 `src/domain/importer.ts` 或新文件实现 `(input: string) => ImportDraftItem[]`。
2. 在 `src/registries/importerRegistry.ts` 注册并定义识别优先级/文件后缀。

## 3. 存档迁移规范
- `src/domain/migrations.ts` 维护 `CURRENT_SCHEMA_VERSION`。
- 每次修改 `SaveData` 结构时：
  1. `CURRENT_SCHEMA_VERSION + 1`
  2. 添加幂等迁移函数 `vN -> vN+1`
  3. 在 `tests/migrations.test.ts` 增加旧版本样本测试。

## 4. 常用命令
- 开发预览：`npm.cmd run dev`
- 一键质检：`npm.cmd run check`（`typecheck` + `test:run` + `build`）
- 打包 APK：`npm.cmd run apk:debug`
