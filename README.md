# Veyra (影深) — 影院级 Windows Emby 客户端

Veyra 是一款基于 `Tauri + React + TypeScript + mpv` 构建的高性能、影院级 Windows Emby 客户端。

## 核心特性

- **影院级视觉美化**:
  - 媒体详情页支持动态双层遮罩背景融合（线性渐变与径向渐变叠加），电影海报完美融合在沉浸式暗黑底色中。
  - 主标题与剧情概要增加轻微阴影，在各种背板图下依然能保证优良的可读性。
  - 元数据行重新优化：金黄色评分星标胶囊 · 上映年份 · 格式化中文时长 · 分级标签 · 拼接类型 · 自适应居中圆点连字符 · 🕒 自动计算预计播放结束时间。
- **高级操控交互 (Apple TV+ 风格)**:
  - 胶囊药丸式播放按钮：普通播放为渐变宝蓝色，续播状态为极光紫色并带有对应的软阴影；续播进度条无缝内缩集成在胶囊按钮下边缘内侧。
  - 收藏按钮升级为磨砂玻璃悬浮胶囊 (`glassmorphic`)，支持 hover 悬浮微移和渐变亮边框，拉开动作层级。
- **统一播放设置面板**:
  - 将原本松散平铺的音轨和字幕更改为墨蓝色暗黑质感下拉选择框 (`<select>`)，并整合在一个紧凑的“播放设置”面板中，配备音频和语言图标。
- **内置 mpv 极速解码**:
  - 通过 Rust 编写的进程桥接系统，在安装版本下能 100% 自动寻址拉起内置打包的 `mpv` 播放器，并支持音轨与字幕的在轨切换。
- **多端路由导航优化**:
  - 所有返回链接均使用 React Router 的 `navigate(-1)` 动态跳转历史，支持从海报墙、继续观看等多个入口丝滑返回前一页面。

---

## 技术栈

- **桌面外壳**: `Tauri v2`
- **前端框架**: `React 19 + TypeScript + Vite`
- **状态管理**: `Zustand`
- **数据流同步**: `TanStack Query (React Query)`
- **动效库**: `Framer Motion`
- **解码播放内核**: `mpv`

---

## 项目结构

```text
apps/desktop         React 前端与 Tauri 桌面外壳
packages/types       公共媒体与播放数据类型
packages/emby-client Emby API 接入层
packages/player-bridge Tauri 与 mpv 播放器进程通信桥接包
packages/state       公共 Zustand 状态管理
packages/core        共享业务逻辑与辅助方法
tools/mpv            项目内置的 mpv 播放器运行资源
assets               静态资源
docs                 项目设计文档
```

---

## 开发与构建指南

### 1. 安装依赖

```powershell
npm install
```

### 2. 运行网页预览

```powershell
npm run dev
```

### 3. 运行 Tauri 桌面客户端

如果在当前终端环境无法直接访问 `cargo`，请先通过带有 Rust 的终端设置如下环境变量并启动：

```powershell
# 设置 Rust 临时环境变量
$env:RUSTUP_HOME = "D:\soft\Rust\rustup"
$env:CARGO_HOME = "D:\soft\Rust\cargo"
$env:PATH = "D:\soft\Rust\cargo\bin;" + $env:PATH

# 启动桌面外壳
npm run dev:desktop --workspace @veyra/desktop
```

### 4. 构建 Windows 生产环境安装包

编译完成后，会在 `apps/desktop/src-tauri/target/release/bundle/` 下生成 `.exe` 和 `.msi` 两种格式的安装程序。

```powershell
# 设置 Rust 临时环境变量
$env:RUSTUP_HOME = "D:\soft\Rust\rustup"
$env:CARGO_HOME = "D:\soft\Rust\cargo"
$env:PATH = "D:\soft\Rust\cargo\bin;" + $env:PATH

# 运行打包
npm run build:desktop --workspace @veyra/desktop
```
