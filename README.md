![Uploading 截屏2026-12-21 02.01.13.png…]()
<img width="663" height="735" alt="截屏2026-12-21 01 53 30" src="https://github.com/user-attachments/assets/35368454-82ab-4a3f-9d96-509760756adb" />
# Gemini-Antigravity-Clarify

Smart clarifying questions for **Gemini Web** & **Antigravity** — ask before or after answering with configurable depth, focus presets, and minimal clickable option cards.

为 **Gemini 网页端** 与 **Antigravity** 打造的智能澄清追问工具：支持回答前/后提问、三档深度、多场景预设与极简可点击选项卡片。

---

## Features / 核心功能

- **3 Clarify Modes / 三种模式**: `Smart Clarify` (智能追问), `Always Clarify` (每次追问), `Off` (关闭).
- **Ask Before vs Ask After / 回答前与回答后提问**:
  - **Before (回答前提问)**: Output only clarifying options first; deliver the full answer after you submit.
  - **After (回答后提问)**: Give the full answer first, then append follow-up refinement options at the end.
- **3 Depth Levels / 三档强度**: `Brief` (1–2 Qs), `Normal` (2–3 Qs), `Detailed` (3–5 Qs).
- **7 Focus Presets + Custom / 场景预设**: General, Study & Exam, Coding & Tech, Writing, Research, Planning, Brainstorm, or Custom.
- **Bilingual UI / 中英双语**: One-click switch between 简体中文 and English, with light/dark theme adaptation.
- **No Floating Clutter / 极简无悬浮球**: All controls live inside the Chrome extension popup or the Antigravity left sidebar.

---

## Structure / 目录结构

```text
├── chrome-extension/     # Chrome Extension (Manifest V3) for gemini.google.com
└── antigravity-plugin/   # Antigravity Sidebar Plugin (MCP App + synced rule)
```

---

## Installation / 安装方式

### 1. Chrome Extension (`chrome-extension/`)
1. Open `chrome://extensions/` and enable **Developer mode** (开发者模式).
2. Click **Load unpacked** (加载已解压的扩展程序) and select `chrome-extension/`.
3. Open <https://gemini.google.com/> and configure settings from the extension popup.

### 2. Antigravity Plugin (`antigravity-plugin/`)
1. Copy `antigravity-plugin/` to `~/.gemini/config/plugins/gemini-clarify`.
2. Restart or refresh Antigravity, then open **Clarify** from the left sidebar to configure settings.

---

## License

[MIT](./LICENSE)
