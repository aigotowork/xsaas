# 导航原语

提供位置、分页、侧栏和标签面板的呈现与交互结构。

Dashboard 页头与工作区组合这些组件；Sidebar 使用 Common locale、响应式 Sheet 和自身展开状态，路由与权限由应用传入。

| 路径 | 职责 |
| --- | --- |
| [breadcrumb.tsx](breadcrumb.tsx) | 路径列表、链接、当前页和省略项 |
| [pagination.tsx](pagination.tsx) | 分页链接与前后页导航的组合插槽 |
| [sidebar.tsx](sidebar.tsx) | SidebarProvider、展开状态、移动端抽屉与侧栏区块 |
| [tabs.tsx](tabs.tsx) | Base UI 标签触发器与对应内容面板 |
| [antd-tabs.tsx](antd-tabs.tsx) | 配置、数据库 Inspector 与 Promotion 的 AntD 原生标签集合语义兼容层 |
| [antd-tabs.stories.tsx](antd-tabs.stories.tsx) | 原生方向键焦点、Enter 激活和受控重渲染后的标签集合语义 |
| [sidebar.stories.tsx](sidebar.stories.tsx) | 响应式侧栏、移动 Sheet 的焦点/返回、标签切换和调用方分页；路由及 cookie 写入为本地 fixture |

Sidebar 的 provider/受控展开、响应式壳和菜单插槽共享同一上下文与状态选择器，继续保留一个原生组合模块；不能仅为行数预算拆成转发文件。路由、权限和记录数据仍由调用方拥有。

Base UI Tabs 允许方向键聚焦禁用标签以发现其不可用状态；该标签通过 `aria-disabled` 表达禁用，Enter/Space 均不激活。场景保留这些断言，再移动到可用标签并验证对应面板。

TabsList 默认手动激活：方向键只移动焦点，Enter 或 Space 才切换面板；只有显式 `activateOnFocus` 才在箭头聚焦时切换。

`AntdTabs` 用于现有配置、Inspector 与 Promotion 的非编辑 line tabs。调用方传翻译后的 `tabListLabel`，继续拥有原生 items、activeKey、onChange、持久面板和帮助内容。AntD5/rc-tabs15.7 将溢出按钮和额外帮助置于 tablist；当前公共 renderTabBar 不提供内部集合的语义插槽。因此兼容层通过公开 `TabsRef.nativeElement` 验证本实例 nav/wrap/list 与兄弟溢出结构，仅把 role/name/orientation 移至真正的标签集合，保留所有节点、原生键盘、焦点和溢出监听器。溢出按钮和原生 listbox 使用同一调用方名称；prefix 使用原生 ConfigProvider 解析。清理恢复此前属性，调用方重渲染时重新接入；结构不符会明确报错，需要复核安装版本。没有隐藏溢出或扫描例外；上游提供正确语义插槽后应移除这一版本兼容层。

可选 `ref` 使用 React 原生 `Ref<TabsRef>`，在语义 layout effect 接入后通过 useImperativeHandle 暴露底层同一个 TabsRef 对象与 nativeElement。React 拥有 callback/object/null、重渲染与卸载的 ref 清理（包括 callback 返回的清理函数）；不自行合并或模拟 ref。Promotion 保留自己基于真实 nativeElement commit 的 readiness 标记，不从 SSR 标签推断已经就绪。

共享场景通过 `parameters.adminConsole: true` 选择宿主后台环境，宿主按需加载既有 `adminScene` 装配；设计系统源码与故事都不导入应用运行时。该装配的实际 AdminConsoleProvider 和主题上下文使文字角色、locale 与配置/Inspector 一致，不在 fixture 复制 provider、布局留白或调色板规则。适配层只修复语义归属，颜色继续由调用方 provider 拥有。

侧栏与标签故事的断言文字来自共同 Storybook 宿主已加载的当前语言 catalog；渲染继续使用原生 i18n hooks。应用默认语言和有效 locale 的选择只留在宿主，不由 UI 故事重新读取配置。

完整导出与接入条件见 [AGENTS.md](AGENTS.md)，精确 props 看对应源码；分类导航见 [基础组件](../README.md)。
