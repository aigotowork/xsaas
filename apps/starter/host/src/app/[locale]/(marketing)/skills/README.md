# 产品 Skill 展示页

在 `/skills` 展示已发布产品 Skill 的用途、版本、内容预览与下载。

页面消费 PUBLIC_SKILLS 及 getPublicSkillDownloadUrl，代码复制由公共 AgentCodeBlock 提供；下载由独立机器路由承接。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | Skill 元数据、预览、下载与接入链接 |

发布清单见[公共 Skill 声明](<../../../../../../../../packages/saas-server/src/modules/public-site/skills.ts>)；下载处理见[agent-skills 路由](<../../../agent-skills/README.md>)。
