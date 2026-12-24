import type { ChaindataFile, ChaindataRecord } from './chaindataFile'
import type { Reader } from './readers'
import type { ChaindataVersion } from './versions'
import { assertAccepted, assertNotEmpty } from './assertAccepted'
import { createReadabilityReport, describeUnreadable, keepReadable, type ReadabilityReport } from './keepReadable'
import { selectMiniMetadatas } from './selectMiniMetadatas'

export type ConversionReport = ReadabilityReport & {
  /** records left out because their network, or the native token of their network, is left out */
  orphans: number
}

type ConvertOptions = {
  /** number of the version to convert to */
  version: number
  /** the version the current file is in */
  currentVersion: number
  versions: Record<number, ChaindataVersion>
  readers: Reader[]
  minimetadataVersion: string
  /** mini-metadata of any version and runtime, the ones to prefer last */
  miniMetadatas: ChaindataRecord[]
}

/**
 * Converts the current file into the format of an older version, and leaves out what the releases that read that
 * version can't use. Throws when the result isn't safe to publish.
 *
 * Unreadable records are left out too, however many there are, so that the releases keep getting the rest. They mean
 * that the format changed and the version needs a conversion: the caller has to fail the run when the report has any.
 */
export const convertToOlderVersion = async (
  current: ChaindataFile,
  { version, currentVersion, versions, readers, minimetadataVersion, miniMetadatas }: ConvertOptions,
): Promise<{ file: ChaindataFile; report: ConversionReport }> => {
  let converted = current
  for (let next = currentVersion - 1; next >= version; next--)
    converted = versions[next]?.convertFromNext?.(converted) ?? converted

  const report: ConversionReport = { ...createReadabilityReport(), orphans: 0 }

  const readableNetworks = keepReadable('network', converted.networks, readers, report)
  const readableTokens = keepReadable('token', converted.tokens, readers, report)

  const { networks, tokens } = leaveOutOrphans(readableNetworks, readableTokens)
  report.orphans = readableNetworks.length - networks.length + readableTokens.length - tokens.length

  const file = {
    networks,
    tokens,
    miniMetadatas: selectMiniMetadatas(miniMetadatas, networks, minimetadataVersion),
  }

  assertReviewed(versions[version]?.leftOut ?? [], report)
  try {
    assertNotEmpty(file)
  } catch (cause) {
    if (!report.unreadable.length) throw cause
    throw new Error(`${(cause as Error).message}. ${describeUnreadable(report.unreadable)}`, { cause })
  }
  await assertAccepted(file, readers)

  return { file, report }
}

/**
 * Leaves out networks without their native token, and tokens without their network. The native token can belong to
 * another network and go with it, so this repeats until nothing changes.
 */
const leaveOutOrphans = (
  networks: ChaindataRecord[],
  tokens: ChaindataRecord[],
): { networks: ChaindataRecord[]; tokens: ChaindataRecord[] } => {
  const tokenIds = new Set(tokens.map((token) => token.id))
  const keptNetworks = networks.filter((network) => tokenIds.has(network.nativeTokenId))
  const networkIds = new Set(keptNetworks.map((network) => network.id))
  const keptTokens = tokens.filter((token) => networkIds.has(token.networkId))

  return keptNetworks.length === networks.length && keptTokens.length === tokens.length
    ? { networks, tokens }
    : leaveOutOrphans(keptNetworks, keptTokens)
}

/**
 * Releases that reject unknown data were written without expecting any, so someone has to check that they can do
 * without what is left out.
 */
const assertReviewed = (reviewed: string[], report: ConversionReport) => {
  const unreviewed = [...report.leftOut.keys()].filter((name) => !reviewed.includes(name))
  if (unreviewed.length)
    throw new Error(
      `Older releases don't know: ${unreviewed.join(', ')}. Check that they work without it, then add it to leftOut in versions.ts`,
    )
}
