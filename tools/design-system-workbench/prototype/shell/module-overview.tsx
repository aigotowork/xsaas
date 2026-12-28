/** @aiPurpose Provide a compact map of the canonical design-system modules. */
import type { ModuleDescriptor, ModuleId } from "../module-contract";
import "./overview.scss";

/** @aiPurpose Open a module from the dedicated overview.
 * @aiUsage Render only in the overview tab. */
export function ModuleOverview({ modules, onSelect }: ModuleOverviewProps) {
  return (
    <section className="workbench-overview" aria-label="模块总览">

      <div className="workbench-module-grid">
        {modules.map((module) => (
          <button type="button" key={module.id} className="workbench-module-link" onClick={() => onSelect(module.id)} aria-label={"进入" + module.id}>
            <span className="workbench-module-title">{module.id}<strong>{module.count}<small>{module.unit}</small></strong></span>
            <span>{module.description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

interface ModuleOverviewProps {
  modules: ModuleDescriptor[];
  onSelect: (module: ModuleId) => void;
}
