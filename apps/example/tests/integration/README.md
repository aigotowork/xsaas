# Example HTTP 集成

[library-http.test.ts](library-http.test.ts)在真实 workerd 环境调用应用的生成 REST/RPC adapters，通过原生 typed clients 验证实际发布列表、同源/媒体/大小准入和未选路由拒绝。

REST 的原生 JSON 将观察日期编码为 ISO 字符串。测试从应用的规范 schema 派生只接受合法 ISO 的响应解码，再由 ResponseValidationPlugin 完成转换并验证原始 Date 输出；RPC 使用自己的原生 Date 编解码。负例只篡改真实服务响应，验证缺失、非字符串、无效 ISO 和其他输出字段错误均被拒绝。产品页面使用 RPC，不为此测试增加生产 REST 工厂。生成 SDK 的日期类型仍是 REST 字符串；外部 SDK/CLI 消费由独立的[消费者门控](../../../../packages/tests/README.md)验收。

根[consumer integration 配置](../../../../vitest.application-integration.config.ts)复用原有 D1 迁移和 co-bound KV 环境，并发现共享资源隔离场景。应用组合见[server/http.ts](../../server/http.ts)，测试输入与边界见[父入口](../README.md)。

[workspace-library-repo.test.ts](workspace-library-repo.test.ts)直接执行真实 Drizzle/D1：并发唯一保存、revision CAS、跨租户隔离、游标分页、作者删除保留 notes、team 删除只级联其自有 rows。本轮增加历史locale的精确拼写、唯一性、跨租户lookup和CAS；测试依赖既有正式迁移，不手写CREATE TABLE或新增DDL。

[workspace-library-http.test.ts](workspace-library-http.test.ts)经真实应用HTTP与原生oRPC client登录，使用原生密码散列和独立cookie jar；声明guest可见性、跨租户拒绝、staff降权、成员/会话撤销，以及实际提交后丢失原始响应并按唯一内容引用读取的单次命令恢复。本轮仅在测试中变化文件manifest，保留真实ContentService，触发其预算失败/确认下架，验证成员与staff读取、编辑/删除、CAS及恢复不被元信息失败阻断；choices/create仍拒绝。历史locale通过storage port建立已有行，再经原生HTTP输出、lookup、编辑和新建输入拒绝验证。只在隔离测试中通过真实identity/Team存储建立前提，生产业务不写共享私有表。实际执行及限制见[Library中央接收](../../../../.controller/application-composition/xsaasr-1/central-verification.md#library-domain-source-receiving-and-native-checks)。

[native-auth-selection.test.ts](native-auth-selection.test.ts)直接调用真实 Better Auth HTTP 与内部 API，覆盖未装注册/恢复/验证/资料写入拒绝、原生会话持久化与退出、未验证/封禁拒绝、双限流和 cookie/secret/origin 隔离。这些场景使用正式生成历史与原生Worker资源；实际结果和范围由[中央接收](../../../../.controller/application-composition/xsaasr-1/central-verification.md#selected-application-receiving-2026-11-10)记录。
