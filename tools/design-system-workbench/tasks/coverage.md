---
schema: task
status: completed
agent: uitest-vofuro
description: Complete canonical design-system coverage and navigable module overview
---

# 设计系统完整接入

用户目标：可收纳的总览导航，各 Tab 对应有完整内容的模块。接入现有基础组件、公共类、基础尺度和主题，不能继续把未接入内容只列为限制。

## 交付模型

- Shell: 总览入口 → 基础与主题 / 基础组件 / 公共类 / 编辑器 / 资产。总览可收纳，按模块显示职责、数量和入口；详情不重复堆在总览。
- Foundations: canonical tokens + default/ocean × light/dark；共享间距/边框/网格参数可调，派生引用保留。草稿按风格/明暗隔离，拒绝未知项和非法输入。
- Components: packages/ui/src/components 的 32 个实际模块，每个有用途、来源、真实渲染和有意义状态/操作；按七个目录分组。
- Recipes: styles 中每个公开类/变体及显式适配入口有真实样本、参数、响应行为。不能为了凑数量发明生产 CSS 类。
- Editor: actual nodes、controls、extensions、icons 和必要 AntD 展示适配，以本地受控内容组合，不使用 CMS 鉴权/上传服务。无视觉输出的 utility 解释契约，不伪造视觉样本。
- Assets: 保留现有 canonical inventory、来源许可、缺失/fallback 与双模式比较。

## 协作边界

| Owner | Owned paths | Handoff |
| --- | --- | --- |
| vofuro | prototype/shell、module-contract.ts、main.tsx、导航/总览、聚合验证与文档 | Shell consumes exported module components |
| zaloga | prototype/modules/foundations、prototype/modules/recipes；Vite 基础来源定义与草稿协议 | FoundationsModule, RecipesModule and catalogue API |
| dsworkbench-himize | prototype/modules/components | ComponentsModule and component coverage manifest |
| dsworkbench-vagura | prototype/modules/editor | EditorModule and editor coverage manifest |

模块统一接受 prototype/module-contract.ts 的 WorkbenchModuleProps；模块内部自有状态，尽量保持挂载以保留用户工作。只消费 canonical 实现与源码元数据，不复制组件。新增样式用模块局部 tokens 和语义类。工具仍能离线构建。

Worker 自行读取相关 AGENTS、interface-design 与技能，只运行所需定向检查；不跑全仓 build/lint/unit/Fallow，不写 shell、聚合 runner 或其他 worker 文件。主控完成一次整合构建、浏览器与全仓要求检查。无须逐步消息；在接口变更/阻塞/最终就绪时报告。

## 接口与验收

模块 export 名固定：FoundationsModule、RecipesModule、ComponentsModule、EditorModule。可额外 export 一个用于导航/验收的 coverage 列表；需记录实际 source module 与渲染状态，不能用空壳注册冒充已接入。

需验证模块导航/总览收纳、目录完整性、代表性的控制/弹窗/编辑器操作、不同风格和明暗、草稿回放、变窄/变矮视口、无 runtime error 与离线网络。常规检查不要求截图；设计或无法解释的视觉问题可检查像素。

## 状态

- 分解与接口：已确定。
- 主题/公共类：zaloga 已交付；基础组件：himize 已交付并修复两项 ARIA 语义。
- 编辑器：vagura 已完成；静态 checkbox、真实主题级联与 canonical 配色回归通过。
- Shell、离线构建、在线/离线各12组场景与32状态自动a11y：完成；证据见 [验证记录](../verification/README.md)。

## 聚合发现与处理

从模块真实来源独立验覆盖，不能只对手写清单自行断言。聚合可访问性扩大到五模块/四主题上下文与编辑器四子视图，共32状态。样本与生产配色缺陷分别在各自来源修复：fixture只承担合法场景数据；Alert变体、任务列表序列化、正文/高亮/链接样式由canonical组件/编辑器/适配层拥有。

Vite局部宿主独立缓存，避免并发预览互相触发504。离线classic script显式strict语义；画布position建立绝对子节点的containing block，避免子节点造成document假溢出。保留公开样式目录27条、基础组件32来源、99主体系tokens与157资产bindings，不以截图或重复实现作为覆盖。

## 验收结果

全部五模块已绑定，覆盖99个主体系运行时tokens、32基础组件、27公共样式目录条目、88个非index编辑器TS/TSX来源、40编辑器SVG、157语义资源绑定。总览可收纳进入模块，切换保留状态；default/ocean×light/dark草稿隔离，JSON/CSS实际下载与导入、非法输入原子保护通过。

最终离线HTML重新生成；live/offline各12组场景与32个a11y状态零violation/pageerror，离线零网络。完整unit有2项超时，两文件独立复跑12项通过；新静态序列化等定向41项通过。全仓lint/typecheck、原型类型/Oxlint/styles通过（旧shell保留212样式warnings）。Fallow退出1，保留完整共享工作区发现与扫描时点，不作为通过结论。

共享5184开发入口留供用户试用；局部验证服务已关闭。所有实现与验收入口在tools/design-system-workbench，旧.controller/design-system-workbench不存在。
