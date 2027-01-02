# LifeRPG 人生控制台

离线优先的游戏化日程、课表与 RPG 人生管理 Android 应用（React 18 + TypeScript + Vite + Tailwind v4 + Zustand + Capacitor 7）。

## 📥 APK 直接下载

最新安装包随每次版本更新自动同步上传至 Gitee 与 GitHub（固定直链，可直接收藏在手机浏览器中下载）：

| 下载渠道 | 一键直链下载 | 仓库文件页 |
| :--- | :--- | :--- |
| **Gitee（国内推荐）** | [LifeRPG-latest-debug.apk](https://gitee.com/ffddddk/rpg-life-os/raw/master/dist-apk/LifeRPG-latest-debug.apk) | [查看文件](https://gitee.com/ffddddk/rpg-life-os/blob/master/dist-apk/LifeRPG-latest-debug.apk) |
| **GitHub** | [LifeRPG-latest-debug.apk](https://github.com/ffddddk/rpg-life-os/raw/master/dist-apk/LifeRPG-latest-debug.apk) | [查看文件](https://github.com/ffddddk/rpg-life-os/blob/master/dist-apk/LifeRPG-latest-debug.apk) |

### 当前版本信息

| 项目 | 数值 |
| :--- | :--- |
| 当前版本 | `v1.6.1`（`versionCode 14`） |
| 构建日期 | `2027-01-02` |
| 包体大小 | `4.37 MB` |
| APK 文件 SHA-256 | `64677566c846b7ceb21370f10ee31f39a0b64f09b05a44b1009a6ac2e10d8977` |
| 签名证书 SHA-256 | `31172ef7f2b35c495e4f1a66285a76fba811ecb29d695adc843cf22b22c7f928` |
| 更新日志 | [docs/CHANGELOG.md](docs/CHANGELOG.md) |

> **覆盖安装说明**：所有版本始终保持 `applicationId`（`com.liferpg.console`）、WebView 存储键（`liferpg_console_save_v1`）与签名证书一致，下载后**直接覆盖安装**即可完整保留已有设置、课表、日程、打卡、连胜与金币等存档数据。

## 🛠️ 常用命令

```powershell
# 本地开发
npm.cmd run dev

# 类型检查 + 单元测试 + 构建
npm.cmd run check

# 打包 Android Debug APK（同步生成 dist-apk/LifeRPG-latest-debug.apk）
npm.cmd run apk:debug
```

## 📚 项目文档

- [更新日志（CHANGELOG）](docs/CHANGELOG.md)
- [架构与扩展指南](docs/ARCHITECTURE.md)
- [测试清单](docs/TEST_CHECKLIST.md)
- [项目固定开发规范（AGENTS.md）](AGENTS.md)
