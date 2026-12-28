# 跨特性界面组合

集中维护认证、设置、公开站点与管理界面实际共用的接入说明、语言标记和验证码组合。应用提供消息与公开配置，基础图案和样式由 UI 拥有，服务端仍校验提交操作。

| 路径 | 职责 |
| --- | --- |
| [agent-connection/](agent-connection/README.md) | 根据所选应用的客户端声明展示 OAuth/API Key 接入、代码高亮和复制步骤 |
| [preferences/](preferences/README.md) | 用共享 locale 图案呈现语言标记 |
| [verification/](verification/README.md) | 按公开配置懒加载 Turnstile，向表单交付 token、失效及重置行为 |

业务表单与页面继续由 [所属特性](../README.md) 组合；新增共享交互前先确认消费者与接口兼容，基础视觉能力从 [UI](../../../../ui/README.md) 进入。
