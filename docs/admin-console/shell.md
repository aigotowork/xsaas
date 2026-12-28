---
schema: document
description: 统一后台外壳的导航、页面布局、账户工具与实际支持
---

# 统一后台外壳

> [文档地图](../README.md) · [领域入口](README.md)

本文记录当前外壳实现及此前 AntD 迁移证据。CMS 内容集合 React Router 客户端工作区的路由上下文、NuqsAdapter、导航和数据刷新边界见[工作区设计](client-workspace.md)，实施阶段见[任务规划](../../.controller/admin-console/tasks/client-workspace.md)。外层 Next adapter 与 RSC children 继续服务其余页面；内容集合在其浏览器子树内使用 nuqs custom adapter 对接 React Router，避免 stock v7 adapter 叠加全局 history patch。

负责人`adminshell-haluva`；范围见[Task](../../.controller/admin-console/tasks/shell.md)，目标来自[主设计](README.md)。原生合同唯一来源为[contracts.ts](../../packages/saas-admin/src/features/_layouts/contracts.ts)。

## 页面责任与组合

`admin/layout.tsx`保留服务端管理员鉴权、消息范围和SessionHydrator；AdminConsoleProvider包裹整个外壳及portal。ProLayout承担唯一main、桌面导航和header；页面通过AdminPage提供标题、真实面包屑、extra和RSC children。业务数据和操作仍在所属域，页面外层不重复main、标题或padding。

URL状态由AdminConsoleProvider内的原生`nuqs/adapters/next/app` NuqsAdapter覆盖全壳与领域children，确保普通CMS、导航等路由直接调用query hooks也有宿主。CMS内容集合工作区用最近的局部adapter覆盖查询合同。已有DB、sent、用户等局部NuqsAdapter边界保留；其`shallow:false`等业务选项不由外壳重设。客户dashboard billing在admin之外，继续保留独立adapter。

AdminPage使用已安装ProComponents 2.8.10的PageContainer（底层ProLayout 7.22.7、AntD 5.29.3）。list占可用宽度；detail居中最大1440px；editor居中最大1600px；workbench占可用宽度并允许内部面板自行滚动。外壳默认文档纵向滚动；窄屏统一缩小留白，宽表由业务Table承担横向滚动，页面不制造第二个纵向滚动容器。标题extra允许换行。标题使用唯一h1。

## 导航与状态所有者

| 菜单组 | 稳定入口 | 深链归属 |
| --- | --- | --- |
| 客户与访问 | 用户、工作区、注册限制 | `/admin/users/*`归用户；工作区和注册限制按路径前缀 |
| 商业运营 | 计费工作台、购买、订阅、发放、客户资产、消费、商品、权益、审计 | 复用billing现有路由，最长匹配入口选中 |
| 内容与发现 | CMS概览、配置集合、媒体、配置导航、标签；SEO | CMS_ENABLED关闭时仅保留SEO，集合名与导航名来自配置 |
| 沟通与支持 | 反馈、邮件、通知 | 各自详情归集合入口 |
| 平台与开发 | 配置、任务、系统、数据库、OAuth、管理API、外部资源 | `/admin/resources`保留外部owner能力 |

菜单分组不产生虚构落地页。menu label使用`@xsaas/saas-vinext/i18n/navigation.ts`的Link；pathname来自同一导航模块，最长匹配只在路径段边界生效，避免`/admin`吞掉所有页面。选中态由URL拥有；折叠、Drawer和账户弹出层由外壳局部持有，不侵入业务URL或草稿。

五组使用AntD Menu可展开目录；路由切换默认展开当前集合所在组。计费明确提供`/admin/billing`、`purchases`、`subscriptions`、`fulfillments`、`workspaces`、`operations`、`catalog`和`audit`；SEO提供`/admin/seo`、`pages`、`sitemap`、`checks`。详情保持原集合选中，不添加对象菜单。

## Header、账户与主题

Header提供可键盘操作的导航开关、账户菜单、locale和主题。账户链接保留账户设置、客户计费与通知；退出复用signOutAction、clearSession和locale目标全量跳转语义，反馈走App.useApp上下文。locale复用useChangeLocale，保留当前路径、query和hash。light/dark/system复用next-themes，SSR首帧使用原有useIsClient保护，避免硬刷新保留错误CSS hash。

显式 `forcedTheme` 优先于保存的 `resolvedTheme`，让场景或固定主题宿主的 AntD 算法与页面主题一致；仍保留 SSR 首帧保护。Empty 与 Typography 的描述使用当前主题的 `colorTextSecondary`，避免默认弱化文本在普通字号下对比不足。

共享 provider 为链接、选中 Tabs 和 processing Tag 复用当前主题的可读蓝色文字阶；Form 帮助和 Select 占位使用次级文字色。错误文字和 danger Button 使用同一红色文字阶，填充 danger 按钮同时配对其前景色，保持普通、hover 和 active 状态的文字可读性。原生 `colorErrorText` / `colorSuccessText` 也显式选择当前主题的文字阶，供版本差异等语义内容在原有 Bg / BgHover 表面上使用；不修改状态背景或各业务场景的颜色。

链接的普通、hover、active 使用当前 palette 的 blue8/9/10，以覆盖表格选中行叠加 hover 的原生表面。ProTable 选择摘要直接消费全局 `colorTextTertiary`，共享 provider 将此文字角色映射到当前主题的 `colorTextSecondary`；保持原生摘要、语言、选择行为和背景，不用业务页面样式复制该组件。

Select 的已选值在通知命令锁定后仍承担收件范围与类别的说明，不能随控件禁用而失去可读性。共享 provider 将 Select 的 `colorTextDisabled` 与 Table 一样映射到当前次级文字色；保留原生禁用背景以及原有命令锁定、焦点和操作许可。

不导入AntD全局reset。Drawer和Dropdown通过同一ConfigProvider/App上下文继承主题；Drawer由AntD承担焦点圈定、Escape和关闭后焦点恢复。菜单切换关闭移动Drawer；账户Dropdown用原生按钮触发，保留库的键盘语义与焦点恢复。弹层不挂到会被工作区overflow裁剪的局部容器。

ProLayout采用原生`layout="mix"`保留唯一main与固定AntD Header，品牌Link放在header并使用普通文本避免第二个h1。已装7.22.7的DefaultHeader在`layout="side" && !isMobile`时直接返回null，`disableMobile`会使该分支在所有宽度成立；因此不能以side+headerRender实现本壳。其内置移动Drawer没有标题/关闭按钮，本轮关闭内置移动模式，使用独立AntD Drawer；桌面与移动共用同一菜单投影。布局接收`sidebar({collapsed,onNavigate?})`和`tools`槽，移动叶项通过Menu原生onClick关闭，无额外点击容器。账户Dropdown开启autoFocus和点击展开子菜单，便于键盘与触摸操作。ProLayout不显式传`navTheme="light"`，避免其内部ProConfigProvider将上游dark强制重置。

Provider显式映射AntD与ProComponents两套locale：后者用已装库的`enUSIntl/esESIntl/zhCNIntl`，首帧即选定语言，不依赖effect。保留原useIsClient主题保护；只变更`console-provider.tsx`即可向冻结候选传播此locale修复，不要求同步新壳。

## 共享复制反馈

`useAdminCopy`暴露`{copy, hasCopied}`；`copy({value, successMessage?})`使用Clipboard API，结果通过`App.useApp`反馈。复用`Common.copied/copyFailed`翻译，成功标记沿用旧hook的组件寿命，不改客户hook。

## 验证与当前支持

已实现：共享AdminPage四variant、useAdminCopy、ProLayout全壳、五组菜单、locale/account/appearance工具、移动Drawer；未改外部owner的external-resource-links/shortcuts、资源页面或Resources locale。

| 证据 | 实际结果 |
| --- | --- |
| `navigation/selection.test.ts` | 13项：用户/团队/计费/SEO/CMS/资源深链、路径段边界、CMS禁用分支 |
| `console-provider.test.tsx` | 5项：en/es/zh真实ProFormText和ProFormSelect SSR默认占位文案；真实NuqsAdapter下直接与嵌套query hooks读取node/page。已装西语原文为Ingrese valor / Seleccione valor |
| `page.test.tsx` | 5项：en/es/zh真实ProLayout+AdminPage组合；桌面/窄屏各1项真实header、导航按钮与账户tools；唯一h1/main、localized面包屑、extra及服务端子内容 |

用户追加约束后，本域只运行精确unit，未启动build、typecheck、integration、Vinext、E2E或浏览器/UI验收。早先仅两文件定向lint session66773已退出，没有本人遗留检查进程；当时useAdminCopy尚未被其他域导入的unused-export诊断不作disable，已交真实消费者接入。

2026-11-01真实E2E#25031暴露CMS缺共享NuqsAdapter；runtime修复仅`console-provider.tsx`，保留已有局部adapter边界。共享unit宿主按#25324最小接线：仅inline nuqs并将其`next/navigation.js`指向现有Vinext导航alias，仍启用rejectNextRuntimeInternals。原生adapter和query hooks保持真实，只stub公共路由宿主；provider+Page精确复验8/8通过。未将源码热同步正在运行的冻结候选，真实CMS恢复仍待下一候选E2E验证。

生产visual#26832发现desktop与390px均无header。新增两个真实ProLayout SSR回归先在原side布局失败（无Open menu/Collapse navigation及账户tools），修为mix后`page.test.tsx`5/5通过。只stubGrid断点区分宽窄，不mock ProLayout或Header；不以此宣称浏览器视觉通过。runtime变更仅`layouts/console-layout.tsx`的layout模式和品牌区域，下一候选visual由总控验证。

待[integration Task](../../.controller/admin-console/tasks/integration.md)统一串行验证：完整lint/typecheck/unit/Vinext/integration/E2E及fallow；浏览器覆盖桌面/窄屏导航、locale保留query/hash、dark硬刷新与system切换、Dropdown/Drawer键盘焦点和portal主题、退出与未登录/非管理员拒绝路径。上述交互目前为已实现且待浏览器验证，不声称已获用户验收。
