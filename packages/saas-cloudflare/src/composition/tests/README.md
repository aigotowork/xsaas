# 平台资源装配测试

验证外部资源目录只投影可展示的资源身份，不把凭据或平台绑定传给界面。

该测试消费父级 external-resources 装配，使用受控配置覆盖资源投影边界。

| 路径 | 职责 |
| --- | --- |
| [external-resources.test.ts](<external-resources.test.ts>) | 资源标识、敏感配置和 capability binding 的投影验证 |

实现见[external-resources.ts](../external-resources.ts)，原生资源入口见[领域 README](../../../../saas-server/src/modules/external-resources/README.md)。
