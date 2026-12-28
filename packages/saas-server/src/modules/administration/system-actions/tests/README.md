# 系统维护能力测试

验证系统维护在自身能力和命名空间内执行，并保留清理及索引操作的失败含义。

测试父级服务，注入独立缓存和供应商能力；不连接真实 Cloudflare 资源。

| 路径 | 职责 |
| --- | --- |
| [service.test.ts](<service.test.ts>) | 缓存隔离、配置缺失、CMS 门禁、重建顺序和供应商拒绝投影 |

能力与依赖见[父目录](../README.md)，应用选择见[system 装配](../../../../composition/admin/system.ts)。
