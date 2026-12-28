# 反馈提交页

在 `/feedback` 收集访客反馈并显示提交结果。

服务器页面供应元数据，客户端用共享反馈 schema、Turnstile 与 useAppAction 调用生成的 submitFeedbackAction。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 反馈页面入口与声明页元数据 |
| [feedback-form.tsx](<feedback-form.tsx>) | 反馈字段、验证码、提交与回执展示 |

投递规则与处理边界见[反馈工作流](<../../../../../../../../docs/communications/feedback.md>)；公开页外壳见[marketing 页面组](<../README.md>)。
