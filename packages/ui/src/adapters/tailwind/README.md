# Tailwind 语义映射

将设计系统的语义变量暴露为 Tailwind v4 工具类使用的颜色、圆角、间距与字体。

[公共 CSS 入口](../../index.css) 导入此映射，应用通过 `globals.css` 加载；实际设计值来自 tokens 与 themes。

| 路径 | 职责 |
| --- | --- |
| [theme.css](theme.css) | `@theme inline` 别名与浏览器原生字体栈 |

改数值先读 [token 分工](../../tokens/README.md) 与 [主题协议](../../themes/README.md)；应用组合见 [设计系统入口](../../README.md)。
