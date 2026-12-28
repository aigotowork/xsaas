# Analytics 交付规则

[delivery.ts](delivery.ts) 拥有事件身份、重试时间、交付状态及 Measurement Protocol 载荷映射等纯规则。[index.ts](index.ts) 是 Service、transport 与 [AnalyticsRepo](../repository/README.md) 复用这些规则的入口。

本目录不读取存储或请求上下文。发送、领取与恢复的调用顺序由 [server](../server/README.md) 负责。
