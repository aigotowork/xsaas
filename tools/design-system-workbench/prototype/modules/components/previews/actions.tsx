/** @aiPurpose Exercise canonical action variants and caller-owned action feedback. */
import { useState } from "react";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { ButtonGroup } from "@xsaas/ui/components/actions/button-group.tsx";
import ShinyButton from "@xsaas/ui/components/actions/shiny-button.tsx";

export const actionPreviews = { button: ButtonPreview, buttonGroup: ButtonGroupPreview, shinyButton: ShinyButtonPreview };

function ButtonPreview() {
  const [count, setCount] = useState(0);
  return <div className="cw-stack"><div className="cw-row">{(["default", "secondary", "outline", "ghost", "link", "destructive"] as const).map((variant) => <Button key={variant} size="sm" variant={variant} onClick={() => setCount((value) => value + 1)}>{variant}</Button>)}</div><div className="cw-row"><Button size="sm" onClick={() => setCount((value) => value + 1)}>小</Button><Button onClick={() => setCount((value) => value + 1)}>标准</Button><Button size="lg" onClick={() => setCount((value) => value + 1)}>大</Button><Button disabled>不可用</Button></div><output aria-live="polite">已操作 {count} 次</output></div>;
}

function ButtonGroupPreview() {
  const [view, setView] = useState("日");
  return <div className="cw-stack"><ButtonGroup role="group" aria-label="时间范围">{["日", "周", "月"].map((item) => <Button key={item} size="sm" variant={view === item ? "default" : "outline"} aria-pressed={view === item} onClick={() => setView(item)}>{item}</Button>)}<Button size="sm" variant="outline" disabled>年</Button></ButtonGroup><output>范围：{view}</output></div>;
}

function ShinyButtonPreview() {
  const [count, setCount] = useState(0);
  return <div className="cw-stack"><ShinyButton onClick={() => setCount((value) => value + 1)}>预览光泽操作</ShinyButton><output aria-live="polite">已操作 {count} 次</output></div>;
}
