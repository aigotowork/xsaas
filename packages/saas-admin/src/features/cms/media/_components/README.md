# CMS 媒体列表组件

为媒体库页面分离服务端分页读取和浏览器表格交互。

MediaLibraryPage 在 Suspense 下渲染 MediaListTable；列表与删除调用生成的 CMS Actions，并复用 CMS 写后警告。

| 路径 | 职责 |
| --- | --- |
| [media-list-table.tsx](<media-list-table.tsx>) | 服务端读取有界媒体页、实际使用数和分页总量。 |
| [media-table.tsx](<media-table.tsx>) | 缩略图、使用数、详情链接和 URL 分页。 |
| [media-table-actions.tsx](<media-table-actions.tsx>) | 按使用情况限制删除，保留确认及失败反馈。 |
| [format-file-size.ts](<format-file-size.ts>) | 供媒体列表和详情使用的本地化二进制大小格式化。 |

详情页面见 [媒体详情](<../[mediaId]/README.md>)；媒体输入声明见 [媒体 schema](<../../../../../../saas-server/src/modules/cms/schemas/media.schema.ts>)。

[media.stories.tsx](<media.stories.tsx>) 覆盖真实客户端表格、空集合、使用中删除保护和失败删除弹窗。[media-list-table.test.tsx](<media-list-table.test.tsx>) 在服务端读取边界验证页码投影和错误回退；异步装配器保留在服务端；单测等待真实装配器，检查其返回的 MediaTable/Alert 投影，不把异步读取放入浏览器组件树。

失败删除场景先等待原生取消按钮恢复可用，再按 Escape，并等待弹窗关闭及触发按钮重新获得焦点；失败反馈和重开行为保持真实组件所有。

失败删除的 Escape 场景先断言当前焦点确实属于弹窗，再经原生浏览器键盘发键，覆盖 rc-dialog 读取 legacy keyCode 的合同；不手动聚焦或改写生产取消回调。弹窗关闭、恢复触发器焦点及重新打开均保持原生断言。
