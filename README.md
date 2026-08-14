# 💊 Quota Capsule — AI 订阅额度悬浮监控

<p align="center">
  <a href="https://github.com/whalezxj/quota-capsule/releases/latest">
    <img src="https://img.shields.io/github/v/release/whalezxj/quota-capsule?style=flat-square&label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=34d399" alt="Latest Release" />
  </a>
  <a href="https://github.com/whalezxj/quota-capsule/releases">
    <img src="https://img.shields.io/github/downloads/whalezxj/quota-capsule/total?style=flat-square&label=%E4%B8%8B%E8%BD%BD%E9%87%8F&color=38bdf8" alt="Downloads" />
  </a>
  <img src="https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows-0078D6?style=flat-square" alt="Platform" />
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/%E5%8D%8F%E8%AE%AE-MIT-f59e0b?style=flat-square" alt="MIT License" />
  </a>
</p>

一个开源的 Windows 桌面悬浮胶囊应用，实时监控 **OpenAI Codex (ChatGPT)** 与 **Google Gemini (Antigravity)** 的订阅剩余额度、历史 Token 消耗与活跃日期。

<p align="center">
  <img src="assets/icon-preview.png" width="128" height="128" alt="Quota Capsule Icon" />
</p>

---

## 📥 下载安装

**Windows 用户无需任何环境，直接下载安装即可：**

<p align="center">
  <a href="https://github.com/whalezxj/quota-capsule/releases/latest/download/Quota.Capsule.Setup.1.0.0.exe">
    <img src="https://img.shields.io/badge/%E2%AC%87%20%E4%B8%8B%E8%BD%BD%E5%AE%89%E8%A3%85%E5%8C%85-Setup%20%E7%89%88-10b981?style=for-the-badge" alt="Download Setup" />
  </a>
  <a href="https://github.com/whalezxj/quota-capsule/releases/latest/download/Quota.Capsule.1.0.0.exe">
    <img src="https://img.shields.io/badge/%E2%AC%87%20%E4%B8%8B%E8%BD%BD%E4%BE%BF%E6%90%BA%E7%89%88-%E5%85%8D%E5%AE%89%E8%A3%85-38bdf8?style=for-the-badge" alt="Download Portable" />
  </a>
</p>

| 版本 | 说明 |
|---|---|
| **Setup 安装包** | 标准安装，可选安装目录，自动创建桌面/开始菜单快捷方式 |
| **便携版** | 双击即用，免安装，适合放在 U 盘或绿色软件目录 |

> 💡 应用未做代码签名，如 Windows SmartScreen 弹出蓝色警告，点 **「更多信息」→「仍要运行」** 即可。
> 其他版本见 [全部 Release](https://github.com/whalezxj/quota-capsule/releases)。开发者请继续往下看源码运行方式。

---

## 📸 界面预览

<table>
  <tr>
    <td width="58%"><img src="docs/screenshots/capsule.png" alt="悬浮胶囊" /></td>
    <td width="42%"><img src="docs/screenshots/dock.png" alt="贴边同心圆 Dock" /></td>
  </tr>
  <tr>
    <td align="center"><sub>🫧 悬浮胶囊 —— 双进度条实时显示剩余额度</sub></td>
    <td align="center"><sub>🎯 贴边隐藏 —— 同心圆 Dock（外圈 Codex / 内圈 Gemini）</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/dashboard-overview.png" alt="大盘 - 概览" /></td>
    <td><img src="docs/screenshots/dashboard-codex.png" alt="大盘 - Codex 详情" /></td>
  </tr>
  <tr>
    <td align="center"><sub>📊 展开大盘 —— 概览页签</sub></td>
    <td align="center"><sub>📈 Codex 详情 —— Token 趋势 + 活跃日历</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/dashboard-gemini.png" alt="大盘 - Gemini 详情" /></td>
    <td><img src="docs/screenshots/settings.png" alt="大盘 - 设置" /></td>
  </tr>
  <tr>
    <td align="center"><sub>🔮 Gemini 详情 —— 周/5小时额度分桶</sub></td>
    <td align="center"><sub>⚙️ 设置 —— 主题 / 透明度 / 路径配置</sub></td>
  </tr>
</table>

---

- **悬浮胶囊**：双并行进度条，屏幕置顶、可拖拽、可贴边吸附
- **贴边同心圆**：贴边后收起为同心圆（外圈 Codex / 内圈 Gemini），直观显示剩余额度
- **展开大盘**：概览 / Codex 详情 / Gemini 详情 / 设置 四个页签
- **历史分析**：近 30 天 Token 消耗趋势图 + GitHub 风格活跃日历（年按天 / 年按月 / 本月按天 三种维度）
- **多主题**：暗色 / 亮色 / 跟随系统
- **开源友好**：本地数据路径可配置，适配不同操作系统与安装位置

---

## ✨ 功能特性

| 功能 | 说明 |
|---|---|
| 🫧 悬浮胶囊 | 双并行进度条展示 Codex / Gemini 剩余额度，可拖拽、置顶 |
| 🎯 贴边吸附 | 拖到屏幕边缘自动吸附，收起为同心圆 |
| 📊 概览大盘 | 概览 / Codex / Gemini / 设置 多页签 |
| 📈 Token 趋势 | 近 30 天 Input / Output / Reasoning Token 消耗图 |
| 🔥 活跃日历 | 年按天(52周) / 年按月(12月) / 本月按天 三种维度 |
| 🌓 多主题 | 暗色 / 亮色 / 跟随系统 |
| ⚙️ 路径配置 | Codex / Gemini / agy 本地路径可自定义 |
| 🚀 开机自启 | 系统登录后自动后台启动 |
| 🗂️ 系统托盘 | 关闭即隐藏到托盘，显示/隐藏/退出均由托盘菜单操作，任务栏不占位 |

---

## 📦 技术栈

- **桌面框架**：Electron 33
- **前端**：React 18 + TypeScript + Vite + Tailwind CSS
- **图表**：Recharts
- **图标**：Lucide React

---

## 🚀 快速开始

### 环境要求

- Node.js >= 18
- npm

### 安装依赖

```bash
npm install
```

> 国内网络建议配置镜像：
> ```bash
> npm install --registry=https://registry.npmmirror.com
> ```

### 开发模式

```bash
npm run dev
```

### 生产构建

```bash
npm run build
npm start
```

### 打包为 Windows 安装包

```bash
npm run dist        # 构建 + 打包，输出到 release/（NSIS 安装包 + 便携版）
```

仅打包不生成安装器（调试用）：

```bash
npm run pack
```

### 重新生成应用 / 托盘图标

图标由脚本程序化生成（深色徽章 + 绿/蓝双胶囊进度条，多尺寸 ICO）：

```bash
npm run icons
```

产物：`assets/tray-icon.ico`（托盘）、`build/icon.ico`（安装包/EXE）、`assets/icon-preview.png`（预览）。

---

## ⚙️ 配置说明

应用首次启动会在用户目录创建配置文件：

```
~/.quota-capsule/config.json
```

配置项：

| 字段 | 说明 | 默认值 |
|---|---|---|
| `paths.codexDir` | Codex 数据目录 | `~/.codex` |
| `paths.geminiDir` | Gemini 数据目录 | `~/.gemini` |
| `paths.agyExePath` | agy CLI 可执行文件路径 | 平台默认 |
| `refreshIntervalMinutes` | 刷新间隔 | 15 |
| `theme` | 主题 | dark |
| `alwaysOnTop` | 窗口置顶 | true |
| `autoStart` | 开机自启 | false |

也可以在应用「设置」页签中直接修改并保存。

---

## 🔌 数据来源

### OpenAI Codex

从本地 Codex CLI 数据目录解析：
- `~/.codex/auth.json` — 订阅套餐类型（Plus / Pro / Team）
- `~/.codex/sessions/**/*.jsonl` — Token 消耗、额度使用率、重置时间

### Google Gemini (Antigravity)

- 通过 `agy -p "/usage" --output-format json` 获取实时配额
- 从 `~/.gemini/tmp/**/*.jsonl` 解析活跃日期

---

## 📁 项目结构

```
quota-capsule/
├── electron/               # Electron 主进程
│   ├── main.ts             # 窗口管理、托盘、贴边吸附
│   ├── preload.ts          # 安全桥接
│   ├── config.ts           # 配置管理
│   └── parsers/
│       ├── codex.ts        # Codex 日志解析
│       └── gemini.ts       # Gemini/agy 解析
├── src/                    # React 渲染进程
│   ├── App.tsx
│   ├── contexts/
│   │   └── ThemeContext.tsx # 主题管理
│   ├── components/
│   │   ├── CapsuleWidget.tsx    # 悬浮胶囊
│   │   ├── DashboardPanel.tsx   # 展开大盘
│   │   ├── ConcentricDock.tsx   # 贴边同心圆
│   │   ├── TokenChart.tsx       # Token 趋势图
│   │   ├── HeatmapCalendar.tsx  # 活跃日历
│   │   └── OfficialLogos.tsx    # 官方 Logo
│   └── types/
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── README.md
```

---

## 🤝 贡献

欢迎提交 Issue 和 Pull Request。

## 📄 开源协议

[MIT License](./LICENSE)

---

## ⚠️ 免责声明

本工具仅读取本地数据与官方 CLI 输出，不存储、不上传任何账号凭证。仅供个人学习与技术研究使用。
