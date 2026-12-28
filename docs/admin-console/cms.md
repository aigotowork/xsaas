---
schema: document
description: CMS 页面组合、编辑发布与媒体导航管理的迁移设计和实际支持
---

# CMS 工作区

> [文档地图](../README.md) · [领域入口](README.md)

承接[整体设计](README.md)、[Task](../../.controller/admin-console/tasks/cms.md)与[发布合同](../seo/cms.md)。保留业务服务、配置与文档模型，迁移后台页面组合与交互呈现。

## 页面与 Block

全部消费 `AdminPage` from `@xsaas/app/host/src/app/[locale]/(app)/(admin)/admin/_layouts/admin-page.layout.tsx`，原生 props 在 `packages/saas-admin/src/features/_layouts/contracts.ts`。RSC 持有鉴权/读取，客户端 Block 持有交互；不重复页面标题、全局 main 和外层 padding。

| 页面 | variant / 区域 | Block 与状态 |
| --- | --- | --- |
| CMS 首页 | workbench：集合、工具入口 | 配置驱动集合与导航；媒体、标签入口；无虚构计数 |
| 集合 | list：创建/导航操作、筛选、表格 | CmsEntriesTable 负责读取与 mutation，URL 负责筛选/分页；语言覆盖、状态、导航成员保留 |
| 新建/编辑 | editor：语言上下文、正文主区、发布辅助区 | CmsEntryForm 的 RHF/Valibot/safe-action 是唯一表单状态；本地 editor layout slots 组合正文和发布区，动态字段沿配置 |
| 媒体列表/详情 | list/detail：缩略、使用信息、alt | 原服务；列表动作与 alt 表单独立提交；保留 storage ExternalResourceShortcuts |
| 标签列表/编辑 | list/editor：列表、语言、短表单 | 原标签查询与 RHF 表单保留翻译组 |
| 导航 | workbench：工具、树、节点面板 | manager 持有节点/选择/dirty/保存，Tree 保留排序/移动/定位；本地 layout slots，窄屏顺序显示 |

## 行为合同

1. 筛选/分页进入 URL，筛选重置页码，offset 使用真实 total；返回保留列表范围；无服务搜索不画可用搜索。
2. 编辑明确 draft/scheduled/published/archived 与保存意图；保存、发布、预览、版本与恢复调用原 action，失败保留输入，提交期间防重复。
3. 语言保留缺失/过期/审阅；界面跟 URL locale，内容语言为对象事实；保留 useLeaveGuard 未保存退出。
4. TipTap 内核、模型、扩展、命令、上传和公开渲染不变；后台 toolbar/menu/popover、媒体选择显式接 AntD，先查消费者，不污染公开样式。
5. 恢复作为新提交；过期排程清除和缓存后处理警告可见；App.useApp 反馈，关键失败 Alert 留页；已提交与后处理失败分别表达。
6. 导航保留原树模型和 mutation；标签/媒体/导航继续原缓存失效。CMS 关闭仍 layout 404，动态名来自配置；不改 cms.config/schema/SEO 来源。

## 所有权

### 编辑发布组合与原生合同

新建/编辑路由保留 RSC 鉴权、对象与语言/导航读取；`AdminPage variant="editor"` 在客户端表单入口组合页面标题、返回/历史操作与内容。`CmsEntryForm` 持有唯一 RHF/Valibot/safe-action 状态，`FormProvider` 向动态字段传递状态；AntD `Form.Item` 仅布局和显示翻译后的字段错误，不登记 name/rules/initialValues。

`[collection]/_components/layouts/cms-editor-layout.tsx` 接收 `context`、`publishing`、`children` 三个 ReactNode slots：语言/过期提示横跨顶部，正文主区按紧凑标题→TipTap排序；发布辅助区包含状态/定时、局部元信息、特色图、标签、对象事实和公开预览。元信息由同文件 `CmsEntryMetadata` 持有 AntD Collapse 展开状态，slug/SEO与配置字段分别默认折叠，使用 forceRender 保持原 RHF 字段挂载；相应字段出现校验错误时自动展开。窄屏保持正文→辅助区顺序，单一主保存操作置于页面头，使用原生 form 属性关联唯一表单，无重复 main 或页面标题。

页面头的主提交继续按状态显示保存草稿/发布/排程文案，仍调用同一 handleSubmit。SEO生成、即建标签及主提交的长动作使用本表单语义 class：按钮限定父容器宽度、自动高度，图标不压缩，文案允许换行和长词折行；不通过裁切或全页 overflow 隐藏掩盖越界。所有字段、语言、历史、mutation与错误文案保留，公开 TipTap 文档标题不变。

发布使用原 status+publishedAt 合同，不新增业务动作；主提交文案反映保存草稿、发布或排程意图。失败输入保留并在页内 Alert，提交期间锁定 mutation；成功 reset 采用服务返回事实，刷新版本计数。返回/新建成功/语言切换保留仅本集合 `returnTo` 查询；useLeaveGuard 保留离开与刷新提醒。公开预览仍依导航 resolvedPath 或集合 previewUrl，无路径时显示原导航说明。

版本 Drawer 继续显示 Markdown 行/词差异、标题和 metadata；选择旧版本→明确确认→原 restore action→刷新重载，保留 `scheduleCleared` 与后处理反馈。最新/唯一版本禁止删除；失败留 Drawer、保留选择。特色图消费原上传 action 与 MediaLibraryPicker 原回调，预览和清空跟随 RHF reset。

编辑侧实际实现：上述 AdminPage/slots、AntD 控件和 Drawer 已落地，专业 TipTap 交付已整合；返回纯选择器的精确 unit 11 项通过，另 TipTap 5 文件 29 项通过，合计 6 文件 40 项。源码复核未发现编辑页自有范围继续依赖 Shadcn、PageHeader、sonner；`useLeaveGuard` 消费父 owner 提供的站内 AntD 确认（confirmTitle/confirmLabel/cancelLabel），仅 beforeunload 保留原生平台边界。全树检查、构建、实际 UI/E2E、窄屏/主题/键盘以及真实保存/恢复/上传路径遵从总控统一串行，尚未运行；不能以 unit 代替这些验收。

### TipTap 后台交互

由 [专业 Task](../../.controller/admin-console/tasks/cms/cms-tiptap.md) 实施，负责人 `cmstiptap-venuso`。`SimpleEditor` 保留 `content?: unknown`、`onChange?: (content: unknown) => void`、`editable?: boolean`、`collection?: string`；父表单继续 dynamic import，父持有保存状态，编辑器只上报原 TipTap JSON。content prop 更新继续调用既有同步函数，markdown paste/扩展/命令复用原实现。

| 编辑区域 | 组合与状态所有者 | 原生交互合同 |
| --- | --- | --- |
| 格式工具栏 | SimpleEditor 提供 EditorContext；各原 hook 持有 selection/can/active | AntD Button/Tooltip、Dropdown 的 menu.items/onClick、Popover 的 open/onOpenChange；保留撤销重做、H1–H4、三种列表、引用、告警、代码、分隔线、全部 marks、高亮/链接、对齐、图片/表格与 Markdown 复制 |
| 属性选择 | 告警 variant 与代码 language 继续读选区/activeAlert bridge | AntD Select.options/onChange，保留所有既有告警类型、语言别名与命令；代码语言和告警样式仅上下文可见 |
| 上传 NodeView | 原 upload(file,onProgress,abortSignal) 与节点替换逻辑 | AntD Upload.Dragger 负责文件选择/拖放，原状态保留逐文件进度、取消、失败/重试；AntD Modal 组合媒体选择器 |
| 媒体选择 | MediaLibraryPicker 持有搜索 debounce、页码与原 safe-action | 保留 `onSelect(url, alt?, width?, height?)` 与 `onCancel()`，AntD Input、Card、Skeleton/Empty、分页和页内 Alert；没有服务 total，不虚构总页数 |
| 告警编辑 NodeView | 实际 `alert-block-node.tsx` 保留 title/body attributes 和 activeAlert bridge | AntD Alert 展示语义，Input/TextArea 编辑原文档 attributes；公开 dom spec 不变 |

工具栏使用原生按钮可键盘访问，分组换行适应窄屏，不再保留仅桌面可达命令；弹层使用 AntD 自带 portal 和焦点。`editable=false` 关闭编辑工具与 NodeView 输入。复制消费 shell `useAdminCopy`，错误经 App.useApp 并保留关键页内反馈。

原生合同以已安装 `antd/es/{button,dropdown,popover,select,upload,modal}/` 的 d.ts 为准；不建立基础控件转发层。公开 `cms-html-body`/blog 仅导入 `cms-content-styles.scss`，`render-cms-html.ts` 继续组合静态告警/代码/图片扩展；后台 AntD、上传和 simple-editor.scss 不进入公开渲染链。父 owner 已确认 `packages/ui/src/editor/utilities/errors.ts` 及其单测精确扩域：保留 report/run 和日志参数，通知通过订阅送达 SimpleEditor，App.useApp 消费稳定 key 去重，订阅卸载清理；不复制命令或 markdown paste 逻辑。

实际支持：后台全部当前可达格式工具、菜单、弹层、属性选择、告警输入、上传与媒体选择已迁移 AntD；复制消费 shell useAdminCopy。上传部分失败保留失败节点供重试，成功文件与自己的 filename 绑定，移除/取消与卸载后不插入完成结果；媒体搜索过期结果不覆盖新查询。`editable=false` 隐藏工具并禁用 NodeView 输入。Editor 三 locale 增补上传类型/重试/插入与媒体重载文案。

定向验证实际完成 5 文件 29 unit（通知、上传决策、SSR 组合、content 同步、静态告警）。后台交互文件直接旧 primitive/Shadcn/sonner 引用为零；候选收口已核对消费者并删除无用 primitive 整树、独立 HeadingButton/ListButton 与 barrel、两弃用图标，原 dropdown 命令继续保留并直连。公开 `alert-block.ts` 继续使用共享 alert 样式，`alert-block-types.ts` 与 `alert-block-toolbar-state.ts` 的 AlertVariant 仅 type import，属于保留的静态/类型边界。未运行浏览器、真实拖放/上传、复制权限、完整格式保存重载与全局检查；限制和父 E2E 断言建议见专业 Task。

| Task | 独占范围 |
| --- | --- |
| [主 Task](../../.controller/admin-console/tasks/cms.md) | 首页、集合 page/entries table、cms/_components 共用呈现、本域 E2E 与整合；Cms/CmsLabels/CmsTranslation/CmsCachePurge locale |
| [编辑发布](../../.controller/admin-console/tasks/cms/cms-editor.md) | collection/new、collection/entryId、collection/_components 除 entries table；TipTap 后台和媒体选择、本地 editor layout；Editor locale |
| [媒体导航标签](../../.controller/admin-console/tasks/cms/cms-tools.md) | cms/media、tags、navigation、docs/navigation；导航 layout；CmsTools locale |

四个子Task已归档至 `.controller/admin-console/tasks/cms/`；主Task继续聚合编辑、TipTap、工具与导航的实际负责人、完成状态、精确delta和验收归属。

locale 必须最新文本精确子树补丁；额外键交父 owner。共享 action 仅必要呈现接线，先协调。禁止 Shell/resources/依赖/底层规则竞争编辑；全部新 agent 带窗口，禁止 headless。旧 use-copy-to-clipboard 内置 sonner，应消费 shell 发布的 useAdminCopy 合同（copy({value,successMessage?})、hasCopied）。

## 验证与实际支持

### 媒体与标签工具设计

工具页仍由 RSC 读取并组合 AdminPage；表格列与用户交互由小客户端 Block 持有，不能从 RSC 向 AntD Table 传 render 函数。媒体列表以服务真实 pagination 驱动 URL page，详情链接携带页码，返回恢复同一范围。storage ExternalResourceShortcuts 继续独立 Suspense。媒体详情组合预览、文件事实/alt、引用条目三个区域，窄屏按阅读顺序堆叠。

MediaTableActions 拥有删除弹窗与提交状态：usageCount>0 禁删，失败保持弹窗与错误，成功刷新；Workers 缓存 purge 失败的警告必须在列表外持久显示，不能随被删行消失。EditAltText 持有独立 RHF/Valibot 表单，空字符串仍表示清空，失败保留输入。

标签列表保持原真实数据与语言覆盖；TagForm 使用既有创建 schema 的 RHF/Valibot 单一字段状态、原 safe-action，提交期间禁止重复，关键错误留页。标签语言组仍以 slug 关联，已有 sibling 跳转与缺失语言复制/AI 创建由 TagLocaleSwitcher 负责；AI 失败后的复制警告通过目标编辑页 `?translation=copied` 的 Alert 保留。编辑页按语言上下文→表单/引用区域组合，窄屏顺序排列。原生合同落在页面与各 Block interface，导航 layout/Block 详见[导航Task](../../.controller/admin-console/tasks/cms/cms-navigation.md)。

### 工具域实际支持

媒体/标签/导航/legacy docs-navigation 页面均已迁移 AdminPage + AntD；媒体 storage 快捷入口与外部贡献保留。媒体保持真实分页、详情返回范围、alt 清空、引用与删除保护；标签保持 canonical 列表/翻译组、RHF验证、原safe-actions与复制警告。导航采用本地 toolbar/feedback/tree/panel/dialogs slots，Tree拖放与面板同级/父级/根级移动均调用原模型；保存失败留树，成功采纳服务canonical结果、清dirty并保留逻辑选中。entryId/node定位、panel URL页签、祖先展开、同节点重新定位、滚动、未保存确认、图标与AI目标合同已实现。导航保存Button显式使用同一locale键作为aria-label，保留AntD两汉字自动排版；可访问名称不随中文空格或loading图标改变，原禁用/提交状态和exact E2E断言保留。

工具域精确unit实际通过1文件22tests：子树移动、防循环/缺失目标、同级/根级排序、路径、删除、祖先定位、icon保存和选中面板派生视图。toolbar/feedback/add-page由本地AntD Blocks呈现，getNavigationEditorView集中派生选择、父级候选、兄弟状态和路径；旧Pragmatic拖放废类型/解析器/状态合同已删除。四个独占目录直接旧ui/sonner/PageHeader/DataTable依赖为零。未运行浏览器或全量检查，未声明真实拖放/窄屏/上传/复制权限已验收；按用户最新硬约束仅精确unit，lint/typecheck/integration/build/Vinext/E2E/UI/fallow交总控串行。[工具Task](../../.controller/admin-console/tasks/cms/cms-tools.md)保留具体证据、限制与E2E断言。

目标路径：集合→筛选→编辑→保存/验证→返回；语言→翻译→审阅；版本→恢复；媒体→alt/删除；标签→创建/编辑；导航→选择/移动→保存→刷新定位。本域仅运行精确受影响 unit，并维护本域 E2E 源码；全部 lint/typecheck/unit/Vinext/build/integration/E2E/浏览器/fallow 由总控串行执行，不占他人端口。禁止 hcom 子Agent 的 --headless，不改变共享 Playwright 运行选项。

### 首页、集合与共用反馈实际支持

首页与集合已消费共享 AdminPage，集合使用 AntD Table/Select/Modal，真实读取原列表与导航服务。status/page/pageSize 由 nuqs 保存，筛选回第一页；异步旧请求不能覆盖新范围，失败可重试。列表保留语言覆盖、状态/排程、导航成员、标签、作者和更新时间；编辑链接携带受限 returnTo，Cancel 恢复原列表范围。删除确认按真实翻译组说明级联影响，失败保留弹窗，末页最后一项删除回前页。

CMS layout 保留关闭时 notFound，并提供共用后处理反馈容器。已提交后的 purge/配置警告在 Alert 持久保留，同时使用 App notification；下一次成功清除旧警告。原 useWarnAfterCmsWrite、reload stash 与警告优先级保持。useLeaveGuard 继续复用原链接判定，站内链接用 AntD 确认；取消保留输入、确认使用捕获的原 href，防重复弹窗并在卸载时销毁；已确认离开仅放行一次原生 beforeunload，刷新/关闭仍由浏览器保护。

### 最终定向证据与验收边界

| 范围 | 实际通过 |
| --- | --- |
| CMS layout、后处理警告、语言覆盖、删除说明 | 4 文件 / 23 项 |
| 退出判定与链接确认生命周期 | 2 文件 / 12 项 |
| 编辑返回范围选择器 | 1 文件 / 11 项 |
| 编辑首要区域、原生提交/挂载（三 locale）与中文导航保存名称（三态） | 1 文件 / 6 项 |
| TipTap 通知、上传决策、SSR 组合、content 同步、静态告警 | 5 文件 / 29 项 |
| 导航模型、定位祖先与选中面板派生视图 | 1 文件 / 22 项 |
| 删除孤儿工具栏后的 client namespaces 合同 | 1 文件 / 18 项 |

合计 15 个独立文件、121 项精确 unit 通过；重复复跑不重复累计。导航最终22项替换早期21项记录。client namespaces在总控报告孤儿工具栏诊断后精确复跑，未扩大 provider scope 或放宽测试。已有候选 lint/typecheck 诊断由对应 owner 修复：特色图空值收窄、数字严格比较、编辑/导航编排复杂度、无消费者旧控件和状态展示废实现；最终全量结果仍以总控后续执行为准。

本域 E2E 源码已适配 AntD、显式保存意图、默认 locale catalog、CMS_ENABLED 与共享应用交互合同，并新增列表范围恢复和站内未保存退出路径。全部页面、布局/Block 合同和实际实现已回写；尚未执行真实浏览器验收。全量 lint/typecheck/unit/Vinext/build/integration/E2E/fallow 与主题/窄屏/键盘、真实保存/发布/排程/翻译/版本恢复、导航拖放、上传和剪贴板权限均交总控串行验证。

最终候选核验确认标题/列表dropdown与两个状态hook均直接消费仍存在的use-heading/use-list命令模块，SimpleEditor仍真实使用两个dropdown；旧barrel诊断不对应最新root，无需删除活跃菜单。经总控精确授权，删除旧primitive移除后孤立的use-composed-ref/use-menu-navigation两个文件和tiptap-utils内重复cn；中央src/lib/utils.ts的cn及全部活跃命令保留。公共command/dropdown有生产消费者，总控明确模板组合API保留边界后，command/dropdown/popover仅为9个零消费optional exports逐项注明Base UI理由，Command留为Dialog局部依赖；未删公共组件或加入文件级disable。七个TipTap按钮实现的14处自身barrel导入改同目录use-*直连，两个导航lazy导出的过期fallow注释删除。最终SSR组合精确2项复跑通过，累计仍为14文件115项；全量lint/typecheck/fallow结果归总控。

后续候选收敛将对象事实Card抽成同文件CmsEntryInformation，只持有该区locale/日期/公开预览呈现，表单编排不再承担其显示分支。导航布局实际位于`navigation/[siteKey]/_layouts/`，toolbar和add-page Blocks持有本地文案；完整13文件同步组、旧布局移除及最新props见主Task末节，须同源吸收。退出保护测试mock最终显式声明navigate/destroy函数签名且保留mockReset，6项复跑通过；导航22项同源复跑通过。未以unit宣称候选全量类型或lint验收通过。

首轮总控真实E2E已发现集合/导航缺nuqs adapter：集合status/page/pageSize、导航node/panel需要共享context，CMS能力layout和当时的console-provider均未提供。由shell owner独占修复共享provider并运行精确unit，CMS不另接竞争局部补丁；sent服务刷新、DB与admin外billing已有边界保留。冻结候选只收失败证据，不热同步。相同日志通过编辑metadata、草稿连续两次保存、脏链接取消/确认；其余接受不能由此推定，adapter修后仍需总控下一候选复验。

共享adapter修复现已READY：shell原生NuqsAdapter包全admin provider子树，真实query hook直接/嵌套adapter及Page组合2文件8项通过；保留已有局部adapter与shallow合同。该8项独立归shell，不重复累计CMS115项。源码修复完成，CMS集合/导航的修后浏览器接受仍待总控下一冻结候选。

总控首轮 production visual 的 es/390 深色截图明确 document430/viewport390，长SEO动作越界；1440x1000也显示元信息/配置字段挤占正文。上述写作优先组合与长动作样式已实现，本域只运行精确组合unit，没有启动浏览器或重检查。cms-admin两处先真实展开元信息再核对已存slug；admin-i18n从顶部保存草稿触发空表单错误，随后检查自动展开的slug与翻译错误。E2E仅更新源码，390宽度、1440首屏正文和折叠/验证实际接受交总控复验。

本轮UI补丁以冻结验收候选为基线，保留其 Valibot resolver、输入类型与字段转换器。root同期外部Zod迁移不属于本修组，不整文件覆盖候选；交付的 `/tmp/admincms-heruzo-editor-ui.patch` 只包含表单呈现、局部CSS、三语组合unit及上述两处E2E适配。

总控最终E2E已确认CMS自身7/7，admin-i18n的CMS en/es通过；zh因导航保存两汉字的AntD空格排版与exact名称不符而失败，发生在条目无效提交之前。保存Button现以同一翻译键显式aria-label，保留视觉排版与原状态，真实SSR覆盖未修改/可保存/提交中三态，新增3项通过。未放宽共享E2E断言，最终zh浏览器复验由总控新候选执行。

### 补充接受合同与真实覆盖

39293实际截图复核推翻首轮matrix的UI接受：列表在数据/AntD主题hydrate前即截图，导航Tree横排语言标签挤压标题成逐字符换行。修订本域布局合同：树行分为图标与名称/路径的主行、独立状态/语言次行；主列使用minmax(0,1fr)，路径可断长词但标题按正常词换行。布局拥有树的可滚动高度，窄屏树与节点面板依次排列并限制树区，首屏保留选中节点的父级/编辑入口；桌面保留并列。滚动属于树区，不以整页overflow hidden遮盖内容。原拖放、定位展开、URL选中及保存服务不变。

矩阵继续三locale×两尺寸×两主题及36页面观察，但列表必须真实出现自有fixture链接，AntD背景必须等于对应算法token，并通过全局工具实际开合确认shell可用；导航选择自有长标题节点，核对标题可用宽度/行高、树局部滚动及节点编辑入口在首屏。截图在这些合同成立后采集，旧12/12仅代表旧断言通过，不代表视觉接受。媒体正常搜索使用同一参数化literal substring条件，保留完整文件名/alt、空白查询、授权及分页；新增unit与真实D1源码独立验证，不改共享runner。

最新标准候选的实际证据位于`/tmp/xsaas-admin-final-validation-20261101/`：CMS admin 7/7、public HTML 2/2、后续修复轮CMS三locale均通过。连续保存草稿、已发布正文更新、语言化空表单错误和图标picker已执行；不据此推定草稿发布、排程、历史恢复、翻译、真实上传或导航Save持久化已接受。visual实际为1440×1000 light、390×1000 dark，编辑三locale、列表/导航仅en。

本次新增接受包采用原生AntD输入、原actions与真实本地D1/R2，不改业务实现或共享测试工具：

| 原生路径 | 新测试合同 |
| --- | --- |
| 发布 | 草稿公开404→选published/发布→D1状态→刷新→公开200与正文 |
| 排程 | Los_Angeles/Shanghai两时区；过去时间原生拒绝；未来本地时间转换秒值、保存/刷新；撤回后的日期语义由原生生命周期合同复核，不以测试另造业务规则 |
| 历史 | 两次真实修改生成三历史点；最新禁恢复/无删除；旧版本取消不写、确认恢复追加第四点、刷新保留 |
| 翻译 | manual copy创建/编辑/刷新/切回源；dirty取消不创建；AI开启下确定性请求503保留输入与错误。此失败只证明传输失败处理，不替代外部AI服务失败/降级接受 |
| 上传 | 两个真实PNG之一注入首次请求失败，另一个实际落R2；真实重试成功；媒体选择后正文/featured ID/关系表与刷新一致；引用禁删 |
| 取消/校验 | 伪PNG字节被真实服务拒绝；在途有效上传取消后服务仍可完成，但不能插入正文/关系；重新打开并取消library后保存/刷新核对 |
| 导航 | 自有节点改父级与同级排序；原Save→D1 parent/order→刷新后面板/移动状态与D1一致 |
| 视觉 | ENABLED_LOCALES × 390/1440 × light/dark；各组合访问列表/编辑/导航，记录真实尺寸、溢出、首屏正文/保存、唯一main/h1及截图/ARIA |

fixture管理员/条目/节点均唯一且标识synthetic。退出时先删自有条目解除引用，再通过真实媒体删除UI/service删除R2和media行，并验证原图片URL404；不只删D1留下对象。媒体或删除失败保留错误，不把清理失败隐藏为通过。

当前只完成源码与语法检查，新增E2E/visual尚未执行；Promotion持唯一重检查窗，hazu归窗后串行运行并回传实际证据。已精确复跑的5文件44项unit仍属于既有15文件121项，不重复累计。最新状态和精确文件/命令由[主Task](../../.controller/admin-console/tasks/cms.md)持有。

补验源码审查触发了原生生命周期修复（总控37189）：`handlePublishedAt`在update写边界区分日期含义，只有已存scheduled→draft/archived取消计划写null；published历史日期和局部PATCH省略语义保留。`updateCmsEntry`统一调用原helper，保存事实继续交原schedule同步删除任务，create只适配具名参数。没有新schema/客户端清空分支/并行scheduler规则。helper新增9项与原publishing12、versions18、mutations1共4文件40项精确unit通过；真实D1新增4个case源码和两时区UI重载后再次保存断言未执行。产品变更要求新build，旧构建结果不替代本修复的集成/UI接受。

随后总控38140提供独立Promotion候选实际D1结果：`cms-lifecycle.test.ts` 7/7通过，日志`/tmp/xsaas-promotion-final-validation-20261101/integration-repairs-1.log:60`已核实。新增4个D1 case已有该独立候选证据；整轮另有3个外域失败，不能称整轮全绿。标准GA新build及新增7workflow/2upload/12matrix的实际浏览器接受仍待统一执行，不能从此D1结果推定UI已通过。

构建前38937复核指出上一版省略日期early return吞掉helper的首次发布自动时间和新排程缺日期校验，已修为仅同状态且省略日期时早退；状态变化继续原日期规则，取消计划仍优先写null。新增直接回归在旧helper准确2项失败，修后helper13+publishing12+versions18+mutations1共44项通过；另覆盖已发布历史日期与legacy published/null的同状态PATCH不写日期。真实D1新增3项源码后生命周期文件现10项，新的3项尚未执行，不能将旧候选7/7当作本增量接受。精确小补丁与结果见主Task末节，必要build由总控吸收后继续。

标准GA随后实际补验（39108）已接受本日期增量：完整lint/typecheck exit0、四文件44项unit、三文件25项真实D1均通过；D1包含lifecycle10、version-history10、entry-write-path5。日志位于`/tmp/xsaas-admin-final-validation-20261101/`的`*-supplementary-3.log`，unit/D1摘要已只读核实。此时必要新build及40项有限E2E正在统一runner执行，新增工作流/上传/矩阵尚无浏览器结果，仍不声明UI接受。

首轮补验实际为五文件40项23pass/6fail/11skip，必要build133.7s通过；matrix旧12/12因截在数据/AntD hydrate前及未覆盖标题宽度，不再视为UI接受。已看标准GA en390 dark两截图并完成上述布局/真实ready源码修正，保留三语36观察及操作、持久化、无页面溢出断言。完整文件名搜索改同一native predicate，不截短输入；有效2×2 PNG已实际解码，hook清理继续验证D1与R2，失败不隐藏。新search9项、能力3项、导航22项共34定向unit通过；3项真实D1源码和修后浏览器仍交hazu统一执行，不能称整套通畅。精确路径、候选边界与补丁交接见主Task最新节。

修后标准GA39779已取得本轮完整lint/typecheck退出0、3文件34/34定向unit（3.09s）及新媒体搜索真实D1 3/3（3.88s）；unit/D1的`*-supplementary-5.log`已只读核实。完整fileName/alt的真实D1搜索合同已接受。必要新build与40项有限E2E尚在统一runner中，新导航/工作流/矩阵截图仍待结果，保持输入冻结。

39850/39863修后矩阵实测：36观察完整保留，8/12组合通过，余en/es390浅深四项仅父级控件bottom1019.234375/1015.234375超出1000；zh952–956已过。已看en/es390 dark实际图，树标题256px、长fixture三行、真实主题与局部树滚动均成立。最小层级调整只在节点面板：完整身份头→父级与同级/根级移动→派生URL/复制/打开及无URL说明→内容/样式/语言页签。首要结构操作不再被重复的无URL解释排挤；真实路径仍用code，说明用正常文本。保留树240px、原长fixture、全部动作/文案和1000px首屏断言，不靠缩字、隐藏或改断言接受。纯呈现重排不另造状态/模型测试，修后实际宽窄屏仍由统一matrix复验。
