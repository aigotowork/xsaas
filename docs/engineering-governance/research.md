---
schema: document
description: 工程治理的官方资源、适配判断与持续研究记录
---

# 研究资料与工具选择

> [文档地图](../README.md) · [领域入口](README.md)

建立日期：2026-11-01。链接用于长期追溯；版本和支持范围以实际安装版本及验证为准。列入资料不代表安装或启用。优先复用仓库已有工具，避免为同一职责叠加多个扫描器。

## 官方与一手资源

| 资料 | 链接 | 用途与采用边界 |
| --- | --- | --- |
| Oxlint JavaScript plugins | https://oxc.rs/docs/guide/usage/linter/js-plugins | 在已有 Oxlint 增加项目 AST 规则；不能假设所有 ESLint 插件和 TS 类型 API 都兼容 |
| Oxlint type-aware | https://oxc.rs/docs/guide/usage/linter/type-aware | Promise、类型误用等检查；本仓已有固定版本的 lint 后端接线 |
| ESLint no-restricted-imports | https://eslint.org/docs/latest/rules/no-restricted-imports | 少量确定性的导入禁止；完整跨模块依赖图需另行处理 |
| dependency-cruiser | https://github.com/sverweij/dependency-cruiser | 研究循环依赖、允许/禁止依赖和模块入口；引入前验证 TS alias、type-only、动态导入与生成文件 |
| dependency-cruiser rules | https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md | 依赖约束的原生规则参考，避免自制通用依赖解析器 |
| eslint-plugin-i18next | https://github.com/edvardchen/eslint-plugin-i18next | 硬编码文案检查候选；仓库使用 use-intl，需验证接收点和豁免而非更换 i18n 栈 |
| no-literal-string | https://github.com/edvardchen/eslint-plugin-i18next/blob/main/docs/rules/no-literal-string.md | JSX/属性/调用参数等位置的参考；无法判断翻译质量或完整追踪字符串数据流 |
| SQLite query plan | https://www.sqlite.org/eqp.html | 理解 SCAN/SEARCH、临时排序和连接计划；输出格式不是稳定快照协议 |
| SQLite query planner | https://www.sqlite.org/queryplanner.html | 组合索引、排序、选择性和覆盖索引；字段有索引不代表成本有界 |
| D1 indexes | https://developers.cloudflare.com/d1/best-practices/use-indexes/ | D1 索引实践和成本；结合真实查询参数验证 |
| D1 prepared statements | https://developers.cloudflare.com/d1/worker-api/prepared-statements/ | 参数绑定及结果 metadata；本地观察不等于生产容量证明 |
| Drizzle ESLint | https://orm.drizzle.team/docs/eslint-plugin | update/delete 必须有 where 的现成规则；存在 where 不证明租户条件或逻辑正确 |
| OWASP Authorization | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html | 默认拒绝、每次请求授权、授权测试及资源归属 |
| OWASP API authorization | https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/ | BOLA/对象级授权和跨主体场景设计 |
| Semgrep taint analysis | https://semgrep.dev/docs/writing-rules/data-flow/taint-mode/overview | 不可信输入到危险调用；跨文件/跨函数能力需要核对具体引擎及授权 |
| Gitleaks | https://github.com/gitleaks/gitleaks | 密钥泄露扫描候选，与业务授权检查职责不同 |
| TypeScript project references | https://www.typescriptlang.org/docs/handbook/project-references.html | 后续物理 package 边界候选；当前不为治理强行拆包 |
| oRPC contracts | https://orpc.dev/docs/contract/procedure | 契约优先及运行时校验；现有 REST/SDK/CLI 产线继续复用 |

## 当前选型结论

1. 保留 Oxlint、Stylelint、TypeScript、Vitest、Vinext 和现有生成器作为第一层工具链；新增规则先验证既有原生能力。
2. 使用标准库和已有 AST/测试设施补充项目策略，不引入新的通用 lint 框架。
3. 目录边界先约束明确的依赖方向；全面依赖图工具保留为候选，先研究实际模块拥有者和合法入口。
4. 文案规则检查用户可见接收点，翻译目录完整性继续由当前测试负责。动态数据流、翻译质量和运行时第三方文案保留为显式限制。
5. 数据库以危险写法和真实查询性能证据分层治理；不建立“所有过滤字段必须有索引”的错误规则。
6. 权限策略完整性和业务授权分层验证；独立预期不得从被测实现的同一份配置反推。

公开入口专项的源码证据、结构方案比较以及 C4、TypeScript paths、Node exports、React 边界与依赖工具资料统一放在[模块设计](module-design.md)。用户已明确逻辑模块的契约/index/实现职责和按需实例原则；[应用 API](module-design/application-api.md)与[渐进结构/warning](module-design/progressive-structure.md)另有细化指导。已核对现有 Fallow 3.38.1 的 architecture/guard 与 boundaries 原生 schema，推荐优先验证已有能力；尚未增加依赖图工具、配置领域门控或选择物理拆包。

## 持续研究约定

2026-11-02 对上表 18 个链接执行实际 HTTP GET 可访问性检查，均返回 200；GitHub 分支、OWASP、Semgrep 和 oRPC 部分入口发生规范重定向。原始 URL、状态和最终目标保存在[资源检查证据](../../.controller/engineering-governance/verification/research/resources.tsv)。这只验证可访问性，不证明每项工具能力已完成适配。

新增资料记录官方链接、解决的问题、当前版本、采用/未采用理由、验证结果和相应规则。过时链接保留必要迁移说明。未实际读取或验证的能力标为候选；报告命令已通过时须链接实际证据。领域新增来源放在主题文档就近说明，跨领域资源才汇总到本表。
