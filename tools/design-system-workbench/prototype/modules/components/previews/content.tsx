import { CmsIcon } from "@xsaas/ui/components/content/cms-icon.tsx";
import { CmsNavigationNodeIcon } from "@xsaas/ui/components/content/cms-navigation-node-icon.tsx";

/**
 * @aiPurpose Bind native CMS icon renderers to finite local artwork and navigation states.
 * @aiUsage Consume from the component catalog; captions and trusted SVG fixtures are local to the workbench.
 */
export const contentPreviews = {
  cmsIcon: CmsIconPreview,
  cmsNavigationNodeIcon: CmsNavigationNodeIconPreview,
};

function CmsIconPreview() {
  return (
    <div className="cw-row">
      <figure>
        <CmsIcon icon={currentColorIcon} className="size-8" />
        <figcaption>继承文字颜色</figcaption>
      </figure>
      <figure>
        <CmsIcon icon={currentColorIcon} className="size-8" color="var(--primary)" />
        <figcaption>指定主题色</figcaption>
      </figure>
      <figure>
        <CmsIcon icon={fixedPaintIcon} className="size-8" color="var(--primary)" />
        <figcaption>渐变原色</figcaption>
      </figure>
      <figure>
        <CmsIcon icon={fixedPaintIcon} className="size-8" color="var(--destructive)" />
        <figcaption>原色副本</figcaption>
      </figure>
    </div>
  );
}

function CmsNavigationNodeIconPreview() {
  return (
    <div className="cw-row">
      <figure>
        <CmsNavigationNodeIcon iconBody={null} nodeType="page" iconColor={null} className="size-8" />
        <figcaption>页面默认</figcaption>
      </figure>
      <figure>
        <CmsNavigationNodeIcon iconBody={null} nodeType="group" iconColor={null} className="size-8" />
        <figcaption>分组默认</figcaption>
      </figure>
      <figure>
        <CmsNavigationNodeIcon iconBody={null} nodeType="page" iconColor="var(--primary)" className="size-8" />
        <figcaption>回退指定颜色</figcaption>
      </figure>
      <figure>
        <CmsNavigationNodeIcon iconBody={currentColorIcon} nodeType="group" iconColor="var(--primary)" className="size-8" />
        <figcaption>已选图标</figcaption>
      </figure>
    </div>
  );
}

// Trusted local artwork exercises native rendering without fetching or accepting user markup.
const currentColorIcon = {
  markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
};

// Identical gradient IDs in two mounted copies exercise the canonical per-instance namespace.
const fixedPaintIcon = {
  markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="paint" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2563eb"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="5" fill="url(#paint)"/></svg>',
};
