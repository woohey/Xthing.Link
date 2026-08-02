# Xthing.Link v2 架构

> 更新日期：2026-08-01

## 目标

Xthing.Link 使用“PocketBase 内容中枢 + Astro 静态构建 + Nginx 发布”的最小架构：写作与项目内容可持续更新，但公网 Web 保持纯静态、易恢复且无需 SSR。

## 当前拓扑

```text
Obsidian / PB Admin
        |
        v
PocketBase (loopback, content source of truth)
        |
        +-- authenticated webhook --> rebuild receiver (loopback)
        |                                  |
        +-- build-time read ---------------+--> npm run build --> dist/
                                                        |
                                                        v
                                              Nginx HTTP/HTTPS
```

Nginx 路由边界：

- `/`：Astro `dist/` 静态主站；
- `/api/`：PocketBase REST API；
- `/_/`：受额外认证保护的 PocketBase Admin；
- `/Aquaworld/`：独立静态应用；
- `/HLMGraph/`：反向代理到使用相同 basePath 构建的 Render Web。

## 核心原则

1. Astro 保持静态输出，不引入 SSR adapter。
2. PocketBase 是 posts/projects/platforms 唯一内容真相；生成 Markdown 不进入 Git。
3. 公开 GitHub 仓库只管理源码和无敏感配置合同，不跟踪 PB 数据库、WAL/SHM、`.env` 或 secret。
4. 内容更新通过受认证的 loopback webhook 触发构建；receiver 缺少 secret 时必须拒绝启动。
5. 独立应用用显式子路径隔离，不抢占 PocketBase `/api/`。

## 内容模型

### posts

包含 title、slug、content、description、pubDate、updatedDate、tags、series、featured、status、cover 与 source。只有 published 内容进入站点构建。

### projects

包含 name、slug、description、status、deployType、repoUrl、demoUrl、stack、screenshots 与 order。公开项目页只展示可访问链接；私有仓库 URL 留空。

### platforms

记录外部分发链接。SyncFlow 尚未成为运行依赖，当前仍由运营手工维护。

## 构建合同

```bash
npm run sync
npm test
npm run security:source
npm run build
```

`sync-from-pb.mjs` 从 `POCKETBASE_URL` 读取内容，覆盖 gitignored 的 `src/content/blog/` 与 `src/content/projects/` 临时文件。读取失败、schema 不匹配或生成失败必须返回非零退出码并阻断 build。

## Webhook 合同

- 仅监听 loopback；
- secret 由 `WEBHOOK_SECRET` 注入，至少 32 bytes；
- 只接受 POST、固定 body 上限和 JSON；
- 使用恒定时间比较 header；
- 只处理 posts/projects；
- 不记录 header、body、凭据或内容正文；
- 构建互斥并对短时间变更去抖。

systemd 单元通过 root-only EnvironmentFile 注入配置。真实值不写在单元文件、仓库文档或 shell history。

## 安全恢复记录

2026-08-01 审计发现公开仓库曾跟踪 PocketBase runtime 数据，旧文档也曾包含运维凭据示例。当前源码基线删除这些值、停止跟踪 `pocketbase/` 并增加 `npm run security:source`。因为公开 Git 历史中的旧对象不会随普通提交消失，Owner 仍须在服务器轮换全部受影响凭据，并在确认备份与协作者影响后另行决定是否重写历史。

## HLMGraph

HLMGraph 子路径、HTTPS、Render 和 PB 项目记录的具体合同见 [2026-08-01 HLMGraph 子路径接入方案](2026-08-01-hlmgraph-subpath-integration.md)。

## 明确不做

- 不恢复 SSR/hybrid 架构；
- 不把 PocketBase 数据库作为 Git 内容备份；
- 不把真实凭据放入 `.env.example`；
- 不在未启用 HTTPS 时开放 HLMGraph 登录；
- 不自动重写公开 Git 历史。
