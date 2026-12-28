# 支持邮箱读取与诊断

向邮件管理能力提供支持会话、消息正文、原始邮件 / 附件流和配置诊断。由父级[邮件服务](../service.ts)注入同一调用范围的 D1、对象存储与时钟，管理入口先完成授权。

| 文件 | 职责 |
| --- | --- |
| [service.ts](service.ts) | 会话 / 消息分页、支持邮件可见性、保留期和下载内容选择 |
| [content.ts](content.ts) | 私有对象与正文文本读取及不可用结果处理 |
| [diagnostics.ts](diagnostics.ts) | 本地配置项和持久失败统计，保留远端设置未验证的状态 |

发送活动与尝试读取位于 [outbound](../outbound/README.md)；读取结果和内容流契约见 [contracts.ts](../contracts.ts)，隐私与生命周期见[邮件设计](../../../../../../docs/communications/email.md)。
