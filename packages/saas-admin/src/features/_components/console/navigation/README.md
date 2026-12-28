# 后台菜单选择

把当前后台路径映射为可见菜单中最具体的集合入口。

[AdminSidebar](<../../admin-sidebar.tsx>) 传入不含 locale 的 pathname、实际菜单路径及应用壳显式选择的 aliases。Starter 将用户详情归到 `/admin` 用户列表；Example 不安装这个归属规则。

| 路径 | 职责 |
| --- | --- |
| [selection.ts](<selection.ts>) | 选择最长 segment 匹配，仅接受目标仍可见的显式 alias |
| [selection.test.ts](<selection.test.ts>) | 保留 Starter 深链，覆盖未选 alias、隐藏集合与相似前缀拒绝 |

调整菜单分组读 [菜单组装](<../../admin-sidebar.tsx>)；整体导航设计见 [后台设计](<../../../../../../../docs/admin-console/README.md>)。
