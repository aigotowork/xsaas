/** @aiPurpose Bind real input contracts and React Hook Form validation to local bounded fixtures. */
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Checkbox } from "@xsaas/ui/components/forms/checkbox.tsx";
import { Form, FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Label } from "@xsaas/ui/components/forms/label.tsx";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectLabel, SelectItem } from "@xsaas/ui/components/forms/select.tsx";
import { Textarea } from "@xsaas/ui/components/forms/textarea.tsx";
import { usePopupTheme } from "../preview-theme";

export const formPreviews = { checkbox: CheckboxPreview, form: FormPreview, input: InputPreview, label: LabelPreview, select: SelectPreview, textarea: TextareaPreview };

function CheckboxPreview() {
  const [checked, setChecked] = useState(false);
  const id = useId();
  return <fieldset className="cw-stack"><legend className="sr-only">复选状态</legend><Label className="cw-row" htmlFor={`${id}-controlled`}><Checkbox id={`${id}-controlled`} checked={checked} onCheckedChange={setChecked} />接收更新 · {checked ? "已选" : "未选"}</Label><Label className="cw-row" htmlFor={`${id}-mixed`}><Checkbox id={`${id}-mixed`} indeterminate />部分选中</Label><Label className="cw-row" htmlFor={`${id}-disabled`}><Checkbox id={`${id}-disabled`} checked disabled />已选但禁用</Label></fieldset>;
}

function FormPreview() {
  const form = useForm<{ name: string }>({ defaultValues: { name: "" } });
  const [saved, setSaved] = useState("");
  // Controller rules deliberately exercise the canonical field error/translation composition.
  return <Form {...form}><form method="post" className="cw-stack" onSubmit={form.handleSubmit(({ name }) => setSaved(name.trim()))} noValidate><FormField control={form.control} name="name" rules={{ validate: (value) => value.trim().length >= 2 || "至少输入两个字符", maxLength: { value: 40, message: "最多输入四十个字符" } }} render={({ field }) => <FormItem><FormLabel>样本名称</FormLabel><FormControl render={<Input {...field} maxLength={40} placeholder="至少两个字符" />} /><FormDescription>保存在当前预览中。</FormDescription><FormMessage /></FormItem>} /><Button type="submit" size="sm">验证并保存</Button><output aria-live="polite">{saved ? `已保存：${saved}` : "尚未提交"}</output></form></Form>;
}

function InputPreview() {
  const id = useId();
  return <div className="cw-stack"><div className="cw-field"><Label htmlFor={`${id}-text`}>主题名称</Label><Input id={`${id}-text`} maxLength={40} defaultValue="Ocean" /></div><div className="cw-field"><Label htmlFor={`${id}-disabled`}>只读流程</Label><Input id={`${id}-disabled`} disabled value="不可编辑" /></div><div className="cw-field"><Label htmlFor={`${id}-error`}>示例错误</Label><Input id={`${id}-error`} aria-invalid="true" aria-describedby={`${id}-message`} maxLength={40} defaultValue="?" /><small id={`${id}-message`}>请使用至少两个字符。</small></div></div>;
}

function LabelPreview() {
  const id = useId();
  const [focused, setFocused] = useState(false);
  return <div className="cw-stack"><Label htmlFor={id}>点击标签聚焦字段</Label><Input id={id} maxLength={40} placeholder="标签通过 htmlFor 关联" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} /><output>{focused ? "字段已聚焦" : "字段未聚焦"}</output></div>;
}

function SelectPreview() {
  const [value, setValue] = useState("personal");
  const id = useId();
  const popup = usePopupTheme();
  return <div className="cw-stack"><Label htmlFor={id}>工作区</Label><Select value={value} onValueChange={setValue} items={[{ value: "personal", label: "个人" }, { value: "team", label: "团队" }, { value: "archived", label: "已归档" }]}><SelectTrigger id={id} aria-label="工作区"><SelectValue /></SelectTrigger><SelectContent {...popup}><SelectGroup><SelectLabel>可用工作区</SelectLabel><SelectItem value="personal">个人</SelectItem><SelectItem value="team">团队</SelectItem><SelectItem value="archived" disabled>已归档</SelectItem></SelectGroup></SelectContent></Select><output>当前：{value === "personal" ? "个人" : "团队"}</output></div>;
}

function TextareaPreview() {
  const id = useId();
  const [text, setText] = useState("在这里编辑本地预览说明。");
  return <div className="cw-stack"><Label htmlFor={`${id}-text`}>预览说明</Label><Textarea id={`${id}-text`} value={text} maxLength={120} onChange={(event) => setText(event.target.value)} /><output>{text.length} / 120</output><Label htmlFor={`${id}-disabled`}>禁用说明</Label><Textarea id={`${id}-disabled`} disabled value="不可编辑" /><Label htmlFor={`${id}-error`}>错误说明</Label><Textarea id={`${id}-error`} aria-invalid="true" aria-describedby={`${id}-message`} maxLength={120} defaultValue="?" /><small id={`${id}-message`}>示例：请补充说明。</small></div>;
}
