# 通用组合组件

这里只维护不包含页面或业务规则、已有不同场景消费者的组件：复制按钮、确认交互、空态、相对时间。基础 UI components 与编辑器原语由 [design-system](../../../ui/src/README.md) 拥有。

新增组件默认放在最近的 `src/app/**/_components/`，空间布局放在所属 `_layouts/<subject>.layout.tsx`。同一模块多个页面复用不等于全站通用；公共目录不能导入页面实现、业务 Actions 或模块私有状态。

完整归属与样式约定见 [组件结构](../../../../docs/engineering-governance/component-structure.md)。只有接口与职责兼容的真实跨场景复用，才提升到这里。

四个共置 `*.stories.tsx` 分别展示确认的取消/等待/完成、复制的成功/拒绝/重试、长空态与固定时钟下的挂载后相对时间。复制、时间和异步完成由可恢复 fixture 控制，不执行业务服务；SSR 和真实持久化仍由应用测试验证。
