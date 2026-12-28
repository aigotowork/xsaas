# CLI 共享运行时

公共与管理 CLI 的生成入口调用 `runCli`，将各自的产品配置、operation 元数据和 SDK 注入这里。构建时将此私有 workspace 与 Commander 一起打包进可执行文件。

| 文件 | 职责 |
| --- | --- |
| [index.mjs](index.mjs)、[index.d.mts](index.d.mts) | 命令树、profiles/auth 命令、operation 执行及调用契约 |
| [config.mjs](config.mjs) | profile、环境/参数选择、凭据文件与锁 |
| [oauth.mjs](oauth.mjs) | PKCE 登录、刷新、退出与标准输入读取 |
| [inputs.mjs](inputs.mjs) | 从生成 schema 解码 flags、JSON body 与文件输入 |
| [errors.mjs](errors.mjs) | 错误类别、结果输出与退出处理 |
| [package.json](package.json) | 私有包身份与 Commander 依赖 |

生成链与分发边界见[客户端总入口](../README.md)，行为验证见[消费者测试](../tests/README.md)。本地 `node_modules/` 由包管理器维护。
