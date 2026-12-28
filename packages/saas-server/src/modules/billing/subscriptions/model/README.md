# 订阅生命周期政策

## 模块说明

集中定义 Stripe 订阅状态对应的保留、权益、替换和取消决策。业务背景见[计费](../../../../../../../docs/billing/README.md)。

## 依赖关系

使用 Stripe 状态类型；由订阅、结账、取消和管理场景消费纯政策结果，不在此执行远程写入。

## 目录与文件

| 文件 | 职责 |
| --- | --- |
| [lifecycle.ts](lifecycle.ts) | 状态政策、决策读取与保留收入的取消参数 |
| [lifecycle.test.ts](lifecycle.test.ts) | 政策与边界行为验证 |
