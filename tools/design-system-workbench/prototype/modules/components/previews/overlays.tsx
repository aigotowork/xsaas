/** @aiPurpose Exercise accessible canonical overlays with current canvas tokens and local-only actions. */
import { useId, useState } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Label } from "@xsaas/ui/components/forms/label.tsx";
import { Checkbox } from "@xsaas/ui/components/forms/checkbox.tsx";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@xsaas/ui/components/overlays/alert-dialog.tsx";
import { CommandInput, CommandList, CommandGroup, CommandItem, CommandEmpty } from "@xsaas/ui/components/overlays/command.tsx";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@xsaas/ui/components/overlays/dialog.tsx";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from "@xsaas/ui/components/overlays/dropdown-menu.tsx";
import { Popover, PopoverTrigger, PopoverContent } from "@xsaas/ui/components/overlays/popover.tsx";
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter, SheetClose } from "@xsaas/ui/components/overlays/sheet.tsx";
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from "@xsaas/ui/components/overlays/tooltip.tsx";
import { usePopupTheme } from "../preview-theme";

const commands = ["切换主题", "检查组件", "打开资产"];
export const overlayPreviews = { alertDialog: AlertDialogPreview, command: CommandPreview, dialog: DialogPreview, dropdownMenu: DropdownMenuPreview, popover: PopoverPreview, sheet: SheetPreview, tooltip: TooltipPreview };

function AlertDialogPreview() {
  const popup = usePopupTheme();
  const [count, setCount] = useState(0);
  return <div className="cw-stack"><AlertDialog><AlertDialogTrigger render={<Button size="sm" variant="outline" />}>确认重置样本</AlertDialogTrigger><AlertDialogContent {...popup}><AlertDialogHeader><AlertDialogTitle>重置本地样本？</AlertDialogTitle><AlertDialogDescription>只记录本次演示的确认次数，不改动草稿或源码。</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction onClick={() => setCount((value) => value + 1)}>确认重置</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog><output aria-live="polite">已确认 {count} 次</output></div>;
}

function CommandPreview() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("尚未选择");
  const visible = commands.filter((item) => item.includes(query));
  // The canonical Command root is private; its exported slots use the same Base UI provider here.
  return <div className="cw-stack"><Combobox.Root><div className="cw-command"><CommandInput aria-label="搜索本地命令" placeholder="搜索主题、组件或资产" maxLength={40} value={query} onValueChange={setQuery} /><CommandList aria-label="本地命令结果">{visible.length === 0 ? <CommandEmpty>没有匹配命令</CommandEmpty> : <CommandGroup heading="本地命令">{visible.map((item) => <CommandItem key={item} value={item} onSelect={setSelected}>{item}</CommandItem>)}<CommandItem value="publish" disabled>发布（演示中禁用）</CommandItem></CommandGroup>}</CommandList></div></Combobox.Root><output aria-live="polite">{selected}</output></div>;
}

function DialogPreview() {
  const popup = usePopupTheme();
  const id = useId();
  const [name, setName] = useState("主题样本");
  const [saved, setSaved] = useState("");
  return <div className="cw-stack"><Dialog><DialogTrigger render={<Button size="sm" variant="outline" />}>编辑样本名称</DialogTrigger><DialogContent {...popup} closeLabel="关闭对话框"><DialogHeader><DialogTitle>编辑样本</DialogTitle><DialogDescription>更改只保留在当前组件预览中。</DialogDescription></DialogHeader><div className="cw-field"><Label htmlFor={id}>样本名称</Label><Input id={id} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} /></div><DialogFooter><DialogClose render={<Button variant="outline" />}>取消</DialogClose><DialogClose render={<Button />} onClick={() => setSaved(name)}>保存名称</DialogClose></DialogFooter></DialogContent></Dialog><output aria-live="polite">{saved ? `已保存：${saved}` : "尚未保存"}</output></div>;
}

function DropdownMenuPreview() {
  const popup = usePopupTheme();
  const [checked, setChecked] = useState(true);
  const [action, setAction] = useState("尚未执行动作");
  return <div className="cw-stack"><DropdownMenu><DropdownMenuTrigger render={<Button size="sm" variant="outline" />}>样本操作菜单</DropdownMenuTrigger><DropdownMenuContent {...popup}><DropdownMenuGroup><DropdownMenuLabel>本地动作</DropdownMenuLabel><DropdownMenuItem onClick={() => setAction("已复制样本")}>复制样本</DropdownMenuItem><DropdownMenuItem disabled>发布到生产</DropdownMenuItem></DropdownMenuGroup><DropdownMenuSeparator /><DropdownMenuGroup><DropdownMenuCheckboxItem checked={checked} onCheckedChange={setChecked}>显示网格</DropdownMenuCheckboxItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu><output aria-live="polite">{action} · 网格{checked ? "开" : "关"}</output></div>;
}

function PopoverPreview() {
  const popup = usePopupTheme();
  const id = useId();
  const [checked, setChecked] = useState(true);
  return <div className="cw-stack"><Popover><PopoverTrigger render={<Button size="sm" variant="outline" />}>打开显示选项</PopoverTrigger><PopoverContent {...popup} aria-labelledby={`${id}-title`}><div className="cw-stack"><h5 id={`${id}-title`}>显示选项</h5><Label className="cw-row" htmlFor={id}><Checkbox id={id} checked={checked} onCheckedChange={setChecked} />显示来源</Label><p>点击外部或按 Escape 关闭。</p></div></PopoverContent></Popover><output>来源{checked ? "可见" : "隐藏"}</output></div>;
}

function SheetPreview() {
  const popup = usePopupTheme();
  const id = useId();
  const [name, setName] = useState("抽屉中的本地笔记");
  return <div className="cw-stack"><Sheet><SheetTrigger render={<Button size="sm" variant="outline" />}>打开样本抽屉</SheetTrigger><SheetContent {...popup} closeLabel="关闭抽屉"><SheetHeader><SheetTitle>样本详情</SheetTitle><SheetDescription>在侧边查看和编辑本地笔记。</SheetDescription></SheetHeader><div className="cw-sheet-body cw-field"><Label htmlFor={id}>笔记</Label><Input id={id} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} /></div><SheetFooter><SheetClose render={<Button variant="outline" />}>完成</SheetClose></SheetFooter></SheetContent></Sheet><output>{name}</output></div>;
}

function TooltipPreview() {
  const popup = usePopupTheme();
  const id = useId();
  const [open, setOpen] = useState(false);
  return <TooltipProvider delayDuration={100}><Tooltip open={open} triggerId={id} onOpenChange={setOpen}><TooltipTrigger id={id} aria-describedby={open ? `${id}-hint` : undefined} render={<Button size="sm" variant="outline" />} onClick={() => setOpen(true)}>查看变量提示</TooltipTrigger><TooltipContent {...popup} role="tooltip" id={`${id}-hint`}>当前操作使用 --primary 语义色。</TooltipContent></Tooltip></TooltipProvider>;
}
