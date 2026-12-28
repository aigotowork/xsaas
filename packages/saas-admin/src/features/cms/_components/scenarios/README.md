# CMS 浏览器场景支持

只为拥有者内的真实组件 stories 提供有限数据和运行上下文；生产入口不导入本目录。

| 文件 | 职责 |
| --- | --- |
| [cms.fixture.ts](<cms.fixture.ts>) | 从集合、导航键和默认语言配置派生的固定条目、标签、媒体、版本和导航记录。 |
| [cms-scenario.preview.tsx](<cms-scenario.preview.tsx>) | 真实 AdminConsoleProvider、明暗主题、内存 nuqs、写后反馈和可释放的 Data Router；断言读取同一消息目录。 |
| [cms-actions.mock.ts](<cms-actions.mock.ts>) | 保留全部生成 CMS Actions 的原生类型，仅由 Storybook 宿主精确替换；共享宿主在每个场景前重置为显式拒绝，场景 beforeEach 只配置自身有限响应；本目录不重复全局重置策略。 |

场景使用真实组件、原生 safe-action hooks 和 Storybook 的 a11y error 门控。剪贴板、网络、数据库、AI 和媒体存储的真实行为不由这些替身证明。桌面/窄屏、自动扫描、incomplete 人工项和真实应用验证的区别见 [Storybook 宿主](<../../../../../../../tools/storybook/README.md>)。

明暗主题复用生产运行时的 `ThemeProvider` 适配器及其客户端脚本类型策略，继续传入 `forcedTheme`。管理端 provider、nuqs、Data Router 和 Action 重置所有权保持原有组合；场景不复制 next-themes 的脚本策略。
