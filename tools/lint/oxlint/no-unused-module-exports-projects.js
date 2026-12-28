import fs from "node:fs"
import path from "node:path"
import { formatDiagnostics } from "typescript/sync"
import { parse } from "jsonc-parser"

/** Compiler configs own membership; only application roles own exclusive namespaces. */
export function readProjectInputs({ api, options }) {
  const dependencies = new Set()
  const projects = readTsConfigs({ api, projectPath: path.resolve(options.rootDir, options.project), dependencies })
  let namespaces
  let contexts
  if (options.programContexts) {
    const declared = readTsConfigs({ api, projectPath: path.join(options.rootDir, "tsconfig.json"), dependencies })
    const source = readConfig({ file: canonicalInput({ rootDir: options.rootDir, relative: options.programContexts }), dependencies })
    contexts = readContexts({ rootDir: options.rootDir, declared, source })
    namespaces = [...contexts.values()].filter((role) => role.kind === "application").map((role) => role.namespace)
    if (projects.some(({ projectPath }) => !contexts.has(projectPath))) {
      throw new Error("The lint project is not in the annotated solution.")
    }
  } else {
    // Old standalone and application-only solutions retain their original scope.
    namespaces = projects.map(({ projectPath }) => path.dirname(projectPath))
  }
  const sharedFiles = [...new Set(projects.flatMap(({ parsedConfig }) => parsedConfig.fileNames))]
    .filter((file) => !namespaces.some((namespace) => within({ directory: namespace, file })))
  const applicationInputs = contexts ? new Set(projects
    .filter(({ projectPath }) => contexts.get(projectPath).kind === "application")
    .flatMap(({ parsedConfig }) => parsedConfig.fileNames)) : undefined
  const sharedApplicationFiles = sharedFiles.filter((file) => applicationInputs?.has(file))
  return {
    dependencies,
    projects: projects.map(({ projectPath, parsedConfig }) => {
      const role = contexts?.get(projectPath)
      function allowed(file) {
        return !contexts || !namespaces.some((namespace) => namespace !== role.namespace && within({ directory: namespace, file }))
      }
      const fileNames = [...new Set([...parsedConfig.fileNames, ...sharedFiles])].filter(allowed)
      const consumerFileNames = contexts
        ? [...new Set([...parsedConfig.fileNames, ...(role.kind === "application" ? sharedApplicationFiles : [])])].filter(allowed)
        : fileNames
      return {
        parsedConfig: { ...parsedConfig, fileNames },
        consumerFileNames,
        entryFiles: options.entryFiles.filter((file) => allowed(path.resolve(options.rootDir, file))),
      }
    }),
  }
}

function readConfig({ file, dependencies }) {
  dependencies.add(file)
  const errors = []
  const config = parse(fs.readFileSync(file, "utf8"), errors)
  if (errors.length || !config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error(`Invalid project input: ${file}`)
  }
  for (const base of [config.extends].flat().filter((base) => typeof base === "string" && base.startsWith("."))) {
    let extended = path.resolve(path.dirname(file), base)
    if (!path.extname(extended)) {
      extended += ".json"
    }
    if (!dependencies.has(extended)) {
      readConfig({ file: extended, dependencies })
    }
  }
  return config
}

function readTsConfigs({ api, projectPath, dependencies, seen = new Set() }) {
  if (fs.statSync(projectPath).isDirectory()) {
    projectPath = path.join(projectPath, "tsconfig.json")
  }
  projectPath = path.resolve(projectPath)
  if (seen.has(projectPath)) {
    throw new Error(`Repeated lint project reference: ${projectPath}`)
  }
  seen.add(projectPath)
  const descriptor = readConfig({ file: projectPath, dependencies })
  if (descriptor.files?.length === 0 && descriptor.references?.length > 0) {
    return descriptor.references.flatMap((reference) => readTsConfigs({
      api, projectPath: path.resolve(path.dirname(projectPath), reference.path), dependencies, seen,
    }))
  }
  const parsedConfig = api.parseConfigFile(projectPath)
  if (parsedConfig.errors?.length > 0) {
    throw new Error(formatDiagnostics(parsedConfig.errors, api))
  }
  return [{ projectPath, parsedConfig }]
}

function canonicalInput({ rootDir, relative, directory = false }) {
  if (typeof relative !== "string" || !relative || path.isAbsolute(relative) || relative.includes("\\") || relative.split("/").includes("..")) {
    throw new Error("Program contexts must name canonical inputs within the lint root.")
  }
  const file = path.resolve(rootDir, relative)
  if (file === rootDir || fs.realpathSync(file) !== file || !within({ directory: rootDir, file }) || fs.statSync(file).isDirectory() !== directory) {
    throw new Error(`Program context is not a canonical ${directory ? "namespace" : "config"}: ${relative}`)
  }
  return file
}

function readContexts({ rootDir, declared, source }) {
  const annotations = source.resolve?.programContexts
  if (!annotations || typeof annotations !== "object" || Array.isArray(annotations)) {
    throw new Error("The program context source has no explicit resolve.programContexts map.")
  }
  const contexts = new Map()
  const namespaces = []
  for (const [relative, role] of Object.entries(annotations)) {
    const project = canonicalInput({ rootDir, relative })
    if (contexts.has(project) || !role || typeof role !== "object" || Array.isArray(role)) {
      throw new Error("Repeated or invalid program context.")
    }
    if (role.kind === "repository" && Object.keys(role).length === 1) {
      contexts.set(project, { kind: "repository" })
    } else if (role.kind === "application" && Object.keys(role).sort().join(",") === "kind,namespace") {
      const namespace = canonicalInput({ rootDir, relative: role.namespace, directory: true })
      if (!within({ directory: namespace, file: project }) || namespaces.some((other) => within({ directory: namespace, file: other }) || within({ directory: other, file: namespace }))) {
        throw new Error("Application namespaces must contain their program and must not overlap.")
      }
      namespaces.push(namespace)
      contexts.set(project, { kind: "application", namespace })
    } else {
      throw new Error("Invalid program context role or namespace.")
    }
  }
  if (contexts.size !== declared.length || declared.some(({ projectPath }) => !contexts.has(projectPath))) {
    throw new Error("Program contexts must annotate the exact declared solution.")
  }
  return contexts
}

function within({ directory, file }) {
  const relative = path.relative(directory, file)
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
}
