# TypeScript 编辑器桥接

VSCode TypeScript native-preview 扩展根据 `js/ts.tsdk.path` 从此目录寻找可执行 `tsgo`，再交给项目安装的 tsrs。

| 文件 | 职责 |
| --- | --- |
| [tsgo](tsgo) | 解析仓库实际根路径，透传参数并 `exec node_modules/.bin/tsrs` |

此处不分发另一套编译器；版本与安装由根包清单及锁文件拥有。配置消费者见[VSCode 入口](../../.vscode/README.md)，编译检查仍使用项目 `typecheck` 命令。
