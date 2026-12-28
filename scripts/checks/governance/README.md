# 治理命令

## 模块说明

编排只读工程治理检查，实际规则位于[检查器](../../../tools/lint/governance/README.md)。使用方式、门控与退出码见[目录治理](../../../docs/engineering-governance/structure.md)。

## 依赖关系

由根 `check:governance`、`check:structure` 和 lint 调用；结构检查读取 Git 基准与当前工作区，规则说明检查读取 lint 配置与中央治理文档。

## 目录与文件

| 文件 | 职责 |
| --- | --- |
| [check-rules.mjs](check-rules.mjs) | 校验实际启用规则的说明契约 |
| [check-structure.mjs](check-structure.mjs) | 读取 Git 清单、运行结构检查并输出文本或 JSON |
