# 样式适配

`tailwind/theme.css` 把公共语义角色映射为 Tailwind v4 的 `--color-*` 和圆角工具类，同时声明浏览器原生字体栈。保留 Shadcn 的变量名和工具类接口；`src/app/globals.css` 仍是 CLI 可发现的应用入口，通过 import 组合系统，不再维护数值。

TipTap 的共享资源保留懒加载边界：

- `_content.tokens.scss`：已保存文档需要的调色板、边框、选择与高亮色；由 `cms-content-styles.scss` 和编辑器消费。
- `_editor.tokens.scss`：仅编辑器工具条、调色板和动效尺度。
- `_keyframes.scss`：仅编辑器动效，消费 editor tokens。

正文/编辑器各自的布局、节点样式和行为继续归 TipTap 组件 owner。本次只迁移共享来源与引用，不改写保存内容中的 `--tt-*` 名称，也不把这些资源引入全局入口。旧命名中的 `--white` / `--black` 暂保留以免破坏保存内容和上游节点约定；后续命名空间清理需要其 owner 核对消费者。

后台 AdminConsoleProvider 开启 Ant Design 原生 cssVar 输出。App 提供变量作用域，公共类可引用 --ant-color-bg-container / --ant-color-border-secondary；不复制 theme.useToken() 的值为另一套常量。明暗算法和 seed 的来源不变，此桥接不代表 Ocean CSS 主题已接管 Ant Design seed。
