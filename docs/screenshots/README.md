# 截图目录

README「界面预览」使用的截图，由**自动化截图工具**生成（无需手动截屏）。

## 重新生成

先构建，再以截图模式启动应用（约 40 秒自动遍历所有界面后退出）：

```powershell
npm run build
$env:QC_CAPTURE='1'; npm start
```

| 文件名 | 内容 |
|---|---|
| `capsule.png` | 悬浮胶囊条（双进度条） |
| `dock.png` | 贴边同心圆 Dock |
| `dashboard-overview.png` | 大盘 - 概览页签 |
| `dashboard-codex.png` | 大盘 - Codex 详情页签 |
| `dashboard-gemini.png` | 大盘 - Gemini 详情页签 |
| `settings.png` | 大盘 - 设置页签 |

## 实现说明

- 入口：`electron/capture.ts`（环境变量 `QC_CAPTURE=1` 触发，正常启动不会加载）
- 流程：等待真实配额数据加载 → 依次驱动胶囊/展开/切页签/贴边隐藏状态 → `webContents.capturePage()` 捕获透明窗口 → 合成到程序化生成的壁纸背景 → 输出 PNG
- 截图展示的是**本机真实数据**（Codex 会话日志 + agy /usage 输出）
