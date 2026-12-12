# 云端部署

## Netlify

项目配置会运行 `npm run build` 并发布 `public/`，由 `netlify/functions/files.js` 服务文件接口。未设置 Supabase 环境变量时，Netlify 使用站点级 Blobs 存储，发布新版本后会继续使用同一存储。配置过 Supabase 的项目继续使用 Supabase。

```sh
npm ci
npm run build
npx netlify-cli deploy --prod --no-build
```

命令目标应为当前本地目录已关联的站点。发布后打开首页并确认 `/api/files` 返回 JSON，编辑和保存文档后刷新验证持久化。也可在发布前用不带 `--prod` 的部署创建预览。站点级 Blobs 由同一个站点的部署共享。

## Supabase 与 Vercel

Vercel 使用 Supabase，Netlify 也可显式配置使用它。将 `SUPABASE_URL` 和 `SUPABASE_ANON_KEY` 设置在函数运行环境，后者可填 publishable key 或旧版 anon key。必须同时配置两个值。

在 Supabase SQL Editor 执行 [supabase-setup.sql](../supabase-setup.sql)。从旧版升级时重复执行即可补齐目录字段及约束。已有记录会保留，删除目录时数据库会按 `parent_id` 级联删除子项。

## 数据访问

默认部署是匿名共享工作区。拥有站点访问权限的人可以读取和修改共享文档。浏览器中的旧版缓存和待恢复草稿会优先在本机保留，显式点击保存才会上传标记为待恢复的内容。
