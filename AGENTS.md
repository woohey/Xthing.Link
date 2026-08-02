# AGENTS.md

本文件是 Xthing.Link 仓库内 AI 开发代理的工作约定。目标是保持静态站架构、PocketBase 内容真相、公开仓库安全和阿里云部署事实一致。

## 1. 架构边界

- Astro 保持纯静态输出；禁止引入 SSR adapter、hybrid output 或常驻 Node Web 进程。
- Nginx 直接托管 `dist/`；运行时动态请求只允许明确的 `/api/` PocketBase 或独立项目反向代理。
- React 只作为必要的交互 island，不把全站改造成 SPA。
- 公共视觉系统继续复用 `BaseLayout`、`Nav`、现有 design tokens 和组件类名。

## 2. 内容真相源

- PocketBase 是 posts、projects 和 platforms 的唯一内容真相源。
- `src/content/blog/*.md` 与 `src/content/projects/*.md` 是构建前同步的 gitignored 临时文件，禁止手工编辑或提交。
- 修改项目介绍、状态、在线体验 URL 或仓库 URL 时，通过 PB Admin 更新，再运行同步/构建验证。
- PocketBase collection schema 已锁定；不要通过不完整 PATCH 覆盖 fields。字段调整只在 Admin UI 经过备份后执行。

## 3. 安全红线

- 本仓库是公开仓库。密码、token、API key、Basic Auth、webhook secret、Cookie、私钥和真实 `.env` 不得进入代码、文档、示例、日志或测试 fixture。
- `pocketbase/`、`pb_data/`、SQLite DB/WAL/SHM 都是服务器运行状态，禁止 Git 跟踪。
- 服务器 secret 只通过 root-only EnvironmentFile、systemd credentials 或同等 secret manager 注入；`.env.example` 只保留空入口。
- webhook receiver 必须只监听 loopback、强制至少 32-byte secret、限制 body、使用恒定时间比较，并且日志不回显 header/body。
- 提交前运行 `npm run security:source`；命中时只报告路径、行号和规则，不复制疑似值。
- 如果凭据曾进入公开 Git 历史，删除当前文件不等于修复；必须轮换凭据，并单独评估仓库历史清理。未经 Owner 明确授权不重写 Git 历史。

## 4. 构建与验证

```bash
npm ci
npm test
npm run security:source
npm run build
```

- `npm run sync` 从 `POCKETBASE_URL` 拉取已发布内容并生成临时 collection 文件。
- `npm run build` 先同步再执行 Astro build；同步失败必须阻断构建。
- `npm run dev` 同样先同步。`astro preview` 读取上一次 `dist/`，内容变化后必须重新 build。
- 用户可见流程需要浏览器验证桌面与移动端、链接、console 和横向溢出。

## 5. 部署边界

- 主站部署于阿里云服务器，Nginx 托管 Astro 静态文件并反代 PocketBase。
- `/api/` 保留给 PocketBase，`/_/` 保留给受额外认证保护的 PB Admin。
- 独立应用必须使用不冲突的显式前缀；HLMGraph 固定 `/HLMGraph/`，见 `docs/plans/2026-08-01-hlmgraph-subpath-integration.md`。
- xthing.link 在承载登录、邀请或用户数据前必须启用有效 HTTPS，并将 HTTP 重定向到 HTTPS。
- Nginx 变更必须先 `nginx -t`，再 reload；失败时保持旧配置，不中断主站。
- 服务器路径、服务名和非敏感拓扑写入部署文档；账号、口令和 secret 不写入仓库。

## 6. PocketBase 工作流

- posts：`draft` 不发布，`published` 才进入构建。
- projects：slug 使用小写；媒体放在 `public/media/<slug>/`，正文引用站点根路径。
- deployType：
  - `static-deployed`：独立在线体验；
  - `embedded`：站内交互 demo；
  - `github-only`：只展示可公开访问的仓库；
  - `planned`：规划或历史档案。
- 私有 GitHub 仓库不应出现在公开项目页；只有公开可访问的 repoUrl 才展示。

## 7. 现有服务器进程

| 进程 | 监听边界 | 职责 |
|---|---|---|
| Nginx | 公网 80/443 | 静态站、TLS、路由与反向代理 |
| PocketBase | loopback | 内容数据库与 Admin/API |
| webhook receiver | loopback | 经认证接收内容变更并触发静态构建 |

真实端口、凭据和 EnvironmentFile 由服务器配置管理，不在本文档登记。

## 8. 修改原则

- 非琐碎任务先计划，写清目标、范围、验收、验证和明确不做什么。
- 保留工作区中的用户修改；不使用破坏性 Git 命令覆盖它们。
- 按最小用户价值切片修改，不顺手重构无关代码。
- 修根因并覆盖空状态、失败路径、权限拒绝与回滚。
- 产品、架构、内容模型或部署事实变化时同步 README、相关 plan 和本文件。
