/** Expand only declared application-selection inputs over the native resolver's successful domain. */
export function workflowInputStates({ workflow, applications }) {
  const declarations = workflow.on?.workflow_dispatch?.inputs ?? {};
  const selectors = [workflow.env?.XSAAS_APP];
  for (const job of Object.values(workflow.jobs ?? {})) {
    selectors.push(job.env?.XSAAS_APP);
    for (const step of job.steps ?? []) {
      selectors.push(step.env?.XSAAS_APP);
      for (const match of String(step.run ?? "").matchAll(/--app\s+["']?(\$\{\{\s*inputs\.[\w-]+(?:\s*\|\|\s*'[^']*')?\s*\}\})/gu)) {
        selectors.push(match[1]);
      }
    }
  }
  const keys = new Set(selectors.flatMap((value) => typeof value === "string"
    ? [...value.matchAll(/\$\{\{\s*inputs\.([\w-]+)(?:\s*\|\|\s*'[^']*')?\s*\}\}/gu)].map((match) => match[1]) : []));
  let states = [{}];
  for (const key of keys) {
    if (declarations[key]?.type !== "string" || !applications.length) {
      continue;
    }
    const values = [...new Set(["", ...applications.map(({ id }) => id), declarations[key].default].filter((value) => typeof value === "string"))];
    states = states.flatMap((state) => values.map((value) => ({ ...state, [key]: value })));
    if (states.length > 64) {
      throw new Error("Workflow selection inputs exceed their finite expansion bound.");
    }
  }
  return states;
}

export function workflowNeeds({ job }) {
  const needs = job.needs ?? [];
  if (typeof needs === "string") {
    return [needs];
  }
  if (!Array.isArray(needs) || needs.some((value) => typeof value !== "string")) {
    throw new Error("Workflow needs must name explicit jobs.");
  }
  return needs;
}

/** A consumer can read only an actual declared dependency's native outputs. */
export function orderedWorkflowJobs({ workflow }) {
  const jobs = workflow.jobs ?? {};
  const ordered = [];
  const active = new Set();
  const done = new Set();
  function visit(id) {
    if (done.has(id)) {
      return;
    }
    if (active.has(id) || !Object.hasOwn(jobs, id)) {
      throw new Error(`Cyclic or unknown workflow dependency: ${id}`);
    }
    active.add(id);
    workflowNeeds({ job: jobs[id] }).forEach(visit);
    active.delete(id);
    done.add(id);
    ordered.push([id, jobs[id]]);
  }
  Object.keys(jobs).forEach(visit);
  return ordered;
}

/** Unsupported expressions remain opaque. No shell, resources or effect entries run here. */
export function workflowValue({ value, matrix, env = {}, inputs = {}, needs = {} }) {
  return value.replace(/\$\{\{\s*matrix\.([\w-]+)\s*\}\}/gu, (whole, key) => matrix[key] ?? whole)
    .replace(/\$\{\{\s*inputs\.([\w-]+)(?:\s*\|\|\s*'([^']*)')?\s*\}\}/gu, (whole, key, fallback) => Object.hasOwn(inputs, key) ? inputs[key] || fallback || "" : whole)
    .replace(/\$\{\{\s*needs\.([\w-]+)\.outputs\.([\w-]+)\s*\}\}/gu, (whole, job, key) => needs[job]?.[key]?.value ?? whole)
    .replace(/\$\{XSAAS_APP\}|\$XSAAS_APP\b/gu, (whole) => env.XSAAS_APP ?? whole);
}

export function workflowOutputOrigins({ value, needs }) {
  return [...String(value ?? "").matchAll(/\$\{\{\s*needs\.([\w-]+)\.outputs\.([\w-]+)\s*\}\}/gu)]
    .flatMap(([, job, key]) => needs[job]?.[key]?.provenance ?? []);
}

export function workflowJobOutputs({ job, steps }) {
  return Object.fromEntries(Object.entries(job.outputs ?? {}).flatMap(([key, expression]) => {
    const match = typeof expression === "string" && expression.match(/^\$\{\{\s*steps\.([\w-]+)\.outputs\.([\w-]+)\s*\}\}$/u);
    const output = match && steps[match[1]]?.[match[2]];
    return output ? [[key, output]] : [];
  }));
}
