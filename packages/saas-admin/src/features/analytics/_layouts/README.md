# 分析页面布局

排列分析状态、筛选、场景导航和当前内容，适配宽屏侧栏与窄屏选择。

[AnalyticsScreen](<../analytics-screen.tsx>) 注入各区域；AntD token 与本地 CSS 负责网格和滚动，场景选择与读取留在调用方。

| 路径 | 职责 |
| --- | --- |
| [analytics-frame.tsx](<analytics-frame.tsx>) | status/controls/navigation/children 区域布局 |
| [analytics-frame.scss](<analytics-frame.scss>) | 零最小宽度网格和响应式内容区域 |
| [analytics-frame.tokens.scss](<analytics-frame.tokens.scss>) | 导航与配方区域的尺寸、文本节奏及 AntD large 断点；Sass 在构建期解析媒体条件 |

内容组件见 [分析组件](<../_components/README.md>)；工作区状态说明见 [分析入口](<../README.md>)。
