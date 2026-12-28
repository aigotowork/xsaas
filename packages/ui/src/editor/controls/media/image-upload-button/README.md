# 图片占位插入按钮

插入 imageUpload 节点，触发宿主提供的上传界面。

宿主必须注册 imageUpload；此控件通过 insertContent 插入节点，上传请求归 CMS。由上层编辑工具条消费。

| 路径 | 职责 |
| --- | --- |
| [index.tsx](index.tsx) | 按钮、hook 与插入命令导出 |
| [image-upload-button.tsx](image-upload-button.tsx) | 插入按钮与快捷键徽标 |
| [use-image-upload.ts](use-image-upload.ts) | 扩展检查、节点插入与状态/快捷键 |

导出用法见 [AGENTS.md](AGENTS.md)；editor、Ant Design 与 locale provider 的接入条件见 [编辑器入口](../../../README.md)。
