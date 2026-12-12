# Markdown 编辑器

在浏览器中编辑和预览 Markdown，支持自动保存、文件夹树、跨文件夹搜索、导入和导出，以及浅色和深色主题。前端使用原生 JavaScript，本地文件由 Express 保存为 JSON，云端部署使用 Supabase。

## 本地运行

使用 Node.js 24 LTS。

```sh
npm ci
npm start
```

打开 [http://localhost:3000](http://localhost:3000)。开发时可以使用 `npm run dev` 监听服务端代码变化。运行 `npm test` 执行测试。

| 环境变量 | 用途 | 默认值 |
| --- | --- | --- |
| `PORT` | 本地 Express 端口 | `3000` |
| `DATA_FILE` | 本地 JSON 数据路径 | `./data/files.json` |

需要修改本地配置时，将 [.env.example](.env.example) 复制为 `.env`。如果已有旧版 `/data/files.json`，启动时会优先读取它；也可以通过 `DATA_FILE` 指定具体路径。首次打开空工作区时，页面会创建两篇示例文档。

## 使用

| 操作 | 方法 |
| --- | --- |
| 编辑或预览 | 点击工具栏的编辑或预览按钮，编辑时自动保存 |
| 新建文件或文件夹 | 打开「新建」，可先选择保存位置 |
| 搜索 | 在侧栏按文件名搜索，结果显示所在目录 |
| 保存 | Ctrl/Cmd + S |
| 导出 | Ctrl/Cmd + Shift + S |
| 导入 | Ctrl/Cmd + O |
| 新建 Markdown 文件 | Ctrl/Cmd + N |

Markdown 预览从 jsDelivr 加载固定版本的 Marked 与 DOMPurify，加载失败时显示源文本。

## 项目结构

| 路径 | 职责 |
| --- | --- |
| `public/` | HTML 页面、样式、编辑器逻辑和浏览器 API 客户端 |
| `server.js` | 本地服务启动入口 |
| `src/server/` | Express 应用和各运行环境共用的 API 逻辑 |
| `src/storage/` | 本地 JSON 和 Supabase 存储实现 |
| `api/`、`netlify/functions/` | Vercel 和 Netlify 的函数入口 |
| `supabase-setup.sql` | Supabase 初始化及旧库升级 |
| `test/` | API 和存储测试 |

云端部署和升级步骤见[部署指南](docs/deployment.md)。接口路径及字段见[API 文档](docs/api.md)。提交规则见[贡献指南](CONTRIBUTING.md)。
