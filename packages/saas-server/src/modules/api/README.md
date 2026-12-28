# API 数据声明

为公开、管理和私有传输提供 wire schemas，复用所属领域的有界输入。这里只定义传输值；身份准入、请求处理和业务 I/O 分别由运行时与原生服务负责。

| 子目录 | 职责 |
| --- | --- |
| [schemas](schemas/README.md) | 账户、工作区、商业、通信、内容及 bootstrap 的输入/响应表达 |

[contracts](../../contracts/README.md) 选择 schema 并声明操作元数据；[HTTP routes](../../runtime/http/routes/README.md) 使用原生 mapper 形成响应，oRPC 执行已声明的输入输出校验。新增操作先读 [API 内部设计](../../../../../docs/api/internals.md)，不能在此添加第二份操作注册。
