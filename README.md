# Codex Tide · 潮汐

Windows 版 Codex 的非官方液态玻璃主题。侧栏保留轻微折射，输入框使用磨砂玻璃，聊天文字在滚到输入框之前淡出。支持 Dot 消息、排队消息、本地视频和 Wallpaper Engine。

![潮汐独立演示页，使用虚构消息与内置背景](preview.png)

图中为独立演示页。下载并解压后，用浏览器打开 **preview.html** 就能预览。它不连接账号、不发送消息，也不加载 Steam 壁纸库。

## 安装前请读

本主题使用桌面应用的本机调试接口，在运行时加载界面脚本。启动器会要求客户端监听 **127.0.0.1:9336**。本机其他进程也可能通过该端口读取或控制登录中的窗口。请只在可信电脑上运行，先检查脚本，不要转发此端口。脚本不会替换官方安装包或修改 app.asar。

在 Windows 11、OpenAI.Codex 商店包 26.1218.14179.0 上适配。需要 **Node.js 22 或以上版本**，建议使用 Node.js 24。基础主题不需要安装 npm 依赖。其他版本的窗口结构、主题变量或调试支持可能不同。

## 使用

1. 从 [Releases](https://github.com/KongerBest/codex-tide/releases) 下载 ZIP，解压到自己可写的固定目录。
2. 保存未提交的输入，从系统托盘彻底退出 Codex。双击 **1-Start.cmd**。启动器不会强制结束正在运行的客户端。
3. 将鼠标移到窗口右下角，点「外观」。可以调整聊天区遮光、折射、玻璃染色和背景亮度。输入框有独立的磨砂强度，以保证文字清晰。
4. 可选运行 **3-Create-Desktop-Shortcut.cmd** 创建 Codex Tide 快捷方式。快捷方式依赖原目录，请保留解压后的文件。

**恢复原版**　运行 **2-Restore.cmd** 停止助手并移除当前窗口的样式。随后完全退出客户端，用官方图标重新打开，关闭调试端口。只关闭主题开关或恢复样式仍会留下调试端口。若界面异常，可直接完全退出后从官方图标启动。

## 动态背景

默认使用内置的蓝色渐变。右下角的「外观」面板可导入本地 MP4 或 WebM，静音循环播放。视频和预览帧保存在当前应用的 IndexedDB 和本地存储中。「移除视频」可清除已导入的视频。卸载脚本或重置外观不会自动清空这些数据。

### 可选的 Wallpaper Engine 集成

先运行 Steam 版 Wallpaper Engine 64 位，再启动 Tide。将 FFmpeg 加入 PATH，场景模式需要带 gfxcapture 的 Windows 构建。可用下列命令检查。

```powershell
ffmpeg -hide_banner -h filter=gfxcapture
```

- **跟随桌面**读取 Wallpaper Engine 配置中的 Monitor0。跟随的是所选项目，播放进度、特效参数和播放列表切换可能与桌面有差异。
- **手动选择**只切换 Codex 的背景。助手会扫描 Wallpaper Engine 所在 Steam 库的 workshop/content/431960，显示有预览的本地场景、视频及部分预设。仅建议加载可信的创意工坊项目。
- **原背景**停止专用渲染，切回内置背景或之前导入的本地视频。

场景通过 [Wallpaper Engine 官方窗口命令](https://help.wallpaperengine.io/en/functionality/cli.html) 在专用窗口 TideWE-9336 运行。窗口可能短暂出现，随后移出可见区域。FFmpeg 只请求这个壁纸窗口的图像，不抓取整个桌面。场景目标为 1280 × 720、18 fps，通过本机连接传输 JPEG 帧。视频文件由 FFmpeg 直接解码。额外渲染会占用 GPU 和 CPU，资源紧张时可暂停。未支持网页壁纸、多屏独立同步和全部预设。缺少组件时可继续使用基础主题。

## 开发与隐私

- renderer.js 管理样式、消息渐隐、外观面板与壁纸选择。optics.js 和 palette.js 负责折射和视频取色。
- Launch.ps1 启动客户端。bridge.mjs 仅匹配本地应用页面并检查窗口结构。wallpaper.mjs、TideWindow.ps1 和 TideWindow.cs 负责可选壁纸集成。
- 本项目不包含遥测、账号凭据、官方应用资源、第三方壁纸或 FFmpeg 二进制。助手日志可能包含本地文件路径，公开反馈前请先脱敏。
- 在项目目录运行 **node --check renderer.js** 可检查语法。可选在开发环境安装 Playwright 并使用本机 Chrome 运行 **node smoke.cjs**，验证模拟界面、窄窗口和恢复操作，并重新生成预览图。测试不启动真实客户端。

## 许可与致谢

基于 [ALL-Up/chatgpt-liquid-glass v2.4.0](https://github.com/ALL-Up/chatgpt-liquid-glass) 修改，沿用 [MIT 许可证](LICENSE) 并保留原作者版权声明。潮汐增加了原创背景、Codex 和 Dot 样式、消息渐隐、角落控制及壁纸联动。项目与 OpenAI、Apple、Wallpaper Engine 无官方关联。第三方程序和壁纸仍受各自许可约束。
