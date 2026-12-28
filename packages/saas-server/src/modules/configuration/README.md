# 共享配置能力

拥有可复用的配置含义和运营覆盖存储声明。应用提供产品身份、环境来源与数据库；共享策略不自行选择当前应用。

| 子目录 | 职责 |
| --- | --- |
| [policy](policy/README.md) | 显式环境输入的解析、诊断、安全公开投影、功能选择和受信任 origin 决策 |
| [storage](storage/README.md) | 功能覆盖当前版本及追加式运营审计表 |

通用 DTO 和产品无关界限由 [contracts/configuration.ts](../../contracts/configuration.ts) 与 [contracts/policy.ts](../../contracts/policy.ts) 拥有。选定应用的 config 适配器选择环境优先级、请求读取和持久化；纯解析不能读取绑定或泄露诊断输入值。配置场景见 [配置指南](../../../../../docs/configuration.md)。
