# 语义 SVG 适配

将一份向量素材定义同时暴露为 React SVG 组件与可查询的 `.asset` 元数据。

素材族使用 semanticVector 建立绑定，组件消费者传递 SVG props/ref；主题解析复用 [resolveAsset](../resolve.ts)。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | SemanticIcon 契约、显式 theme 输入和组件适配 |
| [vector.test.tsx](vector.test.tsx) | SVG props/ref、素材定义与资源族绑定的一致性验证 |

主机持有主题状态；省略 theme 使用默认绑定。解析与可访问性边界见 [素材契约](../README.md)。
