# 技能名称路由

将 `/agent-skills/[skill]` 的技能名传给固定 `SKILL.md` 下载入口。

App Router 提供 skill 参数；处理器只查公共发布清单，不以名称访问仓库文件。

| 路径 | 职责 |
| --- | --- |
| [SKILL.md/](<SKILL.md/README.md>) | 版本查询与 Markdown 附件响应 |

可用名称和版本见[公共 Skill 声明](<../../../../../../../packages/saas-server/src/modules/public-site/skills.ts>)；对外用途见[技能页](<../../[locale]/(marketing)/skills/README.md>)。
