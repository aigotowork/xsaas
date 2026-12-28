# CMS 编辑返回导航

为集合编辑 screen 校验 returnTo，使返回位置保持在当前集合并保留筛选。

`editor-screen.tsx` 调用 `cmsEditorReturnTo` 生成传给编辑器的返回地址；纯函数与测试在本目录维护。

| 路径 | 职责 |
| --- | --- |
| [cms-editor-navigation.ts](<cms-editor-navigation.ts>) | 接受当前集合的返回范围，拒绝无关目标并回退到集合列表。 |
| [cms-editor-navigation.test.ts](<cms-editor-navigation.test.ts>) | 覆盖筛选恢复与无关/异常返回地址。 |

调用方见 [编辑 screen](<../../_workspace/editor-screen.tsx>)；路由边界见 [CMS 工作区设计](<../../../../../../../../docs/admin-console/client-workspace.md>)。
