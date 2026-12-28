# 首页区块

将模板介绍、技术栈、能力、仓库操作和常见问题组合成首页。

marketing 首页消费这些生产组件；Hero 内嵌示意终端，FAQ 读取共享问题定义；Storybook 场景复用同一批区块。

| 路径 | 职责 |
| --- | --- |
| [hero.tsx](<hero.tsx>) | 主介绍、仓库星标和演示入口 |
| [deploy-terminal.tsx](<deploy-terminal.tsx>) | 按动效偏好呈现示意部署终端 |
| [stack.tsx](<stack.tsx>) | 按分组展示技术栈 |
| [features.tsx](<features.tsx>) | 本地化能力卡片 |
| [cta.tsx](<cta.tsx>) | 复制仓库命令和结果反馈 |
| [faq.tsx](<faq.tsx>) | 共享 FAQ 定义的折叠问答及答案渲染 |
| [scenarios/](<scenarios/README.md>) | Storybook 环境、交互场景与场景指南 |

页面装配见[首页入口](<../../page.tsx>)；问答内容结构见[FAQ 定义](<../../../../../../../config/constants/public-site/faq.ts>)。
