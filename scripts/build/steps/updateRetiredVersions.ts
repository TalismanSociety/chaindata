import { copyFileSync, existsSync } from 'node:fs'

import type { Network } from '@talismn/chaindata-provider'
import isEqual from 'lodash/isEqual'

import { CURRENT_VERSION, FILE_OUTPUT_CHAINDATA } from '../../shared/constants'
import { parseJsonFile } from '../../shared/parseFile'
import { writeJsonFile } from '../../shared/writeFile'
import { type ChaindataFile, getChaindataFilePaths } from '../versions/chaindataFile'
import { VERSIONS } from '../versions/versions'

/**
 * Updates the RPCs of the retired versions, and removes the networks that no longer exist. The rest of
 * the file stays as it was when the version was retired, which is what `chaindata.backup.json` holds.
 */
export const updateRetiredVersions = async () => {
  const current = parseJsonFile<{ networks: Network[] }>(FILE_OUTPUT_CHAINDATA)
  const rpcsByNetworkId = new Map(current.networks.map((network) => [network.id, network.rpcs]))

  for (const [key, { retired }] of Object.entries(VERSIONS)) {
    const version = Number(key)
    if (!retired || version >= CURRENT_VERSION) continue

    const paths = getChaindataFilePaths(version)
    if (!existsSync(paths.backup)) copyFileSync(paths.formatted, paths.backup)
    const data = parseJsonFile<ChaindataFile>(paths.backup)

    let rpcsUpdated = 0
    const networks = data.networks.filter((network) => {
      const rpcs = rpcsByNetworkId.get(network.id)
      if (!rpcs) return false
      if (!isEqual(network.rpcs, rpcs)) rpcsUpdated++
      network.rpcs = rpcs
      return true
    })

    const networkIds = new Set(networks.map((network) => network.id))
    const tokens = data.tokens.filter((token) => networkIds.has(token.networkId))
    const miniMetadatas = data.miniMetadatas.filter((m) => networkIds.has(m.chainId))

    console.log(
      `v${version} (retired): rpcs updated for ${rpcsUpdated} networks, removed ${data.networks.length - networks.length} networks, ${data.tokens.length - tokens.length} tokens, ${data.miniMetadatas.length - miniMetadatas.length} miniMetadatas`,
    )

    const updated = { ...data, networks, tokens, miniMetadatas }
    await writeJsonFile(paths.formatted, updated)
    await writeJsonFile(paths.minified, updated, { format: false })
  }
}
