# Token 分类与使用

CSS 是浏览器值的权威来源；这里说明语义，不复制一份 JSON 数值表。主题文档引用角色，工作台直接读取源码。未来需要跨平台生成时再引入 DTCG/Style Dictionary，不能同时维护两套手写值。

| 层 / 来源 | Token | 含义与选择理由 |
| --- | --- | --- |
| [基础尺度](foundations.tokens.css) | `--ds-space-unit`、`--ds-space-1/2/3/4/6/8` | 四分之一 rem 节奏；尺度不说明组件用途 |
| 同上 | `--ds-border-thin` | 控件、分隔线的细边；像素宽度不随字体放大 |
| 同上 | `--ds-radius-offset-sm/lg` | Shadcn 半径派生偏移；主题 `--radius` 必须大于最大减量 |
| 同上 | `--ds-content-detail/editor` | 详情与编辑页面的共享内容宽度上限；使用 rem 支持字号缩放 |
| 同上 | `--ds-grid-cell` | 营销网格的基础节奏，不用于表单布局 |
| [共享语义](semantic.tokens.css) | `--layout-gutter-compact` | 紧凑视口的内容边距 |
| 同上 | `--admin-header-height` | 后台工具栏的固定工作高度，保留现有 56px 导航区域 |
| 同上 | `--layout-detail-max`、`--layout-editor-max` | AdminPage 空间变体的内容上限 |
| 同上 | `--control-gap`、`--surface-padding` | 相邻控件的间隔、表面内部留白；供公共类/局部别名消费 |
| 同上 | `--border-width`、`--grid-line-width`、`--grid-cell-size` | 通用细边与营销网格的独立可调参数 |
| [断点](_breakpoints.tokens.scss) | `$compact-max` | Ant Design xs 的上界；仅构建期，不能被侧栏调色器实时修改 |
| 同上 | `$medium-min`、`$wide-min` | 共享中等与宽视口的起点，对齐 Tailwind md/xl 的 48rem/80rem；Sass media query 消费同一尺度，保留 rem 与现有布局几何 |
| [Tailwind 适配](../adapters/tailwind/theme.css) | `--font-sans/display/mono` | 平台原生正文、标题、代码字体栈；没有网络字体请求 |

颜色语义在每个 [主题包](../themes/README.md) 中完整声明：

| 角色 | 用途与约束 |
| --- | --- |
| `--background` / `--foreground` | 页面底色与主要内容色 |
| `--card` / `--card-foreground` | 卡片表面与内容 |
| `--popover` / `--popover-foreground` | 浮层表面与内容 |
| `--primary` / `--primary-foreground` | 主要操作的表面与内容；不是整页品牌涂色 |
| `--secondary` / `--secondary-foreground` | 次要操作与承载内容 |
| `--muted` / `--muted-foreground` | 弱化表面与次要文字，仍需足够对比度 |
| `--accent` / `--accent-foreground` | 悬停、强调和选中表面，不代替危险语义 |
| `--destructive` / `--destructive-foreground` | 破坏性操作；不能因换风格改变含义 |
| `--error-foreground` | 表单错误标签与说明；在内容表面上保持文字对比，不复用破坏性按钮底色 |
| `--border`、`--input`、`--ring` | 结构边界、输入边界和键盘焦点；互不替代 |
| `--chart-1` 至 `--chart-5` | 数据序列；颜色不能成为唯一的系列区分方式 |
| `--sidebar` 及其 foreground/primary/accent/border/ring 配对 | 导航区表面、内容、主动作、强调、边界与焦点 |
| `--edge` / `--edge-foreground` | 营销局部信号，不自动推广为全部控件的默认色 |
| `--radius` | 主题的基础圆角，Tailwind 的 sm/md/lg/xl 由其派生 |

新增 token 先问“已有哪个角色表达这个需要”。只在真实共享需求出现时提升到本目录。局部文件例如 `.account-panel { --account-panel-gap: var(--control-gap); }`；确需独有值时，在同目录 `account-panel.tokens.css` 定义并注释其用途与约束。不要以 `--account-panel-gap: 13px` 散落在普通样式文件中。

允许的结构字面值：零、完整比例、单轨网格、透明色/当前文字色以及标准布局关键字。`1px` 不是通用豁免，透明色不意味着透明度数值都可散落。门控能发现字面值，无法证明变量名具有正确的领域语义。
