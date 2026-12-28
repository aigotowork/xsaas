/** @aiPurpose Render local identity, status, content and table fixtures without external assets or data. */
import { useState } from "react";
import { Avatar, AvatarImage, AvatarFallback } from "@xsaas/ui/components/data-display/avatar.tsx";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@xsaas/ui/components/data-display/card.tsx";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell, TableCaption } from "@xsaas/ui/components/data-display/table.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Checkbox } from "@xsaas/ui/components/forms/checkbox.tsx";

// Embedded fixture: a local identity image and malformed image avoid network-dependent outcomes.
const avatarImage = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#426d9b"/><circle cx="20" cy="15" r="7" fill="#fff"/><path d="M7 39v-7a13 13 0 0 1 26 0v7" fill="#fff"/></svg>')}`;
const rows = [{ name: "基础主题", state: "就绪" }, { name: "组件样本", state: "草稿" }];

export const dataPreviews = { avatar: AvatarPreview, badge: BadgePreview, card: CardPreview, table: TablePreview };

function AvatarPreview() {
  return <div className="cw-row"><figure><Avatar><AvatarImage src={avatarImage} alt="本地头像样本" /><AvatarFallback>图</AvatarFallback></Avatar><figcaption>图像</figcaption></figure><figure><Avatar aria-label="无图像的用户"><AvatarFallback>AB</AvatarFallback></Avatar><figcaption>无图像</figcaption></figure><figure><Avatar aria-label="加载失败的用户"><AvatarImage src="data:image/png;base64,broken" alt="加载失败样本" /><AvatarFallback>XY</AvatarFallback></Avatar><figcaption>失败回退</figcaption></figure></div>;
}

function BadgePreview() {
  return <div className="cw-row"><Badge>默认</Badge><Badge variant="secondary">次要</Badge><Badge variant="outline">描边</Badge><Badge variant="destructive">危险</Badge></div>;
}

function CardPreview() {
  const [saved, setSaved] = useState(false);
  return <Card><CardHeader><CardTitle>主题样本</CardTitle><CardDescription>本地草稿 · 不写入源码</CardDescription></CardHeader><CardContent><Badge variant={saved ? "default" : "secondary"}>{saved ? "已收藏" : "待收藏"}</Badge></CardContent><CardFooter><Button size="sm" variant="outline" aria-pressed={saved} onClick={() => setSaved(!saved)}>{saved ? "取消收藏" : "收藏样本"}</Button></CardFooter></Card>;
}

function TablePreview() {
  const [empty, setEmpty] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  return <div className="cw-stack"><Button size="sm" variant="outline" onClick={() => setEmpty(!empty)}>{empty ? "显示记录" : "查看空结果"}</Button><Table><TableCaption>本地目录记录 · 已选 {selected.length} 项</TableCaption><TableHeader><TableRow><TableHead>选择</TableHead><TableHead>名称</TableHead><TableHead>状态</TableHead></TableRow></TableHeader><TableBody>{empty ? <TableRow><TableCell colSpan={3}>没有记录</TableCell></TableRow> : rows.map((row) => <TableRow key={row.name} data-state={selected.includes(row.name) ? "selected" : undefined}><TableCell><Checkbox aria-label={`选择${row.name}`} checked={selected.includes(row.name)} onCheckedChange={(checked) => setSelected((current) => checked ? [...current, row.name] : current.filter((name) => name !== row.name))} /></TableCell><TableCell>{row.name}</TableCell><TableCell><Badge variant="outline">{row.state}</Badge></TableCell></TableRow>)}</TableBody></Table></div>;
}
