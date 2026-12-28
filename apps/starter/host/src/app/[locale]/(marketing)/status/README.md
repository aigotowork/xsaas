# 服务状态入口页

在 `/status` 提供外部状态服务、Worker 健康探针和排查资源入口。

页面消费 publicSiteConfig 的外部状态 URL；未配置时说明缺少外部监控。探针链接直接指向 `/_worker/health`，页面自身不执行健康探测。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 状态服务链接、未配置提示与排查步骤 |

状态地址见[公共站点配置](<../../../../../../config/public-site.ts>)；页面承诺边界见[公共站点设计](<../../../../../../../../docs/public-site/README.md>)。
