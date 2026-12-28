const RECORD_SEPARATOR = "\0"

export const EXPORT_KIND_TYPE = 1
export const EXPORT_KIND_VALUE = 2
export const EXPORT_KIND_BOTH = EXPORT_KIND_TYPE | EXPORT_KIND_VALUE

export function createExportRecord({ fileName, name }) {
  return `${fileName}${RECORD_SEPARATOR}${name}`
}

export function parseExportRecord(record) {
  const separatorIndex = record.indexOf(RECORD_SEPARATOR)

  return {
    fileName: record.slice(0, separatorIndex),
    name: record.slice(separatorIndex + 1),
  }
}

export function mergeExportKind({ currentKind, nextKind }) {
  return (currentKind ?? 0) | nextKind
}

export function addExport({ exportsByFile, fileName, name, kind, shouldIgnore }) {
  if (shouldIgnore({ name, fileName })) {
    return
  }

  const exports = exportsByFile.get(fileName) ?? new Map()
  exports.set(name, mergeExportKind({ currentKind: exports.get(name), nextKind: kind }))
  exportsByFile.set(fileName, exports)
}

export function addEdge({ edges, fromFile, fromName, toFile, toName, kind }) {
  const fromRecord = createExportRecord({ fileName: fromFile, name: fromName })
  const targets = edges.get(fromRecord) ?? []

  targets.push({ fileName: toFile, name: toName, kind })
  edges.set(fromRecord, targets)
}

export function addStarEdge({ starEdges, fromFile, toFile, kind }) {
  const starTargets = starEdges.get(fromFile) ?? new Map()
  starTargets.set(toFile, mergeExportKind({ currentKind: starTargets.get(toFile), nextKind: kind }))
  starEdges.set(fromFile, starTargets)
}

export function createUsageMarker({ exportsByFile, edges, signatureEdges, starEdges, usedExports }) {
  const pending = []
  const visitedStarExports = new Set()

  function markAllExports({ fileName, usageKind = EXPORT_KIND_BOTH }) {
    const starRecord = createExportRecord({ fileName, name: `*:${usageKind}` })
    if (visitedStarExports.has(starRecord)) {
      return
    }
    visitedStarExports.add(starRecord)

    const fileExports = exportsByFile.get(fileName)
    for (const [name, exportKind] of fileExports ?? []) {
      const matchedKind = exportKind & usageKind
      if (matchedKind) {
        markUsed({ fileName, name, usageKind: matchedKind })
      }
    }

    for (const [targetFile, starKind] of starEdges.get(fileName) ?? []) {
      const matchedKind = starKind & usageKind
      if (matchedKind) {
        markAllExports({ fileName: targetFile, usageKind: matchedKind })
      }
    }
  }

  function markUsed({ fileName, name, usageKind = EXPORT_KIND_BOTH }) {
    if (name === "*") {
      markAllExports({ fileName, usageKind })
      return
    }

    const record = createExportRecord({ fileName, name })
    const previousKind = usedExports.get(record) ?? 0
    const nextKind = previousKind | usageKind
    const newKind = nextKind & ~previousKind
    if (!newKind) {
      return
    }

    usedExports.set(record, nextKind)
    pending.push({ record, usageKind: newKind })
    while (pending.length > 0) {
      propagateUsage(pending.shift())
    }
  }

  function propagateUsage({ record: currentRecord, usageKind: currentUsageKind }) {
    const current = parseExportRecord(currentRecord)
    for (const target of signatureEdges.get(currentRecord) ?? []) {
      markUsed({ fileName: target.fileName, name: target.name, usageKind: target.kind })
    }
    for (const target of edges.get(currentRecord) ?? []) {
      const matchedKind = target.kind & currentUsageKind
      if (matchedKind) {
        markUsed({ fileName: target.fileName, name: target.name, usageKind: matchedKind })
      }
    }
    for (const [targetFile, starKind] of starEdges.get(current.fileName) ?? []) {
      // A star-only barrel must forward this same name until a declaration supplies its kind.
      const targetKind = exportsByFile.get(targetFile)?.get(current.name)
        ?? (starEdges.has(targetFile) ? EXPORT_KIND_BOTH : 0)
      const matchedKind = targetKind && targetKind & starKind & currentUsageKind
      if (matchedKind) {
        markUsed({ fileName: targetFile, name: current.name, usageKind: matchedKind })
      }
    }
  }

  return { markAllExports, markUsed }
}

export function collectUnusedExports({ exportsByFile, usedExports }) {
  const unusedExportsByFile = new Map()
  for (const [fileName, exportNames] of exportsByFile) {
    const unusedExports = [...exportNames.keys()].filter(
      (name) => !usedExports.has(createExportRecord({ fileName, name })),
    )
    if (unusedExports.length > 0) {
      unusedExportsByFile.set(fileName, new Set(unusedExports))
    }
  }
  return unusedExportsByFile
}
