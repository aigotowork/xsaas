# 基础组件专项验证宿主

为[组件画布](../README.md)提供独立浏览器 fixture，直接挂载真实 ComponentsModule，并供应主题、模式、token 覆盖和选择回调；不启动工作台 shell。

| 文件 | 职责 |
| --- | --- |
| [index.html](index.html)、[main.tsx](main.tsx) | 挂载组件画布及主题/模式切换、编辑模拟输入 |
| [vite.config.mts](vite.config.mts) | 独立临时端口、源码 alias、Tailwind 和专属优化缓存 |
| [tsconfig.json](tsconfig.json) | fixture 与相关声明的局部类型检查范围 |
| [browser.mjs](browser.mjs) | 启动或连接预览，核对生产组件覆盖、真实交互、portal 主题与指定 ARIA 规则 |

浏览器脚本通过[共享来源发现](../../../../tools/component-sources.mjs)独立枚举生产组件，排除 Storybook、test/spec、fixture 和 preview 辅助文件，与实际样本来源精确匹配；heading 数量也由该发现结果决定，不读取手写 preview catalog 作为 expected。原生 AntD 标签样本覆盖方向键聚焦、Enter 激活、禁用语义和真实 tablist 归属。结束时关闭自建浏览器和服务。它与[工作台入口](../../../../README.md)所指向的聚合验证分别维护；这些源码的存在不表示检查已运行或通过。
