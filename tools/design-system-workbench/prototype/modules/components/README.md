# 基础组件画布

由 shell 挂载，按生产分类浏览真实组件的常用状态与本地交互。预览消费生产组件，筛选和操作状态保留在工作台中。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 画布组件与 coverage 的导出 |
| [components-module.tsx](components-module.tsx) | 分类、搜索、状态卡片与主题/Intl 适配 |
| [catalog.ts](catalog.ts) | 生产源码、类别和预览实现的对应关系 |
| [preview-theme.tsx](preview-theme.tsx) | 将画布变量传递到 portal popup |
| [previews/](previews/README.md) | 按生产分类组织的真实状态与交互样本 |
| [components.scss](components.scss)、[components.tokens.scss](components.tokens.scss) | 画布布局与局部视觉变量 |
| [verification/](verification/README.md) | 专项预览宿主及浏览器检查，不是生产组件 |

生产组件用法见[组件入口](../../../../../packages/ui/src/components/README.md)，聚合检查由[工作台工具](../../../tools/README.md)拥有。

目录包含 Base UI 与原生 AntD 标签组件的真实样本；AntdTabs 的选择由本地 fixture 拥有，沿用画布 mode/values 和 AntD 原生交互。聚合与专项验证独立枚举生产模块，与每张卡片的 `data-design-source` 精确对照；Storybook、test/spec、fixture 和 preview 辅助文件不作为生产组件卡片计数。

内容分类消费真实 CmsIcon 与 CmsNavigationNodeIcon；本地可信 SVG 展示继承色、指定色、固定渐变和重复图标，导航样本保留组件拥有的页面／分组回退规则。该分类无需业务 provider 或远程读取。
