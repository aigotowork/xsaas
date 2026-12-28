# 宿主浏览器分析传输

为宿主分析控制器提供 Google tag 的唯一实现与类型，Storybook 替身也引用同一类型来源。调用方先检查应用配置和显式同意，再供应已裁剪的页面上下文。

| 路径 | 职责 |
| --- | --- |
| [google-tag.ts](<google-tag.ts>) | tag 安装、ready、事件、页面更新及暂停/停止行为 |

安全页面参数来自[analytics browser](<../../../saas-server/src/modules/analytics/browser/README.md>)；宿主接入见[分析运行组件](<../../../../apps/starter/host/src/app/[locale]/_components/runtime/analytics/browser/README.md>)。
