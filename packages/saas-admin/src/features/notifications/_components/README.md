# 通知编辑与结果组件

组合通知收件人预览、发布命令、结果找回、发布历史和收件详情。

[管理首页](<../screen.tsx>) 使用 composer/records，详情页使用 detail；composer 用生成的 notification-admin Actions，sessionStorage 草稿键由已鉴权页面按管理员提供。

| 路径 | 职责 |
| --- | --- |
| [notification-composer.tsx](<notification-composer.tsx>) | 固定用户上下文、草稿、预览、发布与请求键结果找回 |
| [notification-records.tsx](<notification-records.tsx>) | 发布历史、详情导航和 cursor 翻页 |
| [notification-detail.tsx](<notification-detail.tsx>) | 通知内容、发布结果与收件范围/数量展示 |
| [notification-presentation.test.tsx](<notification-presentation.test.tsx>) | 表单、历史与详情的本地化呈现回归 |

操作合同见 [通知服务](<../../../../../saas-server/src/modules/notifications/README.md>)；URL 范围由 [navigation helper](<../navigation.ts>) 保持。
