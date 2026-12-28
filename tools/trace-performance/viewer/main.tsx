/** @aiPurpose Start the same local report workspace in Vite and the offline HTML export. */
import { createRoot } from "react-dom/client";
import { ScenarioViewer } from "./scenario-viewer";
import "./viewer.scss";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing scenario viewer root");
}
createRoot(root).render(<ScenarioViewer />);
