# 设计系统 Stylelint 插件

由根 `stylelint.config.mjs` 加载，对 CSS/SCSS 的字面量值和资源引用提供项目设计系统约束。

| 文件 | 职责 |
| --- | --- |
| [design-system.mjs](design-system.mjs) | `no-magic-values` 与 `require-semantic-assets`：值解析、token 声明和资源来源边界 |
| [design-system.test.ts](design-system.test.ts) | Stylelint 实际执行下的合法/非法值、资源和例外回归 |

检查区分 token/theme 来源文件与普通消费样式。生产值和语义资产由[设计系统](../../../packages/ui/src/README.md)拥有，规则启用范围见[根配置](../../../stylelint.config.mjs)，维护约定见[治理说明](../../../docs/engineering-governance/README.md)。
