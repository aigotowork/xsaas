# 公共 CSS 类画布

由 shell 挂载，导入真实公共样式、后台页面/console 样式与滚动变体，展示可操作的局部样本而不引入业务服务。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 画布与 coverage 导出 |
| [recipes.tsx](recipes.tsx) | 排版、网格、后台与滚动场景及 AntD 宿主 |
| [coverage.ts](coverage.ts) | canonical 类/变体与样本的对应 |
| [recipes.scss](recipes.scss)、[recipes.tokens.scss](recipes.tokens.scss) | 样本布局和局部变量 |

公共类的精确声明归[生产样式](../../../../../packages/ui/src/styles/README.md)，token 值来自[基础模块](../foundations/README.md)。整体覆盖与限制见[工作台入口](../../../README.md)。
