# 首屏资源提示

从 Vinext 构建资源图解析每个页面都需要的脚本和根样式，生成有界 preload Link 值。

[Worker](../../../../../apps/starter/host/worker-entrypoint.ts)在需要 HTML 资源提示时惰性导入；结果按 isolate 复用，资源名由构建图提供。

| 路径 | 职责 |
| --- | --- |
| [critical-preload-links.ts](<critical-preload-links.ts>) | 查找根 shell 样式及 Vinext 启动模块并生成提示 |

热路径约束见[Worker 包体指南](../../../../../docs/runtime/worker-hot-path-and-bundle-size.md)，资源图由 Vinext 运行时拥有。
