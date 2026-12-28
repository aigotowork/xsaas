# 页面 Markdown 指令

[markdown-directives.ts](markdown-directives.ts) 拥有页面写入的 `data-markdown` 属性及 skip/unwrap 词汇，[HTML 转换器](../representations/README.md) 读取它们来决定 Markdown 表达。

公开页面、导航控件和 [UI](../../../../../ui/README.md) 按叶子导入同一声明。可访问性属性继续表达可访问性，不能代替内容转换指令。这里不解析 HTML 或决定内容发布；来源和转换能力从 [Content](../README.md) 进入。
