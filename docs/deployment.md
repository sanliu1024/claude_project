# 云端部署

## 配置 Supabase

1. 创建 Supabase 项目，并在 SQL Editor 执行仓库根目录的 [supabase-setup.sql](../supabase-setup.sql)。
2. 在平台的函数运行环境设置 `SUPABASE_URL` 和 `SUPABASE_ANON_KEY`。后者可填 publishable key 或旧版 anon key。
3. 此配置为匿名共享工作区。能够访问应用的用户可以读取、编辑和删除所有文件。请只在共享演示中使用这套权限。

## 部署平台

| 平台 | 项目设置 |
| --- | --- |
| Netlify | 导入仓库，使用根目录的 `netlify.toml`。构建使用 Node.js 24，函数运行版本可在平台环境变量中设置 `AWS_LAMBDA_JS_RUNTIME=nodejs24.x`。 |
| Vercel | 导入仓库，使用 Other 框架预设和 Node.js 24，保留仓库的 `vercel.json`。 |

部署后，访问首页并验证新建文件夹、在其中新建文档、保存、刷新和搜索。新建文档和文件夹可用一次性测试条目，验证后清理。

## 从旧版本升级

部署新版前，在已有 Supabase 项目重新执行 SQL 脚本。脚本可重复运行，会保留现有记录并补齐目录字段、父目录约束及索引。删除目录后，数据库按 `parent_id` 同时删除其下的文件和子目录。旧记录中已经缺失父目录的条目会被保留。

已有本地数据可继续使用原 JSON 文件。若要迁移位置，将原文件复制到目标路径，并设置 `DATA_FILE`。
