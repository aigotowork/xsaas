# 共享 UI

存储文档的 callout 标识由 [纯节点协议](src/editor/nodes/alert-block/alert-block-name.ts)拥有。编辑器与 CMS 读取同一声明，服务端无需加载 React 节点视图。

[src](src/README.md) 拥有视觉语义、素材、基础组件和编辑器基础设施。产品状态、导航准入、业务接口和应用配置由调用方拥有。

| 输入边界 | 使用方式 |
| --- | --- |
| [BrandMarkProvider](src/assets/families/brand-mark.tsx) | 应用传入唯一品牌几何数据；素材实现不导入产品配置。 |
| [FormValidationProvider](src/components/forms/form.tsx) | 特性层传入错误消息格式函数；表单插槽只负责 React Hook Form 和可访问性。 |
| [EditorMessagesProvider](src/editor/messages.tsx) | 编辑器宿主传入结构化标签和反馈；UI 不读取应用消息目录。 |
| [CmsIcon](src/components/content/cms-icon.tsx) 与 [CmsNavigationNodeIcon](src/components/content/cms-navigation-node-icon.tsx) | 公共站点与管理界面共享已净化 SVG、颜色规则和节点类型回退。 |
| [index.css](src/index.css) | 基础样式入口，显式发现 UI、客户端、管理端和主机共享类；编辑器资源按需导入。 |

维护组件索引时修改声明注释和 `.xmeta.yaml`；生成式子目录指南的流程见 [维护入口](src/AGENTS.md)。迁移期间生成与执行验证由控制器统一安排。
