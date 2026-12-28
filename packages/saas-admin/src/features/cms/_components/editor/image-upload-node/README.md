# CMS 图片上传节点

为富文本提供上传占位节点、已有媒体选择，以及取消/失败后的安全插入。

SimpleEditor 配置扩展与上传函数；FeaturedImageUpload 也消费 MediaLibraryPicker。媒体读取经生成的 CMS Action，图片结果由纯选择逻辑整理。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](<index.tsx>) | 重导出节点扩展与类型。 |
| [image-upload-node-extension.ts](<image-upload-node-extension.ts>) | 声明节点配置、插入命令并绑定 React 节点视图。 |
| [image-upload-node.tsx](<image-upload-node.tsx>)、[image-upload-node.scss](<image-upload-node.scss>) | 上传队列、取消、重试、删除及节点布局。 |
| [media-library-picker.tsx](<media-library-picker.tsx>) | 通过分页搜索选择现有 CMS 媒体。 |
| [image-upload-result.ts](<image-upload-result.ts>)、[image-upload-result.test.ts](<image-upload-result.test.ts>) | 保留文件身份，选择成功结果并覆盖部分失败和移除。 |
| [image-upload-error.ts](<image-upload-error.ts>)、[image-upload-error.test.ts](<image-upload-error.test.ts>) | 将受控拒绝与未知错误映射为安全反馈。 |
| [AGENTS.md](<AGENTS.md>)、[.xmeta.yaml](<.xmeta.yaml>) | CMS 适配边界和说明元数据。 |

上传调用见 [上传适配器](<../image-upload.ts>)；配置入口见 [SimpleEditor](<../simple/README.md>)。

媒体读取 effect 依赖当前分页/搜索、稳定 Action 与已翻译错误字符串，避免把每次读取都会新建的 `t.format` 代理作为请求依赖。保留 300ms 搜索合并、20 项分页、重试和失效响应保护。每个上传进度条以原始文件名命名，辅助技术可区分并行文件。
