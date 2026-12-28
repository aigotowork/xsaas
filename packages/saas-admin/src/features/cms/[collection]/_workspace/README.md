# CMS 集合路由

`createCmsCollectionRoute({collection,context})` 为一个配置集合贡献列表、新建、编辑和 404 路由，接入外层 Admin data router。它不创建独立 router，也不执行服务端组件。

| 模块 | 职责 |
| --- | --- |
| [workspace.tsx](workspace.tsx) | 路由贡献、原生 HTTP loader、查询浅更新和显式重验证 |
| [list-screen.tsx](list-screen.tsx) | 标题、带返回范围的新建链接和分页表格 |
| [editor-screen.tsx](editor-screen.tsx) | 新建/编辑表单、语言上下文及 entry identity 重置 |
| [query-adapter.tsx](query-adapter.tsx) | Admin 根适配器保留既有浅更新；集合局部适配器以公开 React Router 导航提交查询历史 |
| [use-workspace-leave-guard.ts](use-workspace-leave-guard.ts) | 内部 blocker、外链和 unload 保护，避免重复确认 |
| [workspace.test.tsx](workspace.test.tsx) | 原生输入/日期、取消、缺失条目、拒绝和 revalidation 用例 |
| [leave-guard.stories.tsx](leave-guard.stories.tsx) | 真实 router 的取消/继续，以及跨路由保留写入警告 |

loader 的读取键包含 session boundary 和 locale，取消后不得提交结果；列表查询参数变化保持浅更新，显式 refresh 重新读取。保存后的替换导航、dirty 基线与返回目标校验仍归表单和原有导航模块负责。详细状态约束见 [CMS 工作区契约](../../../../../../../docs/admin-console/client-workspace.md)。

`WorkspaceScreen` 在集合 outlet 外稳定挂载 `CmsCollectionQueryAdapter`。它通过 `useLocation` / `useNavigate` 保留 push/replace、hash、公开用户 state 和滚动意图，让筛选后的前进/后退始终属于同一个 Admin router。查询变化仍由原 `shouldRevalidate` 策略跳过集合上下文 loader，列表执行自己的有界读取；显式重验证保持原行为。根适配器继续服务其他管理界面；此处不复制或修改 Host 的私有 history 字段。

表单用同一原生可编辑文档归一化规则建立初始值与已确认保存基线。编辑器的受控内容和 editable 变化不产生用户修改回调，后续真实编辑仍触发 dirty 和离开保护；完整保存、取消保护、筛选历史与无 RSC 导航由应用原有 `cms-client-workspace.test.ts` 接收验证。
