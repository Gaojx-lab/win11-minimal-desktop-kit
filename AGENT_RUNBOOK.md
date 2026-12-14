# Windows 11 极简高效桌面复现方案（Agent 可执行蓝图）

> **目标读者**：运行在任意 Windows 11 电脑上的 AI 编程/系统 Agent（Antigravity、Claude Code、Codex、OpenCode 等）。  
> **复现目标**：在不破坏系统文件、极低内存占用（约 3–25 MB）的前提下，复现一套「左侧透明竖排任务栏 + 右上角双顶栏悬停折叠抽屉 + 底部上短下长梯形居中透明双行图标阵 + 频率居中扩散排序 + 双击桌面一键隐显」的极简桌面环境。

---

## 一、给 Agent 的快捷触发指令（用户可直接复制发送）

> 请阅读同目录下的 `AGENT_RUNBOOK.md`，按其中步骤在当前 Windows 11 电脑上为我部署这套极简桌面方案。动任何软件卸载或文件改名前，先列出探测结果和计划让我确认；PecoFence 排版优先调用同目录的 `apply-pecofence-layout.ps1`（先 `-DryRun` 预演确认再正式执行）。

---

## 二、方案架构总览（三层零侵入设计）

| 层级 | 组件 | 作用 | 预期开销 |
| :--- | :--- | :--- | :--- |
| 1. 任务栏层 | Windows 11 原生侧边任务栏 + **TranslucentTB** | 屏幕左侧/右侧竖排 + 全透明任务栏 | ~50–80 MB |
| 2. 桌面栅栏层 | **PecoFence**（`DayuanJiang/PecoFence`，便携版 `--portable`） | 替代原生散乱桌面图标，实现顶栏折叠抽屉、底部无框居中双行图标阵、双击空白隐显、速览搜索 | 稳定后 **3–25 MB** |
| 3. 壁纸层（可选） | 深色/星空静动态壁纸（如网易云音乐动态壁纸 / 高清静态图） | 与深色无边透明图标阵形成高对比极简观感 | 按壁纸工具而定 |

### 视觉布局规范（自适应任意分辨率与缩放 DPI）

```text
+----+--------------------------------------------------------------+
|    | [ 赛博 HUD 时钟 ]                     [ 文件夹 ] [ 文件与文档 ] |  <- 右上顶边(y=4)卷起细条，文字居中，悬停150ms自动展开并浮出
| 左 | [ 赛博 HUD 天气 ]                                             |  <- 左上三联赛博 HUD (x=36, w=380, 间距8px)，纯透明无外框
| 侧 | [ 赛博系统监控  ]                                             |
| 透 |                    干净无遮挡的主壁纸展示区                    |
| 明 |                                                              |
| 竖 |                                                              |
| 排 |                                                              |
| 任 |                  [  上行：短行（Top高频主力）  ]               |  <- 纯透明无标题栏，工作区水平正居中，中心最高频向两侧对称递减
| 务 |           [     下行：长行（其余常用软件）     ]               |  <- 紧贴上行下方(间距4px)，纯透明无标题栏，同样中心最高频向两侧递减
| 栏 |                                                              |
+----+--------------------------------------------------------------+
```

---

## 三、Agent 执行红线（必守）

1. **先盘点、后操作**：严禁在未经用户确认的情况下卸载任何已有桌面整理软件（如腾讯桌面整理、Fences、小智桌面等），用户原有格子里可能存有文件夹路径或自定义分组。
2. **绝不重命名桌面真实 `.exe` 本体**：如果启用中文图标重命名，**仅允许重命名 `.lnk` 快捷方式**；直接放在桌面的 `.exe` 本体文件（尤其是运行中的程序）必须跳过并提示用户。
3. **不修改/注入系统核心文件**：不向 `explorer.exe` 暴力注入不明 DLL；所有配置以 PecoFence `--portable` 模式保存在程序目录下的 `config/` 中，保证随时可逆（退出 PecoFence 即恢复原生桌面图标）。
4. **先备份再改动**：每次通过 `pecofence-cli config import` 调整顺序前，必须先执行 `config export` 留档。

---

## 四、端到端实施步骤（供 Agent 依次执行）

### 步骤 1：冲突排查与系统探测

运行只读检查，向用户汇报并确认：
1. **检查冲突软件**：排查是否运行或安装了接管桌面层的软件（`DeskGo / 腾讯桌面整理`、`Stardock Fences`、`Coodesker`、`360桌面助手`、`小智桌面`、`Atrium Desktop`）。若存在，提醒用户先记下原有分组目录并由其确认退出/卸载后再启动 PecoFence。
2. **探测屏幕与 Windows 版本**：
   - 获取主屏分辨率、可用工作区与 Windows Build 版本。
   - 检查是否已安装 `TranslucentTB` 与 `PecoFence`。

### 步骤 2：配置左侧透明竖排任务栏

1. **任务栏侧置（左/右竖排）**：
   - 若目标机 Windows 11 Build 支持原生侧边任务栏（如 Build 26200+），可通过注册表先读取原值备份，再按用户偏好设置位置：
     ```powershell
     # 0=左侧, 1=顶部, 2=右侧, 3=底部（先在系统设置确认，不同 Insider/正式版本键名可能略有差异）
     Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -Name 'TaskbarLocation' -Value 0
     ```
     （修改后重启 `explorer.exe` 生效；若目标机系统版本不支持原生侧边任务栏，询问用户是否改用 `ExplorerPatcher` / `StartAllBack` / `Windhawk Vertical Taskbar` 或保持底部透明任务栏。）
2. **任务栏全透明**：
   - 安装并启动 **TranslucentTB**（Microsoft Store 或 `winget install 9PF4KZ2VN4W9`），保持默认 `Clear` 透明样式并开启开机自启。

### 步骤 3：安装与启动 PecoFence（便携无污染模式）

1. **下载最新版便携包**：
   - 官方仓库：`https://github.com/DayuanJiang/PecoFence/releases`
   - 资源名规则：`pecofence-v<version>-x64-portable.zip`（或通过 `winget install DayuanJiang.PecoFence` 安装）。
   - 推荐解压目录：`D:\Program Files\PecoFence`（无 D 盘时回退到 `%LOCALAPPDATA%\Programs\PecoFence`）。
   - **网络避坑**：匿名访问 `api.github.com` 易触发限流；建议通过解析 `https://github.com/DayuanJiang/PecoFence/releases/latest` 的 HTTP `Location` 跳转头提取最新 `tag`，直接拼接便携包下载地址（若本机开启了 Windows 系统代理，读取 `HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings` 的 `ProxyServer` 传给 `curl.exe -x`）。
2. **创建便携开始菜单快捷方式**：
   - 在 `%APPDATA%\Microsoft\Windows\Start Menu\Programs\PecoFence.lnk` 创建快捷方式，目标指向 `pecofence.exe`，参数为 `--portable`。
3. **启动进程避坑（关键！）**：
   - 切勿在会回收子进程树的非后台命令中用 `Start-Process` 启动后直接退出——否则 PecoFence 会在隐藏原生桌面图标后被立即杀掉，造成“桌面变空且无格子”。
   - 应由用户从开始菜单启动，或通过工具的常驻/独立启动方式拉起，并随后开启 PecoFence 内置开机自启（`pecofence-cli settings set autostart true`），确保之后脱离 Agent 独立运行。
4. **验证管道就绪**：
   ```powershell
   & "<InstallDir>\pecofence-cli.exe" status
   ```
   确认返回 JSON 中含 `appVersion`、`pid` 且退出码为 `0`。

### 步骤 4：应用标准样式、自适应布局与频率排序

直接运行同目录下的自动化脚本（**先 `-DryRun` 预演给用户看排布方案，确认后再正式执行**）：

```powershell
# 1. 预演（只读不改配置，打印检测到的工作区、频率排名与两行排布预览）
pwsh -File ".\apply-pecofence-layout.ps1" -InstallDir "D:\Program Files\PecoFence" -DryRun

# 2. 正式执行（按当前电脑分辨率自适应排版 + 频率居中扩散排序 + 保存快照与备份）
pwsh -File ".\apply-pecofence-layout.ps1" -InstallDir "D:\Program Files\PecoFence"

# 3. 可选：附带把常见英文 .lnk 快捷方式安全重命名为中文
pwsh -File ".\apply-pecofence-layout.ps1" -InstallDir "D:\Program Files\PecoFence" -RenameToChinese
```

#### 脚本自动落地的关键参数（对应 `pecofence-settings-preset.json`）

- **全局主题与观感**：
  - `theme = "dark"`、`themeStyle = "fluent"`、`customTheme = null`（消除浅色磨砂灰底与液态玻璃高光描边）
  - `idleOpacity = 1.0`（配合单格子 `opacity = "transparent"`，实现**背景纯透明 + 白色标题字 100% 清晰不透明**）
  - `titleAlign = "center"`（顶栏折叠条文字居中）
  - `rollUp.compactRolled = false`、`rollUp.hoverPeek = true`、`rollUp.hoverSpeed = "fast"`（150ms）、`rollUp.hideCountAndChevron = true`、`rollUp.titleOnHover = true`
  - `quickHide.enabled = true`（双击桌面空白处隐藏/显示全部格子）、`keepIconsHidden = true`、`autostart = true`
- **右上角双折叠抽屉（`文件夹` + `文件与文档`）**：
  - 均设置 `opacity = "transparent"`、`transparentOnHover = true`、`titleColor = "white"`、`iconSize = 32`、`iconAlign = "right"`、`raiseOnHover = true`、`rolledUp = true`
  - 坐标自适应贴顶右对齐（`y = 4`，并排停靠在主屏 `workArea` 右上角，间距 `4px`）
- **底部“上短下长、梯形居中”纯透明双行图标阵（`高频常用` + `程序`）**：
  - 单个 PecoFence 格子无法在第一行留白形成“上短下长”，因此采用**上下紧贴的两个无标题栏透明格子**（`titleOnHover = "never"`、`opacity = "transparent"`、`transparentOnHover = true`、`iconSize = 24`、`spacing = "loose"`、`iconAlign = "center"`、`labelLines = 2`、`sort = "manual"`）。
  - **分辨率自适应容量**：根据 `monitor list` 返回的 `workArea.w` 计算单行最大可容纳列数（不超过可用宽度 85%），将高频 Top K（约占总量 35%，上限为单行最大列数的一半略多）放入上行 `高频常用`，其余放入下行 `程序`；上下两行分别 `fence fit` 后，严格对齐工作区水平中轴线 `workArea.x + workArea.w / 2`，垂直间距 `4px`，距底部留白 `38px`。
  - **客观频率打分与中心扩散排序**：
    - 采集目标机真实活跃信号：当前运行进程 + 任务栏固定项 + 注册表 `BAM` 最后运行时间 + `C:\Windows\Prefetch` 最后运行时间。
    - 分别对上行和下行执行 **Center-Out（中心向外对称扩散）** 排列：最高频放正中央，次高频交替放在右一、左一、右二、左二……
    - **写入避坑（关键！）**：PecoFence 手动排序不仅看 `fence.items` 数组顺序，还依赖每个 `ItemRef` 里的 **`manualIndex`（0..N-1）**，必须同步重写 `manualIndex`；且在左侧有竖排任务栏时，`config import` 可能会把 `rect.x` 向左偏移一个任务栏宽度，因此**必须在 `config import` 之后再次调用 `fence move` 校正两行 X/Y 坐标**！

### 步骤 4.5（可选）：部署左上角三联赛博朋克 HUD 插件

仓库内 `plugins/` 目录自带 3 款零额外进程的 PecoFence 本地 Web 插件：
- `plugins/cyber-clock`：赛博朋克 HUD 时钟（零权限）
- `plugins/cyber-weather`：赛博朋克 HUD 天气（Open-Meteo 免 Key 实时天气与 AQI，右键“插件设置”可改城市）
- `plugins/cyber-sysmon`：赛博朋克 HUD 系统监控（CPU / 内存 / GPU 负载与温度 / 磁盘 / 本机 IP 复制 / 一键任务管理器）

部署步骤：
1. 将仓库 `plugins/` 下的 3 个子目录复制到 `<InstallDir>\plugins\`；
2. 引导用户在 PecoFence 托盘菜单 **设置 -> 小工具 -> 加载本地插件…** 中，依次选中每个子目录（**必须选中直接包含 `plugin.json` 和 `README.md` 的子目录**）并点击添加到桌面（PecoFence 出于安全机制要求用户本人确认权限，不可绕过）；
3. 添加完成后，重新执行一次 `apply-pecofence-layout.ps1`，脚本会自动识别这 3 块赛博 HUD 格子并去除外框底板/外部标题行，按左对齐同宽 `380px`、上下间距 `8px` 自动排成整齐的左上角三联仪表盘。

### 步骤 5：验收与双保险备份

执行以下校验全部通过才算完成：
1. `& "<InstallDir>\pecofence-cli.exe" status`：确认进程在线、内存正常（通常 3–30 MB）。
2. `& "<InstallDir>\pecofence-cli.exe" fence list --fields title,rect,fit,rolledUp,iconAlign`：
   - `高频常用` 与 `程序` 均为 `fit.rows = 1`、`fit.overflow = false`、`iconAlign = "center"`；
   - 两行水平中点 `(rect.x + rect.w / 2)` 等于 `workArea.x + workArea.w / 2`（误差 <= 2px）；
   - `文件夹` 与 `文件与文档` 均为 `rolledUp = true`、`raiseOnHover = true`、`y <= 4`。
3. 备份已落地：
   - 内置快照已保存（`pecofence-cli snapshot list` 可见）；
   - 完整 JSON 已导出至 `<InstallDir>\config\pecofence-saved-<date>.json`。

---

## 五、已知踩坑速查表（Agent 必读）

| 现象 | 根因 | 标准解法 |
| :--- | :--- | :--- |
| 启动 PecoFence 几秒后自动退出、桌面变空 | 普通子进程在命令结束时被进程树/Job Object 回收 | 使用独立/常驻方式启动，并启用 `autostart = true` |
| 卷起后的顶栏条显示灰底黑字、不够透明 | 系统处于浅色模式或启用了 `builtin:frosted` | 设 `theme = dark`、`customTheme = null`、`themeStyle = fluent`、`titleColor = white` |
| 调低 `idleOpacity` 后标题文字也变得看不清 | `idleOpacity` 会把整块格子（含文字）一起淡化 | 保持 `idleOpacity = 1.0`，靠单格子 `opacity = transparent` 隐去背景 |
| 调了 `fence.items` 数组顺序但桌面图标没变 | PecoFence 实际按 `ItemRef.manualIndex` 渲染顺序 | 重排时必须同步更新每个 `ItemRef.manualIndex = 0..N-1` |
| `config import` 后底部两行整体往左偏了一截 | 存在左侧竖排任务栏时导入坐标会减去工作区左偏移 | 每次 `config import` 后立即补一次 `fence move --x --y` 校正 |
| 桌面上的 `.exe` 重命名报错或打断运行 | 部分便携软件直接把 `.exe` 本体放在桌面而非 `.lnk` | 汉化脚本严格过滤 `ext == ".lnk"`，绝不触碰 `.exe` 本体 |
