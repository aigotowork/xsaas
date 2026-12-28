/** @aiPurpose Inspect the existing editor motion presets through replay and a scrubbable timeline. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import contentTokens from "@xsaas/ui/adapters/tiptap/_content.tokens.scss?raw";
import editorTokens from "@xsaas/ui/adapters/tiptap/_editor.tokens.scss?raw";
import keyframes from "@xsaas/ui/adapters/tiptap/_keyframes.scss?inline";
import "./motion.scss";

// Read scalar declarations only from the two owned token files, never arbitrary CSS.
const defaults = Object.fromEntries([...(contentTokens + "\n" + editorTokens).matchAll(/(--tt-(?:transition|motion)-[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
const easingNames = ["default", "cubic", "quart", "circ", "back"];
const effects = { fadeIn: "淡入", zoomIn: "缩放", slideFromRight: "滑入" };

/** @aiPurpose Compare actual canonical keyframes without publishing local playback settings.
 * @aiUsage Mount in the foundations canvas; controls affect this preview and respect reduced motion. */
export function MotionLab() {
  const [duration, setDuration] = useState(() => durationInMs(defaults["--tt-transition-duration-default"]));
  const [easing, setEasing] = useState("default");
  const [effect, setEffect] = useState<keyof typeof effects>("slideFromRight");
  const [iteration, setIteration] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const target = useRef<HTMLSpanElement>(null);
  const timing = defaults["--tt-transition-easing-" + easing];
  const variables = { ...defaults, "--motion-duration": duration + "ms", "--motion-easing": timing } as CSSProperties;
  const curve = motionCurve(timing);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function adapt(event: MediaQueryListEvent) {
      setReduced(event.matches);
    }
    preference.addEventListener("change", adapt);
    return () => preference.removeEventListener("change", adapt);
  }, []);
  useMotionPlayback({ target, paused, reduced, iteration, duration, easing, onProgress: setProgress });

  function replay() {
    setPaused(false);
    setProgress(0);
    setIteration((current) => current + 1);
  }
  function scrub(next: number) {
    setPaused(true);
    setProgress(next);
    const animation = target.current?.getAnimations()[0];
    if (animation) {
      animation.pause();
      animation.currentTime = duration * next / 100;
    }
  }

  return <section className="motion-lab" aria-label="动效预览" style={variables} data-design-source="packages/ui/src/adapters/tiptap/_keyframes.scss">
    <style>{keyframes}</style>
    <header><h3>动效</h3><small>TipTap · 本地预览</small></header>
    <div className="motion-workspace">
      <div className="motion-stage">
        <svg className="motion-curve" viewBox="-5 -60 110 220" role="img" aria-label="缓动曲线"><path className="motion-curve-axis" d="M0 0V100H100" /><path className="motion-curve-line" d={curve} /></svg>
        <div className="motion-track"><span key={effect + iteration} ref={target} className="motion-target" style={{ animationName: iteration > 0 && !reduced ? effect : "none" }} onAnimationEnd={() => setProgress(100)}>Aa</span></div>
        <code>{timing}</code>
      </div>
      <div className="motion-controls">
        <label>效果<select aria-label="动效效果" value={effect} onChange={(event) => { setEffect(event.target.value as keyof typeof effects); setIteration(0); setProgress(0); }}>{Object.entries(effects).map(([name, label]) => <option key={name} value={name}>{label}</option>)}</select></label>
        <label>缓动<select aria-label="动效缓动" value={easing} onChange={(event) => setEasing(event.target.value)}>{easingNames.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label>时长 <output>{duration} ms</output><input type="range" aria-label="动效时长" min="100" max="1500" step="50" value={duration} onChange={(event) => setDuration(Number(event.target.value))} /></label>
        <label>进度 <output>{progress}%</output><input type="range" aria-label="动效进度" min="0" max="100" value={progress} disabled={iteration === 0 || reduced} onChange={(event) => scrub(Number(event.target.value))} /></label>
        <div className="motion-actions"><button type="button" disabled={reduced} onClick={replay}>重放</button><button type="button" disabled={iteration === 0 || reduced} onClick={() => setPaused(!paused)}>{paused ? "继续" : "暂停"}</button></div>
        <label className="motion-reduced"><input type="checkbox" checked={reduced} onChange={(event) => setReduced(event.target.checked)} />减少动态效果</label>
      </div>
    </div>
  </section>;
}

function useMotionPlayback({ target, paused, reduced, iteration, duration, easing, onProgress }: {
  target: RefObject<HTMLSpanElement | null>; paused: boolean; reduced: boolean; iteration: number; duration: number; easing: string; onProgress: (progress: number) => void;
}) {
  useLayoutEffect(() => {
    const animation = target.current?.getAnimations()[0];
    if (paused || reduced) {
      animation?.pause();
    } else {
      animation?.play();
    }
  }, [target, paused, reduced, iteration, duration, easing]);
  useEffect(() => {
    if (!iteration || paused || reduced) {
      return;
    }
    let frame: number;
    function updateProgress() {
      const animation = target.current?.getAnimations()[0];
      if (animation?.playState === "running") {
        onProgress(Math.min(100, Math.round(Number(animation.currentTime) / duration * 100)));
        frame = requestAnimationFrame(updateProgress);
      }
    }
    frame = requestAnimationFrame(updateProgress);
    return () => cancelAnimationFrame(frame);
  }, [target, iteration, paused, reduced, duration, easing, onProgress]);

}

function motionCurve(timing: string): string {
  const controls = timing.match(/-?[\d.]+/g)?.map(Number) ?? [0, 0, 1, 1];
  return "M0 100 C" + controls[0] * 100 + " " + (1 - controls[1]) * 100 + " " + controls[2] * 100 + " " + (1 - controls[3]) * 100 + " 100 0";
}

function durationInMs(value: string): number {
  return Number.parseFloat(value) * (value.trim().endsWith("ms") ? 1 : 1000);
}
