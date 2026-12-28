---
schema: document
description: Design system workbench usage and offline delivery
---

# Design system workbench usage and offline delivery

> [Module entry](../../tools/design-system-workbench/README.md) · [Domain guidance](README.md)

统一检视、比较和调整设计系统。生产来源由 packages/ui/src/ 拥有；工作台消费真实组件、样式和资源，不维护第二份实现。独立 Vite 页面与单文件离线 HTML 使用同一 React 工作台。

| 模块 | 接入内容 |
| --- | --- |
| 基础 | 99 个运行时 tokens；default/ocean × light/dark；尺度、语义、派生引用、来源与用途；Sass 断点只读 |
| 基础组件 | 七类目录的全部 32 个组件模块；用途、源码、状态平铺、筛选与真实操作 |
| 公共类 | 27 个目录条目：基础样式、排版/网格、后台页面/console 选择器、15 种滚动衰减组合 |
| 编辑器 | 真实 TipTap 工具栏、节点、扩展、40 个 SVG 图标；编辑/节点静态/图标/契约四个视图 |
| 资产 | canonical inventory 的 156 个语义向量绑定；用途/类型/来源/许可、明暗对照、缺失与回退 |

Tab 是唯一模块导航；总览只在总览 Tab 出现。默认打开基础画布，按颜色、间距、尺寸、描边、圆角、字体、动效比较。样本与检查器复用相同视觉部件：留白/间隔用真实盒模型，尺寸用带倍率的标尺，圆角用轮廓，字号用实字样，动效用重放与时间线。

画布为主工作区；右侧合并视觉检查器与按需展开的变量目录。点击样本 → 调整数值/单位/滑块或 CSS 原值 → 查看真实变化；px/rem 切换仅转换显示，编辑后才覆盖引用。来源和引用收进详情，省去重复解释。窄屏检查器默认折叠，选中样本后展开到同一编辑器。

模块第一次打开后保持挂载，切换保留编辑内容、样文与选择。目录与画布独立滚动；矮窗口展开目录时，检查器让出列表空间。

| 入口 | 用途 |
| --- | --- |
| [设计与边界](../../tools/design-system-workbench/design.md) | 来源、模块、草稿协议、采用边界 |
| [工具调研](../../tools/design-system-workbench/research.md) | DTCG、Storybook 与开源方案 |
| [工作台组件](../../tools/design-system-workbench/prototype/shell/workbench.tsx) | React 宿主与主题/草稿状态 |
| [模块契约](../../tools/design-system-workbench/prototype/module-contract.ts) | 各模块共享输入 |
| [离线构建说明](../../tools/design-system-workbench/README.md#运行与离线交付) | 生成 `apps/starter/.build/design-system-workbench/design-system.html` 后直接打开，无 CDN、服务器或后端调用 |
| [验证记录](../../tools/design-system-workbench/verification/README.md) | 聚合结果、重跑方式与局限 |

~~~sh
# 构建真实静态节点 fixture，再生成单文件 HTML；复用现有依赖
pnpm run build:design-system-workbench

# 本地开发预览
pnpm run design-system:workbench

# 同一组检查分别验证离线与开发入口
pnpm run test:design-system-workbench
pnpm run test:design-system-workbench http://127.0.0.1:5184/
~~~

Starter 交付文件为 `apps/starter/.build/design-system-workbench/design-system.html`，内嵌全部脚本、样式、资源及第三方依赖许可说明，无需 Node、依赖安装或本地服务器。拷贝该文件即可分享当前源码对应的设计系统快照；下载的主题草稿另行保存。构建产物不提交 Git，通用启动器使用显式应用上下文选择对应的 `.build/`。CI 的应用限定文档 artifact 保留此文件和同一应用 `.build/storybook/`。

构建先在 `tmp/design-system-workbench/` 生成临时资源，成功后替换 HTML、清理自己的旧输出；失败保留上一份交付文件，临时资源始终清理。SDK、CLI、Web 与 Storybook 输出不会被工作台构建删除。默认浏览器验证会把 HTML 拷到仓库外的临时目录，通过 `file://` 打开，验证实际交互、草稿往返与零网络请求。

选择风格和明暗 → 搜索/选择 token → 编辑合法值 → 在真实组件/公共类中观察 → 打开「草稿」下载 JSON/CSS。schemaVersion 2 按风格与模式隔离覆盖，保留引用；循环、未知项和非法值拒绝应用。导入整体校验后一次替换，失败保留原草稿。下载产生独立影子文件，不写回生产源码。canonical token 目录在构建期读取；改动其源码后重启开发入口或重新构建，以刷新目录与草稿基础版本。

编辑覆盖只作用于画布；工作台操作区保持稳定。Ant Design 使用上游 default/dark algorithm，Ocean 的 CSS 风格不代表独立 AntD seed 已配置。编辑器媒体采用明确的本地 fixture callback，无 CMS 上传或鉴权请求；服务端静态代码样本由 canonical renderer 在构建时生成。无视觉输出的 utility 显示契约，不计作独立视觉组件。

字号显示 Tailwind 实际标准尺度，动效消费既有 TipTap keyframes/transition；这两类本地预览参数尚不属于99项全局token草稿协议。

Storybook 可作为薄宿主，当前提供独立 Vite 与离线入口，未新增 Story。图片/sprite 尚无共享目录条目时显示空状态；资产检视不等于已暂存资源替换。token 分类与用途元数据包含工作台的解释，正式设计决策仍由生产 owner 文档确认。

浏览器检查包括真实操作、来源覆盖、草稿往返、视口几何和自动可访问性；不把任意用户配色或 axe 零 violation 当作完整无障碍认证。常规测试不要求截图/AI 读图；设计判断或具体视觉故障才需要图像观察。
