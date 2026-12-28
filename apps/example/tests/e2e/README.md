# Example 生产旅程

[library.test.ts](library.test.ts)保留真实 Worker 的 typed RPC、公开预览加载/刷新/重载、文章导航和禁用 JavaScript 的公开内容；旧 `/admin/publications` 必须在 staff 准入前转向新预览，草稿/缺失路径仍为 404。

[workspace-library.test.ts](workspace-library.test.ts)声明真实密码登录、workspace 创建资料、持久化编辑/删除/退出再入，以及普通成员被 Admin 拒绝、独立 staff 在真正 AdminApp 中编辑/删除并由成员读到同一结果。dirty 场景拒绝真实 back、内部链接与 staff workspace/query 导航后保留 URL/输入。更新回包丢失场景先由真实服务提交，再阻断原回包，断言只发送一次、保留输入、禁用重放并显式读取/采用当前版本。

同一场景在真实读取回包上仅改变文章元信息，检查 member/staff 的 available/unavailable/unresolved 展示、笔记/revision、编辑、删除与核对。移动端创建恢复先显式拒绝失效目录；恢复目录后让真实创建提交、丢弃回包，再使目录读取失败，检查原输入/单次提交/真实lookup与删除。成员未决编辑器和移动端恢复状态调用全页 axe。控制器不mock业务CRUD；这些UI控制不能代替领域原生源故障测试；实际执行与限制由本轮中央记录拥有。

三条旅程分别使用member、other、recovery账户的原生个人工作区；staff仅管理other的资料。失回包控制先记录真实HTTP状态并终结请求，主测试再断言200，避免回调断言失败留下悬挂请求。全页axe之前同时断言Host的原生页面标题来自应用site identity。测试退出前等待page路由回调完成，再销毁其浏览器context，真实回调异常继续使运行失败。

私有用例通过[真实账户预置](../fixtures/README.md)、正式迁移和canonical本地生产生命周期执行。失败时在所选忽略cache中保留DOM/network trace和页面状态，诊断失败不会替代原始错误。实际通过范围、初次失败及独立Vite接收见[中央验证](../../../../.controller/application-composition/xsaasr-1/central-verification.md#library-first-production-browser-receipt-and-correction)，不能从同源导入推断通过。

`global-setup.ts` 和 `e2e-environment.*` 仅转接[canonical 生命周期](../../../../tests/e2e/README.md)，不复制环境和资源规则。根 [E2E 配置](../../../../vitest.e2e.config.ts)按显式应用发现本目录；真实产品入口见[client](../../client/src/app.tsx)与[admin](../../admin/src/app.tsx)，范围见[父入口](../README.md)。

[standalone-dev.case.ts](standalone-dev.case.ts)沿同一资料对象验证真实三Vite入口、原生密码与持久化、成员/staff及Origin拒绝、编辑深链刷新、双HMR和实际菜单退出/私有路径拦截。冷启动document导航与表单控件分别使用导航/交互预算，仍等待原生load完成；这不是产品SLO或性能改进。观察编辑深链前等待编辑器就绪，失败记录仍先于context销毁；具体运行结果仍由中央证据拥有。
