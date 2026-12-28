# 设计工作台浏览器入口

独立 Vite + React 页面与离线单文件 HTML 共用此实现。它消费生产设计系统源码，在本地画布中调整草稿并观察结果。

| 路径 | 职责 |
| --- | --- |
| [index.html](index.html)、[main.tsx](main.tsx) | 浏览器启动、所选应用品牌几何注入、React 根和全局预览样式 |
| [module-contract.ts](module-contract.ts) | 模块输入、token 选择与导航描述契约 |
| [shell/](shell/README.md) | 模块导航、主题草稿、检查器与导出 |
| [modules/](modules/README.md) | 基础、组件、公共类、编辑器和资产画布 |
| [preview.css](preview.css) | 生产设计系统样式的预览接入 |
| [vite.config.mts](vite.config.mts) | token 构建期注入、源码 alias 和独立构建 |
| [env.d.ts](env.d.ts)、[tsconfig.json](tsconfig.json) | 虚拟构建数据与前端类型配置 |

开发交付、生产来源与草稿边界从[工作台入口](../README.md)进入；构建产物由上层工具写入所选应用的 `.build/design-system-workbench/`。

`main.tsx` 从 `@xsaas/app/config/constants/logo.ts` 读取所选应用的规范几何，并在 shell 外挂载 [BrandMarkProvider](../../../packages/ui/src/assets/families/brand-mark.tsx)。Vite 已有的 application context alias 选择这些输入；开发和离线入口共用该组合，资产画布中的真实品牌图标因此沿用应用的路径、渐变与尺寸。消费完整品牌资产目录的应用必须提供这些 logo 常量，工作台不补默认几何或回退到其他应用。

## 原生上下文边界

全局品牌输入和局部状态各归实际消费者，独立模块预览也使用其自身的消息／运行时边界。

| 范围 | 已绑定的输入与上下文 |
| --- | --- |
| 共同根节点 | `BrandMarkProvider`：所选应用规范 logo 几何，供资产目录中的品牌样本使用 |
| 基础组件 | 所选 zh Validation/Sidebar 的 AppIntlProvider、画布主题上下文；fixture 自身提供 RHF Form/字段、Sidebar、Base UI、Tooltip 及 AntD 标签的原生组合 |
| 公共类 | 原生 ConfigProvider/App 与当前明暗模式，承载真实后台 Drawer |
| [编辑器](modules/editor/README.md) | 所选 zh Admin.Editor 的 AppIntlProvider → 生成描述符绑定的 EditorMessagesProvider → AntD ConfigProvider/App → TipTap EditorContext；弹层、节点视图和控件消费同一局部边界 |
| 资产、基础和动效 | 品牌源消费共同根几何；其余当前挂载来源无需附加应用 provider |

表单 fixture 的验证错误是本地文字，使用 RHF 原生字段上下文；UI 的 FormValidationProvider 是编码业务校验消息的可选适配，不是此 fixture 缺失的必需上下文。
