# OAuth 生命周期策略

[oauth.ts](oauth.ts) 声明 access/refresh token 和客户端注册的寿命、续期/清理预算及 grant snapshot 的 TTL/版本。原生 provider options、[维护能力](../maintenance.ts) 与凭据快照使用同一组声明；端点地址和产品开关仍由应用拥有。

本目录不读取 KV 或当前请求。改变 token 寿命时需同时理解续期、过期清理和快照失效语义，不能让依赖升级悄悄改写注册期限。协议组装见 [protocol](../protocol/README.md)，原生存储与保留边界见 [OAuth](../README.md)。
