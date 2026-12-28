/** @aiPurpose Observe the actual CSS length and available canvas width, including changes inherited through token aliases. */
import { useLayoutEffect, useRef, useState } from "react";

export function useLength() {
  const host = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [measurement, setMeasurement] = useState({ pixels: 0, available: 0 });
  useLayoutEffect(() => {
    const container = host.current;
    const measure = probe.current;
    if (!container || !measure) {
      return;
    }
    function update() {
      if (!container || !measure) {
        return;
      }
      const pixels = measure.getBoundingClientRect().width;
      const available = container.clientWidth;
      setMeasurement((current) => current.pixels === pixels && current.available === available ? current : { pixels, available });
    }
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(measure);
    update();
    return () => observer.disconnect();
  }, []);
  return { host, probe, ...measurement };
}
