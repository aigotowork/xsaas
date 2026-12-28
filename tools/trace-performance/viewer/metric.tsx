/** @aiPurpose Present finite native measurements without turning missing evidence into zero. */
import type { ViewerMessages } from "./messages";

/** @aiPurpose Render a measured value or an explicit unknown. @aiUsage Pass null for unobserved values and an optional machine unit. */
export function Metric({ value: input, unit, messages }: MetricProps) {
  const value = input ?? null;
  const text = value === null ? messages.unknown : value.toLocaleString("en", { maximumFractionDigits: 3 });
  return <span className="metric-value">{text}{value !== null && unit ? ` ${unit}` : ""}</span>;
}

interface MetricProps {
  value: number | null | undefined;
  unit?: string;
  messages: ViewerMessages;
}
