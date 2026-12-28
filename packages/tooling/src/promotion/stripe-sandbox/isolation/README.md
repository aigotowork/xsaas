# Sandbox 路径隔离

供 Sandbox runner 与续费 fixture 生命周期共用，确认临时项目位于受支持的临时根目录，并与源码项目互不包含。

| 文件 | 职责 |
| --- | --- |
| [paths.mjs](paths.mjs) | realpath 解析、项目隔离与父子路径判断 |
| [paths.d.mts](paths.d.mts) | Node 调用方的类型声明 |
| [paths.test.mjs](paths.test.mjs) | 临时路径、嵌套和边界回归 |

规则在准备和清理前由[上层编排](../README.md)使用。输出文件的具体归属还由[续费生命周期](../subscription-renewal/integration/README.md)记录和核验。
