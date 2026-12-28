# 反馈详情入口

按反馈 ID 读取详情、联系记录和当前列表范围，组合处理与联系面板。

[反馈列表](<../feedback-list.tsx>) 导航至此；页面授权后调用反馈服务，缺失对象映射为 notFound。界面复用父目录 detail-panel 和 contact-panel。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 反馈与联系分页读取、输入校验、返回链接及详情组合 |

面板分工见 [反馈工作区](<../README.md>)；状态和跨渠道联系合同见 [反馈服务](<../../../../../saas-server/src/modules/feedback/README.md>)。
