import type { ChaindataRecord } from './chaindataFile'
import type { Reader } from './readers'

export type ReadabilityReport = {
  /** token types and platforms left out, and fields removed, with the number of records */
  leftOut: Map<string, number>
  /** records left out because they require a feature the readers don't have */
  requires: number
  /** records of a known type that a reader rejects, with the reason */
  unreadable: string[]
}

export const createReadabilityReport = (): ReadabilityReport => ({ leftOut: new Map(), requires: 0, unreadable: [] })

/** One message for all unreadable records. A format change can make thousands unreadable for the same reason. */
export const describeUnreadable = (unreadable: string[]) =>
  [
    `${unreadable.length} records are unreadable. First ones:`,
    '',
    ...unreadable.slice(0, 10).map((reason) => `- ${reason}`),
  ].join('\n')

/**
 * Leaves out the records that the readers can't use, and removes the fields they reject. Readers that ignore unknown
 * data do that themselves, so they get everything except malformed records.
 */
export const keepReadable = (
  kind: 'network' | 'token',
  records: ChaindataRecord[],
  readers: Reader[],
  report: ReadabilityReport,
): ChaindataRecord[] => {
  const schemaName = kind === 'network' ? 'NetworkSchema' : 'TokenSchema'
  const typeField = kind === 'network' ? 'platform' : 'type'

  return records.flatMap((original) => {
    let record = original
    const removedFields = new Set<string>()

    for (const reader of readers) {
      const ignoresUnknown = !!reader.readChaindataFile

      if (record.requires?.some((feature: string) => !reader.SUPPORTED_FEATURES?.includes(feature))) {
        if (ignoresUnknown) continue
        report.requires++
        return []
      }

      let known = record
      let result = reader[schemaName].safeParse(known)
      if (result.success) continue

      for (const issue of result.error.issues) {
        if (issue.code !== 'unrecognized_keys') continue
        known = omitKeys(known, issue.path, issue.keys)
        if (!ignoresUnknown) for (const key of issue.keys) removedFields.add([kind, ...issue.path, key].join('.'))
      }
      if (!ignoresUnknown) record = known
      result = reader[schemaName].safeParse(known)
      if (result.success) continue

      // an unknown value of the discriminator is reported at its own path
      const isUnknownType =
        typeof known[typeField] === 'string' &&
        result.error.issues.some(({ path }) => path.length === 1 && path[0] === typeField)
      if (isUnknownType && ignoresUnknown) continue

      if (isUnknownType) count(report.leftOut, `${kind} ${typeField} ${known[typeField]}`)
      else {
        const { path, message } = result.error.issues[0] ?? { path: [], message: '' }
        report.unreadable.push(`${kind} ${known.id}: ${path.join('.')} ${message} (${reader.version})`)
      }
      return []
    }

    for (const field of removedFields) count(report.leftOut, field)
    return [record]
  })
}

const count = (counts: Map<string, number>, name: string) => counts.set(name, (counts.get(name) ?? 0) + 1)

const omitKeys = (record: ChaindataRecord, path: PropertyKey[], keys: string[]): ChaindataRecord => {
  const copy = structuredClone(record)
  const parent = path.reduce((value, key) => value[key as string], copy)
  for (const key of keys) delete parent[key]
  return copy
}
