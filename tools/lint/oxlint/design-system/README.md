# 样式门控与迁移债务

`project/no-inline-styles` 已进入根 Oxlint 配置。对 `src/` 内的 JSX `style`、`styles`、`contentStyle`、`bodyStyle`、`headerStyle`、`footerStyle` 和 `<style>` 元素报错；变量表达式也不是豁免。`className` 和 token 定义是常规路径。

`inline-style-debt.json` 记录接入时已存在的文件、属性源码和数量，允许逐项迁移。它不是文件白名单：新文件、改变样式内容、增加相同属性数量都会失败。记录不自动增长；删除样式后也应删除对应记录，防止闲置额度被复用。不要通过更新债务表来“修复”新增违规。

Satori 的 OG 渲染模块在根配置有明确例外：它依赖 inline layout objects，不能读取浏览器 CSS。邮件 HTML 字符串、框架内部注入的样式不是此 JSX 规则的检查对象。动态位置/用户内容颜色等真实运行时输入，应关在小型适配器中，优先只传 CSS 自定义属性，必要时使用带原因的单点 suppression；不能拿运行时数据作借口传入整套固定布局。

该规则不追踪 JSX spread、组件转发对象、DOM `style` mutation、第三方生成 CSS，也不扫描任意值 Tailwind 字符串。它是新增显式内联声明的门控，不是整个视觉语义的证明；这些边界仍需代码评审和针对性的后续约束。

`pnpm run lint:styles` 使用 Stylelint 的 SCSS 解析器和 [本地规则](../../stylelint/design-system.mjs)，检查 CSS/SCSS 声明和媒体/容器条件中的数值、颜色函数与十六进制值；`var()` 的字面值 fallback 也会被检查。命名颜色由标准 `color-named` 规则检查。已迁移的 tokens/themes/styles/adapters 严格报错，尚未转换的组件和业务样式先提示；目录搬迁不等于完成 token 转换。`*.tokens.css/scss`、`*.theme.css` 只允许变量声明拥有原始值，普通声明仍被检查。

结构例外是具体语义：零、`100%` / 完整视口、`1fr`、网格行列索引、opacity/flex 等的单位恒等值，以及 transform 中的 ±1。`1px`、半透明值、局部普通样式中的字面值变量不会自动豁免。字符串/URL 不作为数值解析；vendor 文件的排除是明确的上游边界。无法从静态数字判断变量命名和布局是否合理，也不自动把数字转换成新 token。

参考过 `stylelint-declaration-strict-value`：它适合按属性要求变量，但默认允许任意函数，不能直接落实本项目对 calc/fallback 内字面值和结构例外的区分。本规则仅拥有这层项目策略；CSS 与值解析复用 Stylelint、postcss-scss、postcss-value-parser。

素材资源有独立 warning：Oxlint 的 `project/require-semantic-assets` 提示消费处直引图标库、编辑器 glyph、图片文件、原始 Logo、内联 SVG 和 JSX 固定媒体路径；Stylelint 的 `design-system/require-semantic-assets` 提示 CSS 的裸 `url(...)`。资源源目录/主题文件可以定义 `--asset-*` 映射，使用处引用变量。业务动态图片、字体源、SVG 本地片段和纯类型导入有明确边界；详见 [素材策略](../../../../.controller/design-system-assets/lint-policy.md)。Warning 不证明主题映射完整，也不自动失败 CI。
