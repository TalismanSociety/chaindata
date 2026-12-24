import { MINIMETADATA_VERSION } from '@talismn/chaindata-provider'
import uniq from 'lodash/uniq'

import type { OlderMiniMetadata } from '../../shared/schemas/OlderMiniMetadatas'
import { loadReaders } from './readers'
import { MINI_METADATA_BUILDERS, VERSIONS } from './versions'

type BalanceModule = {
  type: string
  platform: string
  getMiniMetadata: (args: {
    networkId: string
    specVersion: number
    metadataRpc: `0x${string}`
    config: unknown
  }) => OlderMiniMetadata | Promise<OlderMiniMetadata>
}

/** The `MINIMETADATA_VERSION`s, other than the installed one, of the releases that read a folder that isn't retired */
export const getOlderMiniMetadataVersions = async () => {
  const readers = await loadReaders(
    uniq(Object.values(VERSIONS).flatMap(({ retired, readers = [] }) => (retired ? [] : readers))),
  )
  return uniq(readers.map((reader) => reader.MINIMETADATA_VERSION)).filter(
    (version) => version !== MINIMETADATA_VERSION,
  )
}

/** The balance modules of the `@talismn/balances` release that builds mini-metadata of the given version */
export const loadMiniMetadataBuilder = async (minimetadataVersion: string): Promise<BalanceModule[]> => {
  const release = MINI_METADATA_BUILDERS[minimetadataVersion]
  if (!release) throw new Error(`Add mini-metadata ${minimetadataVersion} to MINI_METADATA_BUILDERS in versions.ts`)

  const balances = await import(`balances-${release}`)
  if (balances.MINIMETADATA_VERSION !== minimetadataVersion)
    throw new Error(
      `@talismn/balances ${release} builds mini-metadata ${balances.MINIMETADATA_VERSION}, not ${minimetadataVersion}`,
    )

  return balances.BALANCE_MODULES.filter((module: BalanceModule) => module.platform === 'polkadot')
}
