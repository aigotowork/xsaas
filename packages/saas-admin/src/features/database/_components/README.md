# 数据库工具组件

协调数据库工具切换，并展示字典、预设查询表单及场景结果。

[数据库页面](<../screen.tsx>) 传入字典、场景与图目录；DatabaseInspector 使用 inspector 查询参数，保留各工具状态并按需加载探索器。场景执行消费 [类型化浏览器 HTTP 客户端](<../../../../../saas-client/src/runtime/browser-http-client.ts>)。

| 路径 | 职责 |
| --- | --- |
| [database-inspector.tsx](<database-inspector.tsx>) | Studio/字典/场景/探索页签与页面框架 |
| [database-dictionary.tsx](<database-dictionary.tsx>) | 表、字段与关系字典的披露 |
| [database-scenarios.tsx](<database-scenarios.tsx>) | 预设场景选择、参数校验与执行 |
| [database-scenario-results.tsx](<database-scenario-results.tsx>) | 场景记录、指标及查询信息展示 |
| [database-scenarios.test.tsx](<database-scenarios.test.tsx>) | 场景参数、结果与展示回归 |
| [database.stories.tsx](<database.stories.tsx>) | 字典筛选/空态、查询校验/成功/失败、截断/空结果和真实检查器页签；Studio BFF 显式不可用，仅验证检查器壳与页签 |
| [database.fixture.ts](<database.fixture.ts>) | 有界成员关系投影、部分查询/执行证据与受控 HTTP；复用原生结果图 selector，不访问 D1 |
| [database.preview.tsx](<database.preview.tsx>) | 生产管理 Provider、主题及内存 URL adapter；退出场景恢复外部效果 |
| [explorer/](<explorer/README.md>) | 关系图、执行快照与诊断工作区 |

场景和图合同见 [数据库检查服务](<../../../../../saas-server/src/modules/administration/database-inspector/README.md>)；专业 Studio 入口见 [Studio adapter](<../studio.client.tsx>)。

Inspector 使用共享 [AntdTabs](<../../../../../ui/src/components/navigation/antd-tabs.tsx>) 为实际标签集合命名，将原生溢出按钮保留为兄弟控件；既有 inspector 查询状态、持久面板和延迟探索器不变。

Inspector 场景的窄屏分支通过真实溢出列表键盘选择场景工具，验证关闭/重开、触发器焦点、活动选项及原生内存 URL adapter 的 inspector 更新；保留桌面点击路径和零查询请求断言。

参数拒绝场景保留原错误 Alert 与零 HTTP 调用断言，并沿无效字段实际的 `aria-describedby` 关系检查帮助文字和可访问描述，等待帮助文字及其祖先的不透明状态稳定后交给原生 axe；不关闭表单动画或改变校验规则。
