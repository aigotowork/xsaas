# CMS 内容集合

一个配置集合贡献列表、新建和编辑流程。宿主的 Admin catch-all 负责首次准入；SPA 在同一 data router 中定义实际页面，读取和写入复用 canonical cookie HTTP 操作。

[_workspace](<_workspace/README.md>) 拥有 router contribution、loader、screen、查询 adapter 和离开保护；[_components](<_components/README.md>) 拥有表格、条目表单、翻译、图片和版本历史。旧集合级 catch-all 不再创建第二个 router。完整状态约束见 [CMS 工作区设计](../../../../../../docs/admin-console/client-workspace.md)。
