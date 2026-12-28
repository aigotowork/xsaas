/** @aiPurpose Exercise feedback lifecycles locally with real skeletons, spinners and Sonner. */
import { useState } from "react";
import { toast } from "sonner";
import { Alert, AlertTitle, AlertDescription } from "@xsaas/ui/components/feedback/alert.tsx";
import { Skeleton } from "@xsaas/ui/components/feedback/skeleton.tsx";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";
import { Toaster } from "@xsaas/ui/components/feedback/sonner.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";
import { useComponentTheme, usePopupTheme } from "../preview-theme";

const toasterId = "component-workbench";
export const feedbackPreviews = { alert: AlertPreview, skeleton: SkeletonPreview, sonner: SonnerPreview, spinner: SpinnerPreview };

function AlertPreview() {
  return <div className="cw-stack"><Alert><AlertTitle>已就绪</AlertTitle><AlertDescription>组件直接使用当前画布变量。</AlertDescription></Alert><Alert variant="destructive"><AlertTitle>示例错误</AlertTitle><AlertDescription>检查字段后重试。</AlertDescription></Alert></div>;
}

function SkeletonPreview() {
  const [loading, setLoading] = useState(true);
  return <div className="cw-stack"><Button size="sm" variant="outline" onClick={() => setLoading(!loading)}>{loading ? "完成加载" : "重新加载"}</Button><div role="group" aria-busy={loading} aria-label="内容样本">{loading ? <div className="cw-stack"><Skeleton className="cw-skeleton-heading" /><Skeleton className="cw-skeleton-line" /><Skeleton className="cw-skeleton-line" /></div> : <p>主题样本已加载。没有远程请求。</p>}</div></div>;
}

function SonnerPreview() {
  const [result, setResult] = useState("尚无通知");
  const { mode } = useComponentTheme();
  const popup = usePopupTheme();
  return <div className="cw-stack"><Toaster id={toasterId} theme={mode} className={cn("toaster group", popup.className)} style={popup.style} closeButton position="bottom-right" /><div className="cw-row"><Button size="sm" onClick={() => { setResult("已保存"); toast.success("样本已保存", { toasterId, description: "仅影响本地演示。", action: { label: "撤销", onClick: () => setResult("已撤销") } }); }}>成功通知</Button><Button size="sm" variant="outline" onClick={() => toast.error("示例保存失败", { toasterId, description: "可关闭通知后重试。" })}>错误通知</Button></div><output aria-live="polite">{result}</output></div>;
}

function SpinnerPreview() {
  const [pending, setPending] = useState(true);
  return <div className="cw-stack"><Button size="sm" variant="outline" onClick={() => setPending(!pending)}>{pending ? "停止等待" : "开始等待"}</Button><div className="cw-row" role="status" aria-label={pending ? "正在处理" : "处理完成"}><Spinner size="small" show={pending} /><Spinner size="medium" show={pending} /><Spinner size="large" show={pending} /><span>{pending ? "正在处理" : "处理完成"}</span></div></div>;
}
