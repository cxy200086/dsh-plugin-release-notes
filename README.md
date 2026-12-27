# dsh-plugin-release-notes

English | [中文](#中文)

A DeepSeek Harness (DSH) plugin that shows the release notes of the newest DeepSeek Harness version right inside the app.

## Features

- **Hover tooltip.** Hover the **新版本 / New version** button in DeepSeek Harness and a draggable popover shows the release notes of the latest DeepSeek Harness GitHub Release.
- **Safe Markdown rendering.** Headings, lists, quotes, code blocks and a small subset of inline Markdown are rendered without raw HTML.
- **No disk writes.** Answers are cached in memory for five minutes only.
- **Two host routes** (for plugin authors and the DSH plugin detail page):
  - `POST /api/dsh-release-notes` — returns `{ status: 'found', version, markdown }` for the newest non-draft DeepSeek Harness GitHub Release.
  - `POST /api/plugin-release-notes` with body `{ "name": "<npm package>", "version": "<installed version>" }` — if the npm package has a newer version, returns its `CHANGELOG.md` (from jsDelivr, unpkg or npmmirror) or the body of the matching GitHub Release tagged `v<version>` / `<version>`.

## Requirements

- DeepSeek Harness `0.4.0-rc.1` or newer (`engines.dsh`: `^0.4.0-rc.1`).
- Network access to `api.github.com` (and to the npm registry / CDNs for the plugin release-notes route).

## Install

From GitHub:

```sh
dsh plugin add github:cxy200086/dsh-plugin-release-notes
```

Or install it from the DSH plugin market after it has been listed.

Then enable **更新说明提示 / Release notes tooltip** on the Plugins page if it is not enabled automatically.

## How it works

- `index.js` is the host half. It registers the two authenticated fetch routes and resolves release notes from public sources.
- `client.js` is the browser half. It registers a `shell.overlay` slot and listens for hovering the "新版本 / New version" button.
- `cordis.patch.yml` inserts the `plugin-release-notes` row.

## Uninstall

Disable or remove the plugin from the Plugins page.

## License

MIT

---

## 中文

一个 DeepSeek Harness（DSH）插件：在应用内直接看最新版本的更新说明。

### 功能

- **悬停提示**：把鼠标停在 DeepSeek Harness 的「新版本」按钮上，会弹出一个可拖动的浮窗，显示最新 DeepSeek Harness GitHub Release 的更新说明。
- **安全渲染**：标题、列表、引用、代码块和部分行内 Markdown 直接渲染，不执行原始 HTML。
- **不写磁盘**：结果只在内存里缓存 5 分钟。
- **两条 Host 路由**：
  - `POST /api/dsh-release-notes`：返回最新的非草稿 DSH GitHub Release 更新说明。
  - `POST /api/plugin-release-notes`，请求体 `{ "name": "<npm 包名>", "version": "<已装版本>" }`：如果 npm 上有更新的版本，返回它的 `CHANGELOG.md` 或对应 GitHub Release 的正文。

### 安装

```sh
dsh plugin add github:cxy200086/dsh-plugin-release-notes
```

收录进插件市场后也可以直接从市场安装。装好后在「插件」页找到 **更新说明提示 / Release notes tooltip** 并确认启用。

### 要求

- DeepSeek Harness `0.4.0-rc.1` 及以上。
- 能访问 `api.github.com` 以及 npm registry / CDN。
