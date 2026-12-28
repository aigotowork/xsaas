# 公开产品技能分发

为客户端提供已发布产品 Skill 的机器下载路径。

skills 与 integrations 页面通过公共 Skill 清单生成下载 URL；请求沿名称与固定文件名子路由进入处理器。

| 路径 | 职责 |
| --- | --- |
| [[skill]/](<[skill]/README.md>) | 按已发布技能名选择下载入口 |

展示入口见[skills 页面](<../[locale]/(marketing)/skills/README.md>)；发布来源见[公共 Skill 声明](<../../../../../../packages/saas-server/src/modules/public-site/skills.ts>)。
