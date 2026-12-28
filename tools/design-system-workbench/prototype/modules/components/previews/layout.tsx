/** @aiPurpose Demonstrate canonical disclosure, scrolling and spatial separators in bounded regions. */
import { useState } from "react";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@xsaas/ui/components/layout/accordion.tsx";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@xsaas/ui/components/layout/collapsible.tsx";
import { ScrollArea } from "@xsaas/ui/components/layout/scroll-area.tsx";
import { Separator } from "@xsaas/ui/components/layout/separator.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";

export const layoutPreviews = { accordion: AccordionPreview, collapsible: CollapsiblePreview, scrollArea: ScrollAreaPreview, separator: SeparatorPreview };

function AccordionPreview() {
  return <Accordion type="single" collapsible defaultValue="tokens"><AccordionItem value="tokens"><AccordionTrigger>主题变量</AccordionTrigger><AccordionContent>变量来自当前画布，保留派生引用。</AccordionContent></AccordionItem><AccordionItem value="sources"><AccordionTrigger>组件来源</AccordionTrigger><AccordionContent>直接消费 packages/ui/src/components。</AccordionContent></AccordionItem><AccordionItem value="disabled" disabled><AccordionTrigger>暂不可用</AccordionTrigger><AccordionContent>禁用项不应展开。</AccordionContent></AccordionItem></Accordion>;
}

function CollapsiblePreview() {
  const [open, setOpen] = useState(false);
  return <Collapsible open={open} onOpenChange={setOpen} className="cw-stack"><CollapsibleTrigger render={<Button size="sm" variant="outline" />}>{open ? "收起来源详情" : "展开来源详情"}</CollapsibleTrigger><p>当前主题的本地样本</p><CollapsibleContent><p>共享语义变量 → 真实基础组件 → 当前预览。</p></CollapsibleContent></Collapsible>;
}

function ScrollAreaPreview() {
  return <ScrollArea className="cw-scroll" tabIndex={0} aria-label="可滚动的本地记录"><ol className="cw-scroll-list">{Array.from({ length: 16 }, (_, index) => <li key={index}>组件记录 {String(index + 1).padStart(2, "0")}<Separator /></li>)}</ol></ScrollArea>;
}

function SeparatorPreview() {
  return <div className="cw-stack"><p>主题来源</p><Separator decorative={false} /><div className="cw-row cw-separator-row"><span>默认</span><Separator decorative={false} orientation="vertical" /><span>Ocean</span></div></div>;
}
