# 命令编排共享工具

由部署度量、生成脚本、setup 与测试启动器消费的 Node 工具。它们处理本地文件、配置或执行输入，不承载应用领域服务。

| 文件族 | 职责 |
| --- | --- |
| [parse-wrangler.mjs](parse-wrangler.mjs)、[deploy-site-url.mjs](deploy-site-url.mjs) | Wrangler 读取、部署地址与 zone 选择；后者附聚焦测试 |
| [env-file.mjs](env-file.mjs) 与对应测试 | 原子更新环境文件 |
| [integration-shards.mjs](integration-shards.mjs) 与对应测试 | 集成测试分片计划、文件集合与独立缓存目录 |
| [local-email-log.mjs](local-email-log.mjs) 与对应测试 | 从本地邮件日志提取消息 |
| [metrics.mjs](metrics.mjs) 与对应测试 | 解析构建/启动/TTFB 输出并记录指标 |
| [server-action-source.mjs](server-action-source.mjs) | 为 Actions 生成器渲染原生入口源码 |
| [noop-module.mjs](noop-module.mjs)、[workers-runtime-stub.mjs](workers-runtime-stub.mjs) | 普通 Node 导入生成图时的 server-only/Workers 模块替身 |

命令选择见[scripts 入口](../../../../scripts/README.md)，替身的使用边界以调用方 loader/config 为准，真实运行时验证见[测试说明](../../../../docs/development/testing.md)。
