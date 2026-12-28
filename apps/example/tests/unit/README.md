# 业务组合单测

[library.test.ts](library.test.ts)使用所选应用的真实内容文件和共享 ContentService，验证 library 的发布列表、文章读取、草稿/缺失排除、注入时钟及来源不可用时拒绝。只替换 Node 环境的 `server-only` 标记，不替换服务行为。

[action-context.test.ts](action-context.test.ts)使用应用的真实准入工厂和共享策略，在框架容器/原生身份能力边界显式替身，验证可信 IP、可变 Cookie、响应 Cookie、已选 cookie/verified/live-admin 接线、匿名拒绝、准入后鲜读与真实 stored-locale 投影。未选 CMS 仍拒绝。实际原生身份与存储由集成场景覆盖。

由根[consumer unit 配置](../../../../vitest.application.config.ts)发现，原生内容插件读取应用输入。业务实现见[应用 library](../../server/library.ts)，范围与执行见[父入口](../README.md)。

[workspace-library.test.ts](workspace-library.test.ts)声明资料领域的授权顺序、guest 能力、来源撤回与失败区别、重复/CAS 拒绝、staff 每次复核和伪造作者剥离。本轮增加三状态、选择上限不影响持久读取、按需locale单次读取、停用locale的原生输入/输出与编辑、持久仓储错误不得被元信息恢复吞没，以及严格新增拒绝。正控制使用真实应用Content；异常/容量控制显式替换Content结果，repo、Team和staff capability是单测替身，不能据此证明D1、实际身份或租户策略已集成。实际执行及接收边界见[Library领域任务](../../../../.controller/application-composition/xsaasr-1/tasks/library-read-domain.md)；真实存储与HTTP授权由[集成场景](../integration/README.md)接收。

[capability-closure.test.ts](capability-closure.test.ts)使用已安装 TypeScript 的原生 API，读取两应用实际 tsconfig 和完整 source files，包含 type-only 与 dynamic import 边。Example 必须保留 current-session、workspace selection、caller、password feedback 与真正 AdminApp，同时排除完整账户/Team、bearer purge、CMS、邮件等未选实现；Starter 为相同实现的正控制。它不替代严格诊断、浏览器依赖门控或原生运行，也不改 include/exclude 或生成物来构造通过。此用例尚未运行。
