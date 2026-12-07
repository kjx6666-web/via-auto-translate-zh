# Via 自动翻译为中文

> 一款轻量、零依赖的 Via 浏览器油猴脚本：打开非中文网页自动翻译为简体中文，右下角悬浮球一键切换原文 / 译文。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Via Browser](https://img.shields.io/badge/Via%20Browser-✓-green.svg)](https://viayoo.com/)
[![Userscript](https://img.shields.io/badge/Userscript-Tampermonkey%20%7C%20Via-orange.svg)](https://raw.githubusercontent.com/kjx6666-web/via-auto-translate-zh/main/auto-translate-zh.user.js)

## ✨ 核心特性

- **自动识别非中文网页**：通过 `lang` 属性与正文中文占比双重判断，中文页面不打扰、直接跳过。
- **彩云小译批量接口**：原生支持数组批量翻译，一次请求翻译多段文本，速度快、延迟低。
- **悬浮球一键切换**：右下角「译」/「原文」悬浮球，点一下切换译文与原文，状态一目了然。
- **支持瀑布流 / SPA 动态网页**：`MutationObserver` 监听 DOM 变化，新加载的内容自动补翻。
- **轻量零依赖**：单文件脚本，无任何外部依赖；`GM_xmlhttpRequest` 与原生 `fetch` 双模式请求，Via 浏览器完美兼容。
- **尊重不翻译标记**：自动跳过 `translate="no"` 属性与 `notranslate` 类名的元素，以及代码、表单、脚本等无需翻译的节点。
- **友好的限流提示**：接口返回 `429` 或网络超时时，悬浮球短暂显示「限流」/「超时」，3 秒后自动恢复为「译」，点一下即可重试。

## 🚀 一键安装

点击下方链接，Via 浏览器 / Tampermonkey 会自动识别并提示安装：

👉 **[点击安装 auto-translate-zh.user.js](https://raw.githubusercontent.com/kjx6666-web/via-auto-translate-zh/main/auto-translate-zh.user.js)**

> 脚本已配置 `@updateURL` / `@downloadURL`，后续发布新版本后，油猴插件会自动检查更新。

## 📱 Via 浏览器导入步骤

1. 打开 Via 浏览器，点击右下角菜单 → **设置** → **脚本**（脚本管理）。
2. 点击 **添加脚本**（或右上角 `+`）。
3. 选择 **从链接导入**，粘贴上面的 Raw 直链；或选择 **粘贴代码**，将 `auto-translate-zh.user.js` 的全部内容粘贴进去。
4. 保存并启用脚本，刷新任意非中文网页即可自动翻译。

> 提示：首次使用时，Via 可能会弹出网络访问授权，请允许脚本访问 `api.interpreter.caiyunai.com`。

## 🔑 自定义 API Token（推荐）

脚本内置的是彩云小译官方公开测试 Key（`3975l6lr5pcbvidl6jl2`），所有人共用，**高峰期可能遇到公共限流**（悬浮球显示「限流」）。替换为自己的 Token 后更稳定：

1. 打开 [彩云小译开放平台](https://platform.caiyunapp.com/) 注册并登录账号。
2. 在控制台创建一个翻译应用，复制你的 Token。
3. 用文本编辑器打开 `auto-translate-zh.user.js`，找到顶部的 `CONFIG` 配置区：
   ```js
   const CONFIG = {
     // 替换为自己的彩云小译 Token
     TOKEN: '你的 Token',
     // ……
   };
   ```
4. 保存后重新导入脚本即可。

> 只改 `TOKEN` 这一行，其他配置（批量大小、超时、中文占比阈值等）都已给出中文注释，按需调整。

## ⚙️ 配置说明

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `API_URL` | 彩云小译批量接口 | 翻译服务地址 |
| `TOKEN` | 公开测试 Key | 建议替换为自己的 Token |
| `TRANS_TYPE` | `auto2zh` | 自动检测原文 → 简体中文 |
| `MAX_CHARS` / `MAX_ITEMS` | `1200` / `15` | 单批最大字符数 / 文本节点数 |
| `TIMEOUT_MS` | `8000` | 单次请求超时（毫秒） |
| `CHINESE_RATIO` | `0.35` | 中文占比阈值，超过则判定为中文 |
| `DEBOUNCE_MS` | `600` | 新节点防抖延迟（毫秒） |
| `ERROR_TIP_MS` | `3000` | 报错提示自动恢复时间（毫秒） |

## ❓ 常见问题

- **悬浮球显示「限流」怎么办？** 公开测试 Key 被多人共用触发了并发限流，等 3 秒后点一下悬浮球重试；长期使用建议替换为自己的 Token。
- **悬浮球显示「超时」怎么办？** 网络波动或接口响应慢，3 秒后点一下悬浮球重试。
- **中文页面为什么没有反应？** 脚本检测到页面已是中文时会主动跳过，这是正常行为。
- **部分内容没有翻译？** 代码块、输入框、`translate="no"` / `notranslate` 标记的内容会被主动跳过；动态加载的内容会在 600ms 防抖后自动补翻。

## 📄 开源协议

本项目采用 [MIT License](LICENSE) 开源，欢迎 Star、Fork 与提交 PR。
