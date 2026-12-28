# 配置解析测试

验证部署标量、服务就绪状态、公开投影和构建输入的读取边界。

围绕 config 的纯解析与运行时来源构造配置，不连接真实集成服务。

| 路径 | 职责 |
| --- | --- |
| [resolve.test.ts](<resolve.test.ts>) | 集成组合、开关、输入界限和安全诊断 |
| [server.test.ts](<server.test.ts>) | Worker 标量优先级及非标量绑定排除 |
| [build-input.test.ts](<build-input.test.ts>) | 运行时环境为空时的构建注入保留 |
| [auth-providers.test.ts](<auth-providers.test.ts>) | 原生 OAuth/OIDC provider 配置与公开元信息 |
| [analytics.test.ts](<analytics.test.ts>) | 分析启用、secret 和就绪状态投影 |
| [site.test.ts](<site.test.ts>) | 站点 origin 规范化与 manifest 开发端口 |
| [auth-origins.test.ts](auth-origins.test.ts) | 仅开发 loopback 的有限同 hostname origin，拒绝无效 origin/端口 |
| [shared-policy.test.ts](shared-policy.test.ts) | 现有导出指向唯一共享规则；不同应用身份派生互不串用 |

配置职责和各输入的拥有者见[父目录](../README.md)，原生解析与部署输入定义由[共享配置策略](../../../../packages/saas-server/src/modules/configuration/policy/README.md)拥有。运行时开关场景由相邻 [features 测试](../features/README.md)覆盖。检查范围按根 [AGENTS](../../../../AGENTS.md#check-scope-and-ownership) 选择；这些测试源码不代表已运行或通过。
