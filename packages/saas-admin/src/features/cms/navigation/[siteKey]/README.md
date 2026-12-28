# CMS 导航工作台

为一个配置导航读取最新树、关联条目及翻译覆盖，启动浏览器导航编辑器。

页面验证管理员与导航配置，通过应用 CMS 服务从存储读取最新树，避免以旧树覆盖后续保存；初始 entryId 用于定位节点。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 服务端配置与读取、本地化标题及工作台组装。 |
| [_components/](<_components/README.md>) | 草稿协调、树交互、节点编辑、图标选择与保存反馈。 |
| [_layouts/](<_layouts/README.md>) | 工具栏、树与节点面板的响应式区域布局。 |

导航业务规则见 [CMS 服务](<../../../../../../saas-server/src/modules/cms/README.md>)；配置声明见 [CMS 配置](<../../../../../../../apps/starter/config/cms-collections.ts>)。
