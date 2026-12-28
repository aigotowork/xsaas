# 首页预览与交互场景

供 Storybook 展示首页区块在多语言、主题、复制与动效偏好下的行为。

全局 Storybook 配置发现 stories 与 MDX；预览复用父目录生产组件，fixture 提供目录消息及环境，不代替真实页面路由验证。

| 路径 | 职责 |
| --- | --- |
| `landing.feature.mdx` | Storybook 原生场景指南：访客阅读路径、场景义务与证据边界 |
| [landing.stories.tsx](<landing.stories.tsx>) | 完整区块、多语言、暗色及状态画廊 |
| [landing.fixture.ts](<landing.fixture.ts>) | 语言目录与主题环境 |
| [landing.preview.tsx](<landing.preview.tsx>) | 生产区块预览和环境画廊组合 |
| [cta.stories.tsx](<cta.stories.tsx>) | 复制成功、反馈复位及拒绝后重试 |
| [faq.stories.tsx](<faq.stories.tsx>) | 问答展开、切换和键盘交互 |
| [deploy-terminal.stories.tsx](<deploy-terminal.stories.tsx>) | 常规及减弱动效场景 |

生产区块入口见[landing](<../README.md>)；场景发现配置见[Storybook 配置](<../../../../../../../../../../tools/storybook/main.ts>)。
