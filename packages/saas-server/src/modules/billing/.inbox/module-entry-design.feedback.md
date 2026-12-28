---
schema: document
description: Billing 公开入口角色和管理组合的设计反馈
---

# 公开入口与管理组合

来源：[工程治理模块设计](../../../../../../docs/engineering-governance/module-design.md)，本次仅研究，不修改 Billing。

当前 `index.ts` → `client.ts` 同时装配用户读取/checkout、可信 usage 和 admin wrappers；`client.ts` 导入 `src/lib/admin/billing/{mutations,workspaces}`，这些 wrappers 再调用 Billing 的 catalog/ledger/fulfillment。现有类型和 guard 不因此失效，但无法仅用“跨域必须从根入口导入”表达调用权限和依赖方向；目录图往返也不足以证明文件级运行时环。

后续设计请区分普通授权能力、可信 usage、source grant/reversal、纯 schema/扩展契约和管理适配，明确原生入口与消费者。根 client 不必聚合所有管理能力，core 不应反向依赖管理组合；现有合法纯子入口不能一并禁止。精确边界、迁移与兼容性由 Billing 拥有者结合真实调用者确定，不在本轮代改源码。

用户进一步明确：逻辑模块统一 index 且只导入/导出，contracts 拥有公开接口与协议值，确需实例才用工厂，应用选择依赖并组装实例。Billing 的默认模块级 client 与隐式资源/配置依赖需要按此分析；先在现有模块内厘清契约和语义文件，不因 user/admin/usage 角色就各建一套子模块。仅当独立消费、依赖或生命周期证明必要时再拆边界。
