import fs from "node:fs"
import path from "node:path"
import { API } from "typescript/sync"
import { collectExports, collectImportUsage, createModuleResolver, createStorybookModuleResolver, getModuleSpecifierText, normalizePath } from "./no-unused-module-exports-ast.js"
import { collectUnusedExports, createUsageMarker } from "./no-unused-module-exports-model.js"
import { collectSignatureEdges, markPublicSignatureTypes } from "./no-unused-module-exports-signatures.js"
import { readProjectInputs } from "./no-unused-module-exports-projects.js"

// Next/Vinext read these exports by convention, so they are live without imports.
const DEFAULT_IGNORE_EXPORTS = [
  "default",
  "metadata",
  "viewport",
  "generateMetadata",
  "generateViewport",
  "generateStaticParams",
  "dynamic",
  "dynamicParams",
  "revalidate",
  "fetchCache",
  "runtime",
  "preferredRegion",
  "maxDuration",
  "config",
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
  "middleware",
]

// Next's image metadata convention reads these from the route file itself. Scoped to those
// filenames because `alt` and `size` are ordinary names anywhere else, and a global exemption
// would hide every unused `export const size` in the repo.
const IMAGE_METADATA_FILE_PATTERN =
  /(?:^|\/)(?:opengraph-image|twitter-image|icon|apple-icon)\d*\.[^/]+$/
const IMAGE_METADATA_EXPORTS = new Set(["alt", "size", "contentType", "generateImageMetadata"])

const DEFAULT_IGNORE_FILE_PATTERNS = [
  String.raw`(?:^|/)node_modules/`,
  String.raw`(?:^|/)(?:next-env|worker-configuration)\.d\.ts$`,
  String.raw`(?:^|/)(?:src/db|apps/[^/]+/db)/migrations/`,
]

const DEFAULT_OPTIONS = {
  project: "./tsconfig.json",
  ignoreExports: DEFAULT_IGNORE_EXPORTS,
  ignoreExportPatterns: [],
  ignoreFilePatterns: DEFAULT_IGNORE_FILE_PATTERNS,
}

const analysisCache = new Map()
// oxlint reserves tens of GB of address space before its first `create()` call, and then Linux
// refuses to fork the lint process (spawn ENOMEM). So start the API child while the plugin loads.
const typescriptApi = new API()

function toRelativePath({ filePath, rootDir }) {
  return path.relative(rootDir, filePath).replaceAll(path.sep, "/")
}

function compilePatterns(patterns) {
  return patterns.map((pattern) => new RegExp(pattern))
}

function getRuleOptions(rawOptions) {
  const rootDir = normalizePath(rawOptions?.rootDir ?? process.cwd())
  const ignoreExports = new Set([
    ...DEFAULT_IGNORE_EXPORTS,
    ...(rawOptions?.ignoreExports ?? []),
  ])

  return {
    project: rawOptions?.project ?? DEFAULT_OPTIONS.project,
    rootDir,
    entryFiles: rawOptions?.entryFiles ?? [],
    programContexts: rawOptions?.programContexts,
    ignoreExports,
    ignoreExportPatterns: compilePatterns([
      ...DEFAULT_OPTIONS.ignoreExportPatterns,
      ...(rawOptions?.ignoreExportPatterns ?? []),
    ]),
    ignoreFilePatterns: compilePatterns([
      ...DEFAULT_IGNORE_FILE_PATTERNS,
      ...(rawOptions?.ignoreFilePatterns ?? []),
    ]),
  }
}

function shouldIgnoreExport({ name, filePath, options }) {
  if (options.ignoreExports.has(name)) {
    return true
  }

  if (IMAGE_METADATA_EXPORTS.has(name) && IMAGE_METADATA_FILE_PATTERN.test(filePath)) {
    return true
  }

  return options.ignoreExportPatterns.some((pattern) => pattern.test(name))
}

function shouldIgnoreFile({ filePath, options }) {
  const relativePath = toRelativePath({ filePath, rootDir: options.rootDir })

  return options.ignoreFilePatterns.some(
    (pattern) => pattern.test(relativePath) || pattern.test(filePath),
  )
}

function getCacheKey(options) {
  return JSON.stringify({
    project: options.project,
    rootDir: options.rootDir,
    entryFiles: options.entryFiles,
    programContexts: options.programContexts,
    ignoreExports: [...options.ignoreExports].sort(),
    ignoreExportPatterns: options.ignoreExportPatterns.map((pattern) => pattern.source),
    ignoreFilePatterns: options.ignoreFilePatterns.map((pattern) => pattern.source),
  })
}

function getFileMtime(fileName) {
  try {
    return fs.statSync(fileName).mtimeMs
  } catch {
    return undefined
  }
}

function isCachedAnalysisStale({ cachedAnalysis, currentFileName }) {
  if ([...cachedAnalysis.configMtimes].some(([file, mtime]) => getFileMtime(file) !== mtime)) {
    return true
  }
  if (!currentFileName) {
    return false
  }

  if (!cachedAnalysis.fileMtimes.has(currentFileName)) {
    return false
  }

  return cachedAnalysis.fileMtimes.get(currentFileName) !== getFileMtime(currentFileName)
}

function analyzeProject({ rawOptions, currentFileName }) {
  const options = getRuleOptions(rawOptions)
  const cacheKey = getCacheKey(options)
  const cachedAnalysis = analysisCache.get(cacheKey)

  if (cachedAnalysis && !isCachedAnalysisStale({ cachedAnalysis, currentFileName })) {
    return cachedAnalysis.analysis
  }

  const { projects, dependencies } = readProjectInputs({ api: typescriptApi, options })
  const entries = projects.map(({ parsedConfig, entryFiles, consumerFileNames }) => analyzeProgram({
    api: typescriptApi, options: { ...options, entryFiles }, parsedConfig, consumerFileNames,
  }))
  // Each application's aliases resolve independently. An actual consumer in any project
  // keeps the shared export live; an unused sibling remains reportable everywhere.
  const unusedExportsByFile = new Map()
  for (const entry of entries) {
    for (const [file, names] of entry.analysis.unusedExportsByFile) {
      unusedExportsByFile.set(file, new Set([...names].filter((name) => entries.every((candidate) =>
        !candidate.fileMtimes.has(file) || candidate.analysis.unusedExportsByFile.get(file)?.has(name),
      ))))
    }
  }
  const entry = {
    analysis: { unusedExportsByFile },
    fileMtimes: new Map(entries.flatMap((candidate) => [...candidate.fileMtimes])),
    configMtimes: new Map([...dependencies].map((file) => [file, getFileMtime(file)])),
  }
  analysisCache.set(cacheKey, entry)
  return entry.analysis
}

function analyzeProgram({ api, options, parsedConfig, consumerFileNames }) {
  const timingDirectory = process.env.TS_API_TIMING_DIR
  const phases = timingDirectory ? {} : undefined
  if (timingDirectory) {
    api.resetTimingInfo()
  }
  let phaseStarted = performance.now()

  function recordPhase(name) {
    if (phases) {
      const now = performance.now()
      phases[name] = now - phaseStarted
      phaseStarted = now
    }
  }

  const internalFiles = new Set(
    [...parsedConfig.fileNames, ...options.entryFiles.map((file) => path.resolve(options.rootDir, file))]
      .map(normalizePath)
      .filter((fileName) => !fileName.endsWith(".d.ts"))
      .filter((fileName) => fs.existsSync(fileName))
      .filter((fileName) => !shouldIgnoreFile({ filePath: fileName, options })),
  )
  const fileMtimes = new Map(
    [...internalFiles].map((fileName) => [fileName, getFileMtime(fileName)]),
  )
  recordPhase("configAndDiscoveryMs")
  // Only project ASTs are inspected; dependency declarations and type checking add no evidence.
  // Module resolution below still uses the original compiler options.
  const program = api.createProgram([...internalFiles], {
    ...parsedConfig.options, allowJs: true, noResolve: true, noLib: true, types: [],
  })
  const moduleResolver = api.createModuleResolver(parsedConfig.options)
  recordPhase("programMs")

  try {
    const sourceFileNames = program
      .getSourceFileNames()
      .filter((fileName) => internalFiles.has(normalizePath(fileName)))
    const sourceFiles = api.batch(...sourceFileNames.map((fileName) => program.getSourceFile.gen(fileName)))
    recordPhase("sourceFilesMs")
    const { resolveModule, resolveSource } = createModuleResolver({ api, moduleResolver, internalFiles, sourceFiles })
    recordPhase("moduleResolutionMs")
    const consumerFiles = [...consumerFileNames, ...options.entryFiles.map((file) => path.resolve(options.rootDir, file))].map(normalizePath)
    const analysis = collectAnalysis({ sourceFiles, resolveModule, resolveSource, options, consumerFiles })
    recordPhase("graphAnalysisMs")
    if (timingDirectory) {
      fs.mkdirSync(timingDirectory, { recursive: true })
      fs.writeFileSync(path.join(timingDirectory, `unused-exports-${process.pid}-${performance.now()}.json`), JSON.stringify({
        rootDir: options.rootDir, files: sourceFiles.length, phases, timing: api.getTimingInfo(),
      }, null, 2))
    }

    return { analysis, fileMtimes }
  } finally {
    // The API child lives for the whole lint run, so each analysis frees its own program.
    program.dispose()
    moduleResolver.dispose()
  }
}

function collectAnalysis({ sourceFiles, resolveModule, resolveSource, options, consumerFiles }) {
  const graph = {
    edges: new Map(),
    signatureEdges: new Map(),
    exportsByFile: new Map(),
    starEdges: new Map(),
    usedExports: new Map(),
  }

  for (const sourceFile of sourceFiles) {
    collectExports({
      sourceFile,
      resolveModule,
      exportsByFile: graph.exportsByFile,
      edges: graph.edges,
      starEdges: graph.starEdges,
      shouldIgnore: ({ name, fileName }) => shouldIgnoreExport({ name, filePath: fileName, options }),
    })
    collectSignatureEdges({ sourceFile, resolveModule, edges: graph.edges, signatureEdges: graph.signatureEdges })
  }

  const usage = createUsageMarker(graph)
  const moduleFiles = sourceFiles.map((file) => normalizePath(file.fileName))
  const resolveRuntimeModule = createStorybookModuleResolver({ moduleFiles, resolveSource })
  const sources = new Map(sourceFiles.map((file) => [normalizePath(file.fileName), file]))
  const pending = new Set(consumerFiles.filter((file) => sources.has(file)))
  function reached(file) {
    if (file && sources.has(file)) {
      pending.add(file)
    }
    return file
  }
  const referencedUsage = {
    markUsed(input) {
      reached(input.fileName)
      usage.markUsed(input)
    },
    markAllExports(input) {
      reached(input.fileName)
      usage.markAllExports(input)
    },
  }
  // Application compilers retain their shared reference inputs. Repository-only
  // candidates become callers here only through this program's own references.
  for (const file of pending) {
    const sourceFile = sources.get(file)
    for (const statement of sourceFile.statements) {
      const specifier = getModuleSpecifierText(statement)
      if (specifier) {
        reached(resolveModule({ specifier, containingFile: file }))
      }
    }
    collectImportUsage({
      sourceFile, options, moduleFiles, usage: referencedUsage,
      resolveModule: (input) => reached(resolveModule(input)),
      resolveRuntimeModule: (input) => reached(resolveRuntimeModule(input)),
    })
  }

  markPublicSignatureTypes({ ...graph, usage })

  return { unusedExportsByFile: collectUnusedExports(graph) }
}

function getExportedNamesFromDeclaration(declaration) {
  if (!declaration) {
    return []
  }

  if (declaration.type === "VariableDeclaration") {
    return declaration.declarations.flatMap((item) => getBindingNames(item.id))
  }

  const id = declaration.id

  return id?.name ? [{ name: id.name, node: id }] : []
}

function getBindingNames(node) {
  if (!node) {
    return []
  }

  if (node.type === "Identifier") {
    return [{ name: node.name, node }]
  }

  if (node.type === "ObjectPattern" || node.type === "ArrayPattern") {
    const elements = node.properties ?? node.elements ?? []

    return elements.flatMap((element) => {
      if (!element) {
        return []
      }

      if (element.type === "Property") {
        return getBindingNames(element.value)
      }

      if (element.type === "RestElement") {
        return getBindingNames(element.argument)
      }

      return getBindingNames(element)
    })
  }

  return []
}

function getExportSpecifierName(specifier) {
  const exported = specifier.exported

  if (!exported) {
    return undefined
  }

  if (exported.type === "Identifier") {
    return exported.name
  }

  if (exported.type === "Literal") {
    return String(exported.value)
  }

  return undefined
}

function reportUnusedExport({ context, unusedExports, reportedExports, name, node }) {
  if (!unusedExports.has(name) || reportedExports.has(name)) {
    return
  }

  reportedExports.add(name)

  context.report({
    node,
    message: `Export "${name}" is never imported by another module. Remove the export or keep the symbol file-local.`,
  })
}

export const noUnusedModuleExportsRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow module exports that are not imported elsewhere.",
    },
    schema: [
      {
        type: "object",
        additionalProperties: false,
        properties: {
          project: { type: "string" },
          programContexts: { type: "string" },
          rootDir: { type: "string" },
          entryFiles: {
            type: "array",
            items: { type: "string" },
          },
          ignoreExports: {
            type: "array",
            items: { type: "string" },
          },
          ignoreExportPatterns: {
            type: "array",
            items: { type: "string" },
          },
          ignoreFilePatterns: {
            type: "array",
            items: { type: "string" },
          },
        },
      },
    ],
  },
  create(context) {
    const fileName = normalizePath(context.filename)
    const analysis = analyzeProject({ rawOptions: context.options?.[0], currentFileName: fileName })
    const unusedExports = analysis.unusedExportsByFile.get(fileName)
    const reportedExports = new Set()

    if (!unusedExports) {
      return {}
    }

    return {
      ExportDefaultDeclaration(node) {
        reportUnusedExport({
          context,
          unusedExports,
          reportedExports,
          name: "default",
          node: node.declaration ?? node,
        })
      },
      ExportNamedDeclaration(node) {
        for (const item of getExportedNamesFromDeclaration(node.declaration)) {
          reportUnusedExport({
            context,
            unusedExports,
            reportedExports,
            name: item.name,
            node: item.node,
          })
        }

        for (const specifier of node.specifiers ?? []) {
          const name = getExportSpecifierName(specifier)

          if (!name) {
            continue
          }

          reportUnusedExport({
            context,
            unusedExports,
            reportedExports,
            name,
            node: specifier.exported ?? specifier,
          })
        }
      },
    }
  },
}
