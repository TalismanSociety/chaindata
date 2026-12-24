import isEqual from 'lodash/isEqual'
import keyBy from 'lodash/keyBy'

import type { ChaindataRecord } from './chaindataFile'

/**
 * Keeps the mini-metadata that a release can use: built for its `MINIMETADATA_VERSION`, from the runtime the network
 * runs now. Wallets build what is missing from the chain, which costs them a large download and seconds of processing
 * per network.
 *
 * When several candidates have the same id, the last one is kept.
 */
export const selectMiniMetadatas = (
  candidates: ChaindataRecord[],
  networks: ChaindataRecord[],
  minimetadataVersion: string,
): ChaindataRecord[] => {
  const networksById = keyBy(networks, (network) => network.id)

  const selected = candidates.filter(
    ({ chainId, specVersion, version }) =>
      version === minimetadataVersion && networksById[chainId]?.specVersion === specVersion,
  )

  return Object.values(keyBy(selected, (miniMetadata) => miniMetadata.id)).sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * Drops the mini-metadata of networks whose `balancesConfig` has changed since it was built. Its id stays the same, so
 * a wallet couldn't tell that it is outdated.
 *
 * @param builtFrom the networks as they were when the mini-metadata was built
 * @param networks the networks as they are now
 */
export const dropOutdatedConfigs = (
  miniMetadatas: ChaindataRecord[],
  builtFrom: ChaindataRecord[],
  networks: ChaindataRecord[],
): ChaindataRecord[] => {
  const builtFromById = keyBy(builtFrom, (network) => network.id)
  const networksById = keyBy(networks, (network) => network.id)

  return miniMetadatas.filter(({ chainId }) =>
    isEqual(builtFromById[chainId]?.balancesConfig, networksById[chainId]?.balancesConfig),
  )
}
