import { PromisePool } from '@supercharge/promise-pool'
import chunk from 'lodash/chunk'
import isEqual from 'lodash/isEqual'
import keyBy from 'lodash/keyBy'
import sortBy from 'lodash/sortBy'

import { getOlderMiniMetadataVersions, loadMiniMetadataBuilder } from '../../build/versions/miniMetadataBuilders'
import { connectFastestWithMetadata } from '../../shared/connectFastestWithMetadata'
import {
  FILE_INPUT_NETWORKS_POLKADOT,
  FILE_NETWORKS_SPECS_POLKADOT,
  FILE_POLKADOT_OLDER_MINI_METADATAS,
} from '../../shared/constants'
import { parseJsonFile, parseYamlFile } from '../../shared/parseFile'
import { getRpcsByStatus } from '../../shared/rpcHealth'
import { type DotNetworkConfig, DotNetworkSpecsFileSchema, DotNetworksConfigFileSchema } from '../../shared/schemas'
import {
  type NetworkOlderMiniMetadatas,
  type OlderMiniMetadata,
  OlderMiniMetadatasFileSchema,
} from '../../shared/schemas/OlderMiniMetadatas'
import { withTimeout } from '../../shared/withTimeout'
import { writeJsonFile } from '../../shared/writeFile'

type MiniMetadataBuilder = { version: string; modules: Awaited<ReturnType<typeof loadMiniMetadataBuilder>> }

/**
 * A new older version needs a download and 1 to 2 seconds of processing for every network. The workflow loses
 * everything it fetched if it runs into its 15 minute timeout, so what doesn't fit is left for the next runs.
 */
const MAX_DURATION = 5 * 60_000
const BATCH_SIZE = 4

/**
 * Builds the mini-metadata of the older releases that chaindata still supports, with the `@talismn/balances` versions
 * listed in MINI_METADATA_BUILDERS. fetchDotNetworksMetadataExtracts builds the ones of the installed version.
 *
 * All of them are built from one download of the network's metadata, and only when one is missing: after a runtime
 * upgrade, a change of the network's balancesConfig, or when a version becomes an older one or gets another builder.
 */
export const fetchOlderMiniMetadatas = async () => {
  const deadline = Date.now() + MAX_DURATION
  const networks = parseYamlFile(FILE_INPUT_NETWORKS_POLKADOT, DotNetworksConfigFileSchema)
  const specsById = keyBy(parseJsonFile(FILE_NETWORKS_SPECS_POLKADOT, DotNetworkSpecsFileSchema), 'id')
  const cachedById = keyBy(parseJsonFile(FILE_POLKADOT_OLDER_MINI_METADATAS, OlderMiniMetadatasFileSchema), 'id')
  const versions = await getOlderMiniMetadataVersions()

  const builders: MiniMetadataBuilder[] = []
  for (const version of versions) builders.push({ version, modules: await loadMiniMetadataBuilder(version) })

  const toUpdate = networks.flatMap((network) => {
    const rpcs = getRpcsByStatus(network.id, 'polkadot', 'OK')
    const specVersion = specsById[network.id]?.runtimeVersion.specVersion
    if (!rpcs.length || specVersion === undefined) return []

    const reusable = getReusable(cachedById[network.id], specVersion, network.balancesConfig)
    const missing = getMissing(reusable, builders)
    return missing.length ? [{ network, rpcs, specVersion, reusable, missing }] : []
  })

  const updated: NetworkOlderMiniMetadatas[] = []
  let processed = 0
  for (const batch of chunk(toUpdate, BATCH_SIZE)) {
    if (Date.now() > deadline) break
    processed += batch.length

    // no builds during the downloads: they block the process for seconds, which would make the downloads time out
    const { results: downloaded, errors } = await PromisePool.withConcurrency(BATCH_SIZE)
      .for(batch)
      .process(async (update) => {
        return { ...update, metadataRpc: await withTimeout(() => downloadMetadata(update.rpcs), 30_000) }
      })
    for (const error of errors)
      console.warn(`Failed to download the metadata of ${error.item.network.id}: ${error.message}`)

    for (const { network, specVersion, reusable, missing, metadataRpc } of downloaded) {
      let miniMetadatas = reusable
      for (const { version, modules } of missing) {
        try {
          const built = await buildMiniMetadatas(modules, network, specVersion, metadataRpc)
          miniMetadatas = [...miniMetadatas.filter((m) => m.version !== version), ...built]
        } catch (cause) {
          console.warn(`Failed to build mini-metadata ${version} of ${network.id}: ${cause}`)
        }
      }
      updated.push({ id: network.id, specVersion, balancesConfig: network.balancesConfig, miniMetadatas })
    }
  }
  console.log(
    'fetchOlderMiniMetadatas processed %s networks (left for the next run:%s downloads failed:%s)',
    processed,
    toUpdate.length - processed,
    processed - updated.length,
  )

  const updatedById = keyBy(updated, 'id')
  const data = networks
    .flatMap(({ id }) => updatedById[id] ?? cachedById[id] ?? [])
    .map((entry) => ({
      ...entry,
      miniMetadatas: sortBy(
        entry.miniMetadatas.filter((m) => versions.includes(m.version)),
        ['version', 'source'],
      ),
    }))
    .sort((a, b) => a.id.localeCompare(b.id))

  await writeJsonFile(FILE_POLKADOT_OLDER_MINI_METADATAS, data, { schema: OlderMiniMetadatasFileSchema })
}

/** The cached mini-metadata, unless the network has another runtime or balancesConfig than it was built from */
export const getReusable = (
  cached: NetworkOlderMiniMetadatas | undefined,
  specVersion: number,
  balancesConfig: DotNetworkConfig['balancesConfig'],
) => (cached?.specVersion === specVersion && isEqual(cached.balancesConfig, balancesConfig) ? cached.miniMetadatas : [])

/** The builders with a module that has no mini-metadata yet. Wallets ignore a version that isn't complete. */
export const getMissing = <Builder extends { version: string; modules: { type: string }[] }>(
  miniMetadatas: OlderMiniMetadata[],
  builders: Builder[],
) =>
  builders.filter(({ version, modules }) =>
    modules.some(({ type }) => !miniMetadatas.some((m) => m.version === version && m.source === type)),
  )

const buildMiniMetadatas = async (
  modules: MiniMetadataBuilder['modules'],
  network: DotNetworkConfig,
  specVersion: number,
  metadataRpc: `0x${string}`,
) => {
  const miniMetadatas: OlderMiniMetadata[] = []
  for (const { type, getMiniMetadata } of modules) {
    const config = network.balancesConfig?.[type as keyof DotNetworkConfig['balancesConfig']]
    miniMetadatas.push(await getMiniMetadata({ networkId: network.id, specVersion, metadataRpc, config }))
  }
  return miniMetadatas
}

const downloadMetadata = async (rpcs: string[]) => {
  const { client, metadataRpc } = await connectFastestWithMetadata(rpcs)
  client.destroy()
  return metadataRpc
}
