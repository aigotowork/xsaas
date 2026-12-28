# 基础与公共类专项验证宿主

独立挂载[基础画布](../README.md)、共享 TokenVisual 和[公共类画布](../../recipes/README.md)，供 token、草稿、实际 CSS 几何与窄屏行为的定向浏览器检查使用。

| 文件 | 职责 |
| --- | --- |
| [index.html](index.html)、[harness.tsx](harness.tsx) | 挂载两类画布及紧凑视觉检查器，暴露 catalog API 和测试输入 |
| [server.mjs](server.mjs) | 复用工作台 Vite 配置，启动带专属缓存的本地宿主 |
| [verify.mjs](verify.mjs) | 对照生产 CSS 核验 token 覆盖、草稿校验/往返和公共类交互 |
| [visual.mjs](visual.mjs) | 检查实际样式、长度/引用传播、视觉样本和窄屏布局并输出观察报告 |

检查脚本消费已启动的专项预览，报告与日志由运行时输出到临时或执行证据目录。整体能力与聚合验证从[工作台入口](../../../../README.md)进入；本目录说明维护源码，不声明历史结果仍代表当前源码。
