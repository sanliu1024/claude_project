# 贡献指南

使用 Node.js 24。在项目根目录运行 `npm ci` 安装依赖，运行 `npm test` 检查改动。修改编辑器时，在浏览器中确认新建、保存、搜索、重命名和删除流程。

提交遵循 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/v1.0.0/)，格式为 `<type>(<scope>): <description>`。范围可省略，描述使用简短的动词短语。

- `feat(editor): add file export` 用于新功能。
- `fix(storage): preserve nested folders` 用于修复。
- `refactor(api): share file routes` 用于重构。
- `docs: document local development` 用于文档。
- `test`、`ci` 和 `chore` 分别用于测试、持续集成和维护工作。

每个提交只包含同一目的的改动。提交前检查 `git diff --cached`，将 `.env`、本地数据和个人设置留在工作区。
