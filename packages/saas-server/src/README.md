# 服务端源码地图

将领域事实、纯操作契约、应用依赖选择和传输适配分开拥有。消费者取得所需的具名能力，不通过内部 HTTP 绕回自身，也不构造进程全局的当前应用或身份。

| 目录 | 继续阅读 |
| --- | --- |
| [modules](modules/README.md) | 领域服务、值、规则、Repo 和存储声明；从所属领域的原生入口使用能力 |
| [contracts](contracts/README.md) | public/admin/browser 操作、schemas 和准入元数据的唯一注册 |
| [composition](composition/README.md) | 选择具体服务、产品输入、资源与请求/任务寿命 |
| [runtime](runtime/README.md) | HTTP/MCP、操作上下文、查询观测及技术工具 |
| [policy](policy/README.md) | 迁移后的策略拥有者导航；没有另一份共享常量实现 |
| [tests](tests/README.md) | ActionError 消息键与参数关系的编译期用例 |

静态声明和惰性传输图可以共享，身份、数据库 session 和效果回调只能在适用的 invocation 内使用。原生服务保留实时授权、租户隔离、原始时间、D1 batch、未知结果和提交后失败语义；装配不能以通用 CRUD 或回滚承诺替换它们。

纯契约和浏览器类型从独立子路径导入；不要为读取元数据加载服务图。最终操作选择、商业输入和迁移历史属于应用，`@xsaas/app/*` 是显式构建投影。修改边界先读 [模块设计](../../../docs/engineering-governance/module-design.md) 与 [server/data model](../../../docs/development/application-composition/server-and-data.md)。
