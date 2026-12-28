# 设计系统工程工具

## 模块说明

维护设计系统的生成和迁移工具，运行方式由[组件工具](components/README.md)说明；整体职责见[设计系统](../../packages/ui/src/README.md)。

## 依赖关系

由根设计系统命令与 lint 使用，读取原生导出和目录元数据；生产应用不加载这些工具。

## 目录与文件

| 目录 | 职责 |
| --- | --- |
| [components/](components/README.md) | 组件指南生成、目录检查和迁移编排 |
