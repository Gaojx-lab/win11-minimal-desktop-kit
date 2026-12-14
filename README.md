# win11-minimal-desktop-kit

一套面向 **Windows 11** 与 **AI Agent（Antigravity / Claude Code / Codex / OpenCode 等）** 的极简桌面复现方案与自动化工具包。

在不修改系统核心文件、不注入桌面进程的前提下，用约 **3–25 MB** 内存复现：

- **侧边透明竖排任务栏**（Windows 11 原生侧边任务栏 + `TranslucentTB`）
- **左上角三联赛博朋克 HUD 仪表盘**（零额外进程，内置 `cyber-clock` 时钟 + `cyber-weather` 免 Key 天气/AQI + `cyber-sysmon` CPU/内存/显卡温度/磁盘监控，3 套赛博霓虹配色一键切换）
- **右上角双顶栏悬停折叠抽屉**（`文件夹` / `文件与文档`，标题居中白字、纯透明底、150ms 悬停展开并浮出）
- **底部“上短下长”梯形居中纯透明双行图标阵**（`高频常用` + `程序`，无标题栏占位）
- **客观使用频率居中扩散排序**（读取目标机运行进程 / 任务栏固定项 / BAM / Prefetch，中心最高频向两侧对称递减）
- **双击桌面空白处一键隐显** & **`Ctrl + Alt + Space` 速览搜索**

---

## 目录说明

| 文件 / 目录 | 说明 |
| :--- | :--- |
| [AGENT_RUNBOOK.md](./AGENT_RUNBOOK.md) | 写给任意 AI Agent 的端到端执行手册（含探测步骤、红线约束、踩坑避雷表与验收清单） |
| [apply-pecofence-layout.ps1](./apply-pecofence-layout.ps1) | 跨分辨率 / DPI 自适应 PowerShell 自动化脚本，自动排版底部双行、右上抽屉与左上三联赛博 HUD，支持 `-DryRun` 与 `-RenameToChinese` |
| [pecofence-settings-preset.json](./pecofence-settings-preset.json) | 脱敏的 PecoFence v0.5.6+ 全局样式预设与常见英文快捷方式中文词典 |
| [plugins/cyber-clock](./plugins/cyber-clock) | 赛博朋克 HUD 桌面时钟（零权限、电光青/洋红双色辉光、秒级激光条、自动暂停省电） |
| [plugins/cyber-weather](./plugins/cyber-weather) | 赛博朋克 HUD 实时天气（Open-Meteo 免 Key、温度/体感/高低温/湿度/风速/AQI 分级警报） |
| [plugins/cyber-sysmon](./plugins/cyber-sysmon) | 赛博朋克 HUD 系统监控（CPU/内存/GPU 负载与温度、磁盘空间、点击复制 IP、一键任务管理器） |

---

## 快速上手

### 方式一：直接交给任意 AI Agent 全自动执行（推荐）

在新的 Windows 11 电脑上克隆本仓库：

```powershell
git clone https://github.com/Gaojx-lab/win11-minimal-desktop-kit.git
cd win11-minimal-desktop-kit
```

然后把下面这段指令发给您的 AI Agent：

```text
请阅读当前目录下的 AGENT_RUNBOOK.md，按其中的红线和步骤在这台 Windows 11 电脑上帮我复现这套极简桌面方案。先做系统与冲突软件探测让我确认，PecoFence 排版用同目录的 apply-pecofence-layout.ps1 先跑 -DryRun 预演给我看，确认后再正式执行并完成验收备份。
```

### 方式二：手动运行排版脚本（已启动 PecoFence 便携版时）

```powershell
# 1. 只读预演（不修改任何配置，查看屏幕自适应结果与频率排序）
pwsh -File .\apply-pecofence-layout.ps1 -InstallDir "D:\Program Files\PecoFence" -DryRun

# 2. 正式应用排版、居中对齐、频率排序并自动备份
pwsh -File .\apply-pecofence-layout.ps1 -InstallDir "D:\Program Files\PecoFence"

# 3. 可选：附带把常见英文 .lnk 快捷方式安全重命名为中文（不会改动桌面 .exe 本体）
pwsh -File .\apply-pecofence-layout.ps1 -InstallDir "D:\Program Files\PecoFence" -RenameToChinese
```

---

## 依赖组件

- **PecoFence**（MIT 开源，[DayuanJiang/PecoFence](https://github.com/DayuanJiang/PecoFence)）：便携版 `--portable` 运行，退出即恢复 Windows 原生桌面图标。
- **TranslucentTB**（Microsoft Store / `winget install 9PF4KZ2VN4W9`）：实现任务栏全透明。

## 许可证

MIT License
