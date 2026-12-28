# D1 数据库访问

供服务装配和原生存储代码取得带类型的 D1 会话。工厂接受绑定或惰性绑定读取器及规范 relations；构造阶段不获取数据库资源。

所选应用适配保留主库、只读副本和显式会话客户端入口。请求读复用由 runtime 作用域承载，写入调用不沿用外层只读缓存。

| 路径 | 职责 |
| --- | --- |
| [access.ts](<access.ts>) | 按应用隔离的注入式数据库工厂 |
| [index.ts](<index.ts>) | 把所选应用 schema 与 Worker D1 绑定接到原有 API |
| [d1-write.ts](<d1-write.ts>) | 原生时间戳编码和条件插入结果判断 |
| [access.test.ts](<access.test.ts>) | 惰性获取、会话约束与请求/应用隔离回归 |

生命周期见[request-read-scope](<../runtime/request-read-scope.ts>)；存储层导航见[server storage](<../../../saas-server/src/runtime/storage/README.md>)。
