# 墨页 · Markdown 编辑器

墨页是在浏览器中直接排版和编辑 Markdown 的单栏工作区。文档始终以 Markdown 保存，可切换到源码或阅读视图。使用侧栏管理文件、搜索文件名，或通过大纲跳到文档标题。

## 运行

使用 Node.js 24。

```sh
npm ci
npm start
```

打开 [http://localhost:3000](http://localhost:3000)。`npm start` 会先构建前端。`npm run dev` 会监听前端源码，修改后可刷新浏览器。运行 `npm test` 可构建前端并执行测试。

| 环境变量 | 用途 | 默认值 |
| --- | --- | --- |
| `PORT` | 本地端口 | `3000` |
| `DATA_FILE` | 本地 JSON 数据路径 | `./data/files.json` |

可以复制 [.env.example](.env.example) 为 `.env` 自定义配置。已有的旧版 `/data/files.json` 会继续使用，也可通过 `DATA_FILE` 指定路径。

## 编辑与导出

- 从左上角的「文件、编辑、段落、格式、视图、主题、帮助」菜单执行命令。格式工具栏可在「视图」中打开。菜单支持方向键导航和 Esc 关闭。
- 在富文本视图设置标题、文字格式、列表和引用，或插入和编辑表格、链接、图片、代码块和公式。编辑菜单提供文档内查找替换和复制为 Markdown。
- 视图菜单提供侧栏、大纲、全屏和文档缩放。主题菜单可切换浅色、暖纸、深色和石板主题。
- 双击代码块可设置代码语言。标记为 `mermaid` 的围栏代码在阅读模式渲染为图表。
- 在源码模式可原样编辑 Markdown。检测到 YAML 前置元数据、脚注、引用式链接定义或原始 HTML 时，编辑器保留源码，避免富文本转换丢失这些标记。旧版浏览器文件和待同步草稿可在本机继续打开。
- 支持导出 Markdown、HTML，以及使用浏览器打印对话框保存 PDF。

| 快捷键 | 操作 |
| --- | --- |
| Ctrl/Cmd + / | 切换富文本与源码 |
| Ctrl/Cmd + S | 保存 |
| Ctrl/Cmd + Shift + S | 导出 Markdown |
| Ctrl/Cmd + O | 导入文档 |
| Ctrl/Cmd + N | 新建文档 |
| Ctrl/Cmd + F | 查找当前文档 |
| Ctrl/Cmd + H | 查找与替换 |
| F3 / Shift + F3 | 查找下一个 / 上一个匹配 |
| F8 | 切换专注模式 |
| F9 | 切换打字机模式 |
| F10 | 聚焦菜单栏 |

## 项目结构

| 路径 | 职责 |
| --- | --- |
| `public/index.html` | 页面入口 |
| `src/browser/` | 编辑器、工作区、文件导航和前端样式 |
| `scripts/` | esbuild 构建与本地开发 |
| `server.js`、`src/server/` | 本地服务与共用 API |
| `src/storage/` | JSON、Netlify Blobs 和 Supabase 存储 |
| `netlify/functions/`、`api/` | Netlify、Vercel 函数入口 |

云端配置见[部署指南](docs/deployment.md)。接口见[API 文档](docs/api.md)。提交规则见[贡献指南](CONTRIBUTING.md)。
