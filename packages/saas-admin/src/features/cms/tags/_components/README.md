# CMS 标签界面组件

为标签列表与新建/编辑页面提供表格、字段表单和语言兄弟切换。

页面传入服务端标签及覆盖数据；写入通过生成的 CMS Actions，翻译切换复用 CMS 共享语言组件和写后反馈。

| 路径 | 职责 |
| --- | --- |
| [tags-table.tsx](<tags-table.tsx>) | 显示规范标签、使用量与翻译覆盖。 |
| [tag-form.tsx](<tag-form.tsx>) | 复用 RHF/schema 处理创建、更新、删除及失败输入。 |
| [tag-locale-switcher.tsx](<tag-locale-switcher.tsx>) | 创建缺失翻译，保留 slug 组与 AI 复制回退提示。 |

字段约束见 [标签 schema](<../../../../../../saas-server/src/modules/cms/schemas/tag.schema.ts>)；读取上下文见 [标签路由](<../README.md>)。

[tags.stories.tsx](<tags.stories.tsx>) 覆盖实际表单校验、成功/失败提交、保留输入、翻译上下文和空/有数据表格。记录来自配置与启用语言，Actions 在 Storybook 专用边界受控。

校验场景断言字段无效，并在目录中的真实错误文字挂载后重试其可见状态；随后确认错误属于原生 ErrorList 的 `.ant-form-item-explain` 容器，等待错误动效标记及这些容器和错误条目自身的动画结束，再交给 a11y 扫描。此范围包含影响错误文字对比度的透明度、折叠高度和位移动效，不要求按钮 wave 等无关动画结束，也不改局部颜色。成功提示按挂载后真实可见状态验证，仍断言原生 Action 的名称和自动 slug 输入。
