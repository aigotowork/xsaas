# 技能 Markdown 下载

为 `/agent-skills/[skill]/SKILL.md` 返回已发布的产品 Skill 文本附件。

GET 把技能名与可选 version 交给 getPublicSkill；未知名称或版本返回纯文本 404，成功响应固定为 Markdown 附件。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 清单查找、404 与附件响应头 |

内容和版本由[公共 Skill 发布清单](<../../../../../../../../packages/saas-server/src/modules/public-site/skills.ts>)拥有；机器路径约束见[i18n 路由](<../../../../../../../../docs/i18n/routing.md>)。
