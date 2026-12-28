import { createRoot } from "react-dom/client";
import "@ant-design/v5-patch-for-react-19";
import { LOGO_GRADIENT, LOGO_GRADIENT_ID, LOGO_PLANE_PATHS, LOGO_STROKE_WIDTH, LOGO_VIEW_BOX } from "@xsaas/app/config/constants/logo.ts";
import { BrandMarkProvider, type BrandMarkGeometry } from "@xsaas/ui/assets/families/brand-mark.tsx";
import { DesignSystemWorkbench } from "./shell/workbench";
import "./preview.css";
import "./shell/workbench.scss";

const brandGeometry: BrandMarkGeometry = {
  viewBox: LOGO_VIEW_BOX,
  gradientId: LOGO_GRADIENT_ID,
  paths: LOGO_PLANE_PATHS,
  strokeWidth: LOGO_STROKE_WIDTH,
  gradient: LOGO_GRADIENT,
};

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing workbench root");
}
createRoot(root).render(
  <BrandMarkProvider geometry={brandGeometry}>
    <DesignSystemWorkbench />
  </BrandMarkProvider>,
);
