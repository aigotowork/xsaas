# 原生 SaaS 领域

按业务对象拥有服务、值、规则和持久化。调用者从所需领域的原生入口取得具名能力；[装配层](../composition/README.md) 选择实际资源和请求/任务寿命，领域不选择另一个领域的默认实例。

| 目录 | 职责 |
| --- | --- |
| [identity](identity/README.md)、[account](account/README.md) | 原生认证、会话身份、个人资料、恢复和账户管理 |
| [teams](teams/README.md)、[workspaces](workspaces/README.md) | 实时成员/角色、邀请、工作区归属与个人租户 |
| [api-keys](api-keys/README.md)、[oauth](oauth/README.md) | 机器凭据、授权、连接应用与生命周期 |
| [billing](billing/README.md)、[promotion](promotion/README.md) | 商业定义、支付/资产/用量及营销参与与奖励 |
| [cms](cms/README.md)、[content](content/README.md) | 内容编辑/发布、导航、媒体与来源统一读取 |
| [seo](seo/README.md)、[public-site](public-site/README.md) | 页面事实、搜索输出及公开发现文档 |
| [email](email/README.md)、[notifications](notifications/README.md)、[feedback](feedback/README.md) | 邮件、通知与反馈各自的接受、投递和读取行为 |
| [communications](communications/README.md) | 通信领域复用的有界输入声明 |
| [analytics](analytics/README.md)、[ai](ai/README.md) | 已同意事实的投递与显式 AI provider 能力 |
| [administration](administration/README.md)、[diagnostics](diagnostics/README.md) | 员工操作、管理聚合与有界数据库诊断 |
| [configuration](configuration/README.md) | 共享配置解析/投影及运营覆盖表声明 |
| [api](api/README.md) | 传输边界复用的 wire schemas |
| [external-resources](external-resources/README.md)、[assets](assets/README.md) | 纯外部资源动作解析和宿主构建资源提示 |
| [scheduler](scheduler/README.md)、[maintenance](maintenance/README.md) | 延迟任务、事件编排和有界保留清理 |
| [AGENTS.md](AGENTS.md) | 修改规则、契约方向及请求作用域约束 |

Repo 拥有查询和原子写入；storage 声明由 [基础 schema](../runtime/storage/schema.ts) 汇总后交应用选择，迁移历史仍属于应用。跨领域用例只接收需要的原生能力，不能在 transport 复制规则或把多个写入假定为通用事务。操作注册和生成进入 [contracts](../contracts/README.md)，结构约定见 [模块设计](../../../../docs/engineering-governance/module-design.md)。
