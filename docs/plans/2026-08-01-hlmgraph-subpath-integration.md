# HLMGraph 子路径接入方案

> 日期：2026-08-01
> 状态：实施中；尚未形成互联网验收证据

## 目标

- `https://xthing.link/works/relgraph/` 继续作为项目介绍页。
- “在线体验”进入 `https://xthing.link/HLMGraph/`。
- xthing.link Nginx 只把 `/HLMGraph/` 反向代理到 Render Web；现有 `/api/` PocketBase、`/_/` Admin 和静态站不受影响。
- RelGraph Web 在构建时使用 `NEXT_PUBLIC_RELGRAPH_BASE_PATH=/HLMGraph`，所有 `_next`、BFF、OIDC 与邀请 URL 都留在该前缀内。

## 决策

采用同源子路径反向代理，不采用 iframe。RelGraph 的安全响应明确禁止被第三方 frame 嵌入；同源代理还能保持 HttpOnly session、精确 Origin/CSRF 和内容安全边界。Nginx 不剥离 `/HLMGraph`，由 Next `basePath` 原生识别。

Render API 继续使用独立公网 HTTPS 地址供 Web BFF 和 Authing lifecycle adapter 调用。浏览器业务请求只访问 `https://xthing.link/HLMGraph/api/relgraph/*`；它不会使用 xthing.link 根 `/api/`，因此不会与 PocketBase 冲突。

## 前置门禁

1. xthing.link 必须先启用有效 HTTPS，HTTP 全量 308 跳转 HTTPS。没有 TLS 时不得开启 OIDC、邀请或 Reader 登录。
2. 公开 Xthing.Link 仓库不得跟踪 PocketBase 数据、`.env`、凭据或固定 secret；已暴露过的 Admin、Basic Auth 和 webhook 凭据必须在服务器轮换。
3. Render Web 构建固定 `/HLMGraph` base path，健康检查为 `/HLMGraph/api/health`。
4. Authing callback 精确使用 `https://xthing.link/HLMGraph/api/auth/callback`；API CORS allowlist 使用 origin `https://xthing.link`。
5. Nginx 日志必须丢弃 callback query，不能记录 OIDC code/state、Cookie、Authorization 或请求正文。

## Nginx 接入

复制 `infra/nginx/hlmgraph-location.conf.example` 到 xthing.link HTTPS `server` 块，将 `RENDER_WEB_HOST` 替换为真实 Render Web hostname。执行：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

模板保留公开 URI，向 Render 使用服务 hostname 做 TLS SNI/Host 路由，并通过 `X-Forwarded-Host`/`Proto` 传递公开 origin。首次验收必须确认 Next 生成的登录跳转仍指向 xthing.link，而不是 Render hostname。

## PocketBase 项目记录

部署通过后，在 PB Admin 的 `projects` collection 更新 `relgraph`：

- `status = shipped`
- `deployType = static-deployed`
- `demoUrl = https://xthing.link/HLMGraph/`
- `repoUrl` 留空：HLMGraph 当前为私有仓库，不向公开页面展示不可访问链接

内容仍以 PocketBase 为唯一真相源，不手改 gitignored 的 `src/content/projects/relgraph.md`。保存记录后由 webhook 触发静态重建。

## 验收

- `/works/relgraph/` 显示“在线体验”，链接到 `/HLMGraph/`。
- `/HLMGraph` 规范化到 `/HLMGraph/` 或 Next 的 canonical 入口，页面、`/invite`、`/_next/*` 和 `/HLMGraph/api/health` 可用。
- 根 `/api/` 仍由 PocketBase 响应；根 `/api/health` 不被 RelGraph 接管。
- 登录、callback、refresh、logout、邀请兑换和 Reader 回答通过。
- 桌面与 390×844 无横向溢出、console error 或跨路径 404。
- Render 直连域名不作为对外 canonical URL；日志不含 callback query 或 secret。

## 回滚

1. PB 将 `relgraph` 恢复为 `wip` / `github-only` 并清空 `demoUrl`。
2. 从 Nginx HTTPS server 块移除 `/HLMGraph` 两个 location，执行 `nginx -t` 后 reload。
3. Render 服务保持关闭流量或暂停，不把应用退回无 basePath 构建来绕过问题。
