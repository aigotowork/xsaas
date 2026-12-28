# 把模板变成自己的产品

> [文档地图](../README.md) → [开发与验证](README.md)

先明确产品名称、使用者、工作区模式、语言和首批能力，再修改各自负责的配置。setup 处理资源项目名、站点 URL 与仓库身份；下面列出的品牌与内容仍需审阅。

| 决策 / 内容 | 负责位置 | 完成后检查 | 关联资料 |
| --- | --- | --- | --- |
| 产品名、URL、仓库、API Key 前缀 | `apps/starter/config/constants.ts`，项目包名在 `package.json` | 不再把新项目归属于模板；已发出的 key 需考虑兼容与迁移 | [setup](../setup.md)、[API Key](../api/key-system.md) |
| Logo 与 favicon | `apps/starter/config/constants/logo.ts` | 修改后 `pnpm logo:generate`，检查静态资源与 OG | [设计系统](../../packages/ui/src/README.md) |
| 主题与颜色 | `packages/ui/src/themes/default.theme.css` | light/dark、表单、页面和后台仍清晰可用 | [主题协议](../../packages/ui/src/themes/README.md) |
| 社交分享卡片颜色 | `packages/saas-server/src/modules/seo/og/og-image.tsx` 的 `COLORS` | 这些值是渲染器适配，不会自动跟随 CSS token | [SEO](../seo/README.md) |
| 标题、描述、品牌文案与法律文本 | 各 locale 的消息 catalog；根 metadata 在 `packages/saas-vinext/src/utils/root-metadata.ts` | 每个 locale 完整，作者和社交身份正确 | [i18n](../i18n/README.md) |
| Footer 与链接 | `apps/starter/host/src/app/[locale]/_components/site-navigation/footer.tsx` 及其消息 | 产品、法律、支持与外部链接正确 | [公共站点](../public-site/README.md) |
| 个人 / 团队工作区模式 | `apps/starter/config/constants/workspaces.ts` | 新建、邀请与原有团队访问符合规则 | [工作区](../identity/workspaces.md) |
| 套餐、产品、权益与价格 | `apps/starter/catalog/`，既有套餐入口见计费文档 | 版本、Stripe 映射和对原购买的承诺一致 | [计费](../billing/README.md) |
| CMS 与文件内容来源 | `apps/starter/config/cms-collections.ts`、`apps/starter/config/content-sources.ts` | 所选来源、语言、导航和未启用时行为正确 | [内容](../../apps/starter/content/README.md)、[SEO 内容](../seo/content.md) |
| SDK/CLI 产品身份 | `packages/client.config.json` | 修改名称、命令与前缀后重新生成和构建消费者 | [客户端包](../../packages/README.md) |
| 可选能力与部署配置 | `apps/starter/config/definitions.ts` 和受支持来源 | 存储目标与生效时机明确；不把开关当作凭据 | [配置说明](../configuration.md) |
| 搜索引擎索引 | 明确的生产部署配置 | 测试环境关闭；正确生产域名经过核对才启用 | [SEO 检查](../seo/checks.md) |
| 项目专属 AI 说明 | 项目自己的 `AGENTS.md` 与负责的 README | AI 能定位真实业务与修改边界 | [文档地图](../README.md) |

品牌与静态目录修改需要重新构建；部署输入与运行时覆盖的优先级、生效方式以配置说明为准。代码中的内部限额和状态规则不属于品牌配置，修改时进入其领域。目录职责见 [项目结构](structure.md)。

修改前先搜索现有定义，避免在多个页面复制同一条规则。验证命令以 [AGENTS](../../AGENTS.md)和 [package.json](../../package.json)为准；发布流程见 [生产准备](../getting-started/production.md)。
