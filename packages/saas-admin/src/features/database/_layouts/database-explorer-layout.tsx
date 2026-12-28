/** @aiPurpose Allocate viewport space to a persistent graph and own local supporting-panel disclosure. */
"use client";
import { clientAdminDatabaseExplorerMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Drawer, Space, Typography } from "antd";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useMediaQuery } from "usehooks-ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { EXPLORER_PANELS, type DatabaseExplorerLayoutProps, type ExplorerPanel, type ExplorerSignal } from "../_components/explorer/workspace-contract";
import "./database-explorer-layout.scss";

const RESULTS_SHARE = 0.35;

/** @aiPurpose Own sizing, panel visibility and focus without owning query state. @aiUsage Pass named Blocks and explicit disclosure requests; results remain closed until requested and canvas stays mounted. */
export function DatabaseExplorerLayout({ runBar, statusStrip, scope, canvas, detail, results, resultsAvailable, selectionLabel, panelRequest, selectionSignal }: DatabaseExplorerLayoutProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const { workspace, openPanels, drawer, mobile, docked, titles, currentDrawer, restoreFocus, togglePanel, closeDrawer } = useExplorerPanels({ panelRequest, selectionSignal });
  const labels = { scope: t.entities(), detail: t.details(), results: t.results() };
  const panels = { scope, detail, results };

  return (
    <section ref={workspace} className="database-explorer" aria-label={t.workspace()}>
      <header className="database-explorer-header" data-region="run-bar">{runBar}</header>
      <div className="database-explorer-status" data-region="status-strip">{statusStrip}</div>
      <div className="database-explorer-body" data-scope={docked.scope && openPanels.scope} data-detail={docked.detail && openPanels.detail}>
        {docked.scope && <aside className="database-explorer-navigation" data-region="scope" aria-label={labels.scope} hidden={!openPanels.scope}>
          <div className="database-explorer-panel-content">{scope}</div>
        </aside>}
        <div className="database-explorer-canvas" data-region="canvas">{canvas}</div>
        {docked.detail && <aside className="database-explorer-inspector" data-region="detail" aria-label={labels.detail} hidden={!openPanels.detail}>
          <div className="database-explorer-panel-content">{detail}</div>
        </aside>}
      </div>
      {docked.results && <div className="database-explorer-results" data-region="results" hidden={!openPanels.results || !resultsAvailable}>{results}</div>}
      <nav className="database-explorer-dock" data-region="dock-bar" aria-label={t.workspacePanels()}>
        <Space className="database-explorer-panel-actions">
          {EXPLORER_PANELS.map((panel) => <Button key={panel} aria-label={labels[panel]} aria-expanded={docked[panel] ? openPanels[panel] : drawer === panel}
            aria-haspopup={docked[panel] ? undefined : "dialog"} disabled={panel === "results" && !resultsAvailable} onClick={() => {
              togglePanel(panel);
            }}><span>{labels[panel]}</span>{panel === "detail" && selectionLabel && <span className="database-explorer-selected-label" title={selectionLabel}>{selectionLabel}</span>}</Button>)}
        </Space>
      </nav>
      {EXPLORER_PANELS.filter((panel) => !docked[panel]).map((panel) => <ExplorerPanelDrawer key={panel} panel={panel}
        label={labels[panel]} mobile={mobile} open={drawer === panel} onClose={closeDrawer}
        titles={titles} currentDrawer={currentDrawer} restoreFocus={restoreFocus}>{panels[panel]}</ExplorerPanelDrawer>)}
    </section>
  );
}

function ExplorerPanelDrawer({ panel, label, mobile, open, onClose, titles, currentDrawer, restoreFocus, children }: {
  panel: ExplorerPanel; label: string; mobile: boolean; open: boolean; onClose: () => void;
  titles: RefObject<Partial<Record<ExplorerPanel, HTMLElement | null>>>;
  currentDrawer: RefObject<ExplorerPanel | null>; restoreFocus: RefObject<HTMLElement | null>; children: ReactNode;
}) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return <Drawer rootClassName={`database-explorer-drawer database-explorer-drawer-${panel}`}
    height={`var(--explorer-drawer-${panel}-height)`} placement={panel === "scope" && !mobile ? "left" : "bottom"}
    width="var(--explorer-scope-drawer-width)" title={<Typography.Title level={5} tabIndex={-1} ref={(element) => {
      titles.current[panel] = element;
    }}>{label}</Typography.Title>} open={open} onClose={onClose}
    afterOpenChange={(opened) => {
      if (opened) {
        titles.current[panel]?.focus({ preventScroll: true });
      } else if (currentDrawer.current === null) {
        restoreFocus.current?.focus({ preventScroll: true });
      } else {
        requestAnimationFrame(() => {
          const active = currentDrawer.current;
          if (active) {
            titles.current[active]?.focus({ preventScroll: true });
          }
        });
      }
    }} forceRender closable={false} extra={<Button onClick={onClose}>{t.closePanel()}</Button>}>
    <div data-region={panel}>{children}</div>
  </Drawer>;
}

function useExplorerPanels({ panelRequest, selectionSignal }: Pick<DatabaseExplorerLayoutProps, "panelRequest" | "selectionSignal">) {
  const [openPanels, setOpenPanels] = useState({ scope: false, detail: false, results: false });
  const [drawer, setDrawer] = useState<ExplorerPanel | null>(null);
  const workspace = useRef<HTMLElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const titles = useRef<Partial<Record<ExplorerPanel, HTMLElement | null>>>({});
  const handledRequest = useRef<ExplorerSignal<ExplorerPanel | null> | null>(null);
  const currentDrawer = useRef<ExplorerPanel | null>(null);
  currentDrawer.current = drawer;
  const handledSelection = useRef<ExplorerSignal<null> | null>(null);
  const { compact, mobile, geometry } = useWorkspaceGeometry({ workspace, scopeOpen: openPanels.scope });
  const docked = { scope: !compact, detail: !mobile && geometry.detailFits, results: !mobile && geometry.resultsFit };

  useEffect(() => {
    if (!panelRequest || handledRequest.current === panelRequest) {
      return;
    }
    handledRequest.current = panelRequest;
    const panel = panelRequest.value;
    if (!panel) {
      restoreFocus.current = workspace.current?.querySelector<HTMLElement>(".react-flow__node.selected") ?? null;
      setDrawer(null);
      return;
    }
    restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (docked[panel]) {
      setOpenPanels((current) => ({ ...current, [panel]: true }));
    } else {
      setDrawer(panel);
    }
  }, [panelRequest, docked.scope, docked.detail, docked.results]);

  useEffect(() => {
    if (!selectionSignal || handledSelection.current === selectionSignal) {
      return;
    }
    handledSelection.current = selectionSignal;
    if (docked.detail) {
      setOpenPanels((current) => ({ ...current, detail: true }));
    }
  }, [selectionSignal, docked.detail]);

  function togglePanel(panel: ExplorerPanel) {
    restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (docked[panel]) {
      setOpenPanels((current) => ({ ...current, [panel]: !current[panel] }));
    } else {
      setDrawer(panel);
    }
  }

  function closeDrawer() {
    setDrawer(null);
  }

  return { workspace, openPanels, drawer, mobile, docked, titles, currentDrawer, restoreFocus, togglePanel, closeDrawer };
}

function useWorkspaceGeometry({ workspace, scopeOpen }: { workspace: RefObject<HTMLElement | null>; scopeOpen: boolean }) {
  const compact = useMediaQuery("(max-width: 1199px)", { initializeWithValue: false });
  const mobile = useMediaQuery("(max-width: 767px)", { initializeWithValue: false });
  const [geometry, setGeometry] = useState({ detailFits: false, resultsFit: false });
  useEffect(() => {
    const element = workspace.current;
    if (!element) {
      return;
    }
    function measure() {
      if (!element) {
        return;
      }
      const measured = measureWorkspace({ element, scopeOpen, compact });
      if (measured) {
        setGeometry((current) => current.detailFits === measured.detailFits && current.resultsFit === measured.resultsFit ? current : measured);
      }
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) {
      observer.observe(child);
    }
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [compact, scopeOpen]);

  return { compact, mobile, geometry };
}

function measureWorkspace({ element, scopeOpen, compact }: { element: HTMLElement; scopeOpen: boolean; compact: boolean }) {
  const styles = getComputedStyle(element);
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const gap = Number.parseFloat(styles.gap) || 0;
  const token = (name: string) => Number.parseFloat(styles.getPropertyValue(name)) * rem;
  element.style.setProperty("--explorer-available-height", `${window.innerHeight - element.getBoundingClientRect().top}px`);
  const body = element.querySelector<HTMLElement>(".database-explorer-body");
  const flow = element.querySelector<HTMLElement>(".explorer-flow");
  const resultPanel = element.querySelector<HTMLElement>(".database-explorer-results");
  if (!body || !flow) {
    return;
  }
  const resultHeight = resultPanel?.getBoundingClientRect().height ?? 0;
  const bodyHeight = body.getBoundingClientRect().height + resultHeight + (resultHeight ? gap : 0);
  const chromeHeight = body.getBoundingClientRect().height - flow.getBoundingClientRect().height;
  const resultBudget = Math.min(bodyHeight * RESULTS_SHARE, bodyHeight - chromeHeight - token("--explorer-flow-min-height") - gap);
  element.style.setProperty("--explorer-results-height", `${Math.max(0, resultBudget)}px`);
  const scopeWidth = scopeOpen && !compact ? token("--explorer-navigation-width") + gap : 0;
  const detailFits = element.clientWidth - scopeWidth - token("--explorer-inspector-width") - gap >= token("--explorer-canvas-min-width");
  const resultsFit = resultBudget >= token("--explorer-results-min-height");
  return { detailFits, resultsFit };
}
