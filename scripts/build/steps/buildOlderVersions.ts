import { appendFileSync, rmSync } from 'node:fs'

import { CURRENT_VERSION, FILE_OUTPUT_CHAINDATA, FILE_POLKADOT_OLDER_MINI_METADATAS } from '../../shared/constants'
import { parseJsonFile } from '../../shared/parseFile'
import { OlderMiniMetadatasFileSchema } from '../../shared/schemas/OlderMiniMetadatas'
import { writeJsonFile } from '../../shared/writeFile'
import { type ChaindataFile, getChaindataFilePaths } from '../versions/chaindataFile'
import { type ConversionReport, convertToOlderVersion } from '../versions/convertToOlderVersion'
import { describeUnreadable } from '../versions/keepReadable'
import { getMiniMetadataVersion, loadReaders } from '../versions/readers'
import { dropOutdatedConfigs } from '../versions/selectMiniMetadatas'
import { VERSIONS } from '../versions/versions'

/**
 * Publishes the current data in the folder of every older version that isn't retired.
 *
 * A folder that can't be updated keeps its last published file and doesn't hold back the others. One with unreadable
 * records is published without them. The workflow reads both kinds from `failed_versions`, and fails once it has
 * committed what could be updated. A local build exits with an error.
 */
export const buildOlderVersions = async () => {
  const current = parseJsonFile<ChaindataFile>(FILE_OUTPUT_CHAINDATA)
  const older = parseJsonFile(FILE_POLKADOT_OLDER_MINI_METADATAS, OlderMiniMetadatasFileSchema)
  const olderMiniMetadatas = dropOutdatedConfigs(
    older.flatMap((network) => network.miniMetadatas),
    older,
    current.networks,
  )
  const failedVersions: string[] = []

  for (const [key, { retired, readers }] of Object.entries(VERSIONS)) {
    const version = Number(key)
    if (retired || version >= CURRENT_VERSION) continue

    const paths = getChaindataFilePaths(version)
    const previous = parseJsonFile<ChaindataFile>(paths.formatted)

    let result: Awaited<ReturnType<typeof convertToOlderVersion>>
    let minimetadataVersion: string
    try {
      const [first, ...others] = await loadReaders(readers ?? [])
      if (!first) throw new Error('It has no readers in versions.ts. Add them, or set retired')

      minimetadataVersion = getMiniMetadataVersion([first, ...others])
      result = await convertToOlderVersion(current, {
        version,
        currentVersion: CURRENT_VERSION,
        versions: VERSIONS,
        readers: [first, ...others],
        minimetadataVersion,
        // the published ones fill the gap when fetch-external hasn't built the ones of a network yet
        miniMetadatas: [
          ...dropOutdatedConfigs(previous.miniMetadatas, previous.networks, current.networks),
          ...olderMiniMetadatas,
          ...current.miniMetadatas,
        ],
      })
    } catch (cause) {
      failedVersions.push(`v${version}`)
      log(`### v${version}: NOT updated, keeps its last published file\n\n${(cause as Error).message}`)
      continue
    }

    // outside of the try: if a write fails, the whole build has to, because the two files could differ
    await writeJsonFile(paths.formatted, result.file)
    await writeJsonFile(paths.minified, result.file, { format: false })
    // left over if the version was retired before: retiring it again has to start from the file above
    rmSync(paths.backup, { force: true })

    const { unreadable } = result.report
    if (unreadable.length) failedVersions.push(`v${version}`)
    log(
      [
        `### v${version}: ${unreadable.length ? 'updated WITHOUT its unreadable records' : 'updated'}`,
        ...(unreadable.length ? [describeUnreadable(unreadable)] : []),
        describe(previous, result.file, result.report, minimetadataVersion),
      ].join('\n\n'),
    )
  }

  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, `failed_versions=${failedVersions.join(' ')}\n`)
  else if (failedVersions.length) process.exitCode = 1
}

const describe = (
  previous: ChaindataFile,
  file: ChaindataFile,
  report: ConversionReport,
  minimetadataVersion: string,
) => {
  const sections = (['networks', 'tokens', 'miniMetadatas'] as const).map((section) => {
    const previousIds = new Set(previous[section].map((record) => record.id))
    const ids = new Set(file[section].map((record) => record.id))
    const added = [...ids].filter((id) => !previousIds.has(id)).length
    const removed = [...previousIds].filter((id) => !ids.has(id)).length
    return `- ${section}: ${ids.size} (${added} added, ${removed} removed)`
  })
  const networkIds = new Set(file.miniMetadatas.map((miniMetadata) => miniMetadata.chainId))
  const missing = file.networks.filter(({ id, platform }) => platform === 'polkadot' && !networkIds.has(id))
  const leftOut = [...report.leftOut].map(([name, records]) => `- left out: ${name} (${records} records)`)

  return [
    ...sections,
    ...leftOut,
    ...(report.requires ? [`- left out: ${report.requires} records that require a newer release`] : []),
    ...(report.orphans ? [`- left out: ${report.orphans} records without their network or native token`] : []),
    ...(missing.length
      ? [
          `- no mini-metadata ${minimetadataVersion}, wallets build it themselves: ${missing.map(({ id }) => id).join(', ')}`,
        ]
      : []),
  ].join('\n')
}

const log = (markdown: string) => {
  console.log(markdown)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n\n`)
}
