import { useState } from "react";
import { createRoot } from "react-dom/client";
import { EditorModule } from "../index";
import { baseValues } from "../../foundations/catalog";
import "../../../preview.css";

function Preview() {
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [style, setStyle] = useState<"default" | "ocean">("default");
  return <main className={mode === "dark" ? "dark" : ""} data-design-theme={style}>
    <button type="button" onClick={() => setMode(mode === "light" ? "dark" : "light")}>切换验证明暗</button>
    <button type="button" onClick={() => setStyle(style === "default" ? "ocean" : "default")}>切换验证风格</button>
    <EditorModule mode={mode} values={baseValues({ style, mode })} onSelectToken={() => {}} />
  </main>;
}

createRoot(document.getElementById("root")!).render(<Preview />);
