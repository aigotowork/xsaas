# 已提交事实生产者

把可信账户/工作区和商业事实投影为共用分析事件，保留原始发生时间、来源身份及同意上下文。

身份、Teams 与 Billing 通过[应用装配](../../../composition/analytics/README.md)调用；server events/context 能力负责入库和关联。

| 路径 | 职责 |
| --- | --- |
| [account-workspace/README.md](<account-workspace/README.md>) | 成功认证、注册、验证及协作事实投影 |
| [commerce/README.md](<commerce/README.md>) | Checkout、购买、退款与订阅事实投影和恢复 |

事件名和可接受数据见[catalog](../catalog/README.md)，交付与重试由[server](../server/README.md)拥有。
