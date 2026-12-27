import { PromisePool } from '@supercharge/promise-pool'
import TOML from 'toml'

import {
  FILE_INPUT_NETWORKS_POLKADOT,
  FILE_NOVASAMA_METADATA_PORTAL_URLS,
  NOVASAMA_METADATA_PORTAL_CONFIG,
} from '../../shared/constants'
import { parseYamlFile } from '../../shared/parseFile'
import { DotNetworksConfigFileSchema } from '../../shared/schemas'
import { writeJsonFile } from '../../shared/writeFile'

const novasamaNameToTalismanChainId: Record<string, string | undefined> = {
  acala: 'acala',
  ajuna: 'ajuna',
  'aleph-node': 'aleph-zero',
  altair: 'altair',
  amplitude: 'amplitude',
  appchain: 'myriad',
  astar: 'astar',
  bajun: 'bajun',
  basilisk: 'basilisk',
  bifrost: 'bifrost-kusama',
  bifrost_polkadot: 'bifrost-polkadot',
  'bridge-hub-kusama': 'kusama-bridge-hub',
  'bridge-hub-polkadot': 'polkadot-bridge-hub',
  calamari: 'calamari',
  centrifuge: 'centrifuge-polkadot',
  'clover-mainnet': 'clover',
  collectives: 'polkadot-collectives',
  composable: 'composable-finance',
  'coretime-kusama': 'kusama-coretime',
  creditcoin3: 'creditcoin',
  'creditcoin-node': 'credit-classic',
  crab2: 'crab',
  'crust-collator': 'shadow-kusama',
  darwinia2: 'darwinia',
  'dock-pos-main-runtime': 'dock-pos-mainnet',
  edgeware: 'edgeware',
  'encointer-parachain': 'encointer',
  enjin: 'enjin-relay',
  'ewx-parachain': 'ewx',
  frequency: 'frequency',
  heiko: 'heiko-kusama',
  hydradx: 'hydradx',
  imbue: 'imbue',
  'integritee-parachain': 'integritee-kusama',
  'interlay-parachain': 'interlay',
  invarch: 'invarch',
  ipci: 'ipci',
  'jamton-runtime': 'jamton',
  'joystream-node': 'joystream',
  'kabocha-parachain': 'kabocha',
  karura: 'karura',
  khala: 'khala',
  'kilt-spiritnet': 'kilt-spiritnet',
  'kintsugi-parachain': 'kintsugi',
  'litentry-parachain': 'litentry',
  'litmus-parachain': 'litmus',
  mainnet: 'ternoa',
  'mangata-parachain': 'mangata',
  manta: 'manta',
  'matrix-enjin': 'enjin-matrixchain',
  moonbase: 'moonbase-alpha-testnet',
  moonbeam: 'moonbeam',
  moonriver: 'moonriver',
  node: 'polkadex-standalone',
  'node-subtensor': 'bittensor',
  'nodle-para': 'nodle-polkadot',
  'origintrail-parachain': 'neuroweb-polkadot',
  parallel: 'parallel',
  paseo: 'paseo-testnet',
  'peaq-node-krest': 'krest',
  'peaq-node': 'peaq',
  pendulum: 'pendulum',
  phala: 'phala',
  picasso: 'picasso',
  'people-polkadot': 'polkadot-people',
  'people-kusama': 'kusama-people',
  'pioneer-runtime': 'bitcountry-pioneer',
  'polimec-mainnet': 'polimec',
  'polkadot-crust-parachain': 'crust-parachain',
  polymesh_mainnet: 'polymesh',
  'poscan-runtime': '3-dpass',
  quartz: 'quartz',
  robonomics: 'robonomics-kusama',
  rococo: 'rococo-testnet',
  shiden: 'shiden-kusama',
  statemine: 'kusama-asset-hub',
  statemint: 'polkadot-asset-hub',
  'subsocial-parachain': 'subsocial-polkadot',
  tinkernet_node: 'tinker',
  turing: 'turing',
  unique: 'unique',
  vara: 'vara',
  'watr-mainnet': 'watr',
  westend: 'westend-testnet',
  xxnetwork: 'xxnetwork',
  zeitgeist: 'zeitgeist',
}

type PortalChain = { name?: string; title?: string; relay_chain?: string; testnet?: boolean }

const fetchPortalChains = async (): Promise<PortalChain[]> => {
  const response = await fetch(NOVASAMA_METADATA_PORTAL_CONFIG, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  const { chains } = TOML.parse(await response.text())
  if (!Array.isArray(chains) || !chains.length) throw new Error('No chains in the config')

  return chains
}

/** Returns null if every attempt fails. */
export const tryFetchPortalChains = async (retryDelays = [3_000, 5_000, 10_000]): Promise<PortalChain[] | null> => {
  for (const delay of [...retryDelays, null]) {
    try {
      return await fetchPortalChains()
    } catch (error) {
      // fetch only says "fetch failed" for network errors, the reason is in the cause
      const reason = error instanceof Error && error.cause ? `${error} (${error.cause})` : String(error)
      const outcome = delay === null ? 'giving up' : `retrying in ${delay / 1000}s`
      console.warn(`Failed to fetch ${NOVASAMA_METADATA_PORTAL_CONFIG}: ${outcome}`, reason)
      if (delay !== null) await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }

  return null
}

export const fetchNovasamaMetadataPortalUrls = async () => {
  const dotNetworks = parseYamlFile(FILE_INPUT_NETWORKS_POLKADOT, DotNetworksConfigFileSchema)

  const chains = await tryFetchPortalChains()
  if (!chains) {
    console.warn(`Keeping the existing ${FILE_NOVASAMA_METADATA_PORTAL_URLS}`)
    return
  }

  const portalUrls = chains.flatMap((chain) => {
    const name = chain?.name?.toLowerCase() ?? ''
    const title = chain?.title
    const relayName = chain?.relay_chain
    const isTestnet = chain?.testnet === true

    let talismanId = novasamaNameToTalismanChainId[name]
    if (!talismanId && dotNetworks.some((c) => c.id === name)) talismanId = name

    if (!talismanId) {
      console.warn(`Missing novasamaNameToTalismanChainId map for '${name}'`)
      return []
    }

    const urlId = [relayName, name].filter(Boolean).join('-').toLowerCase()

    const chainspecQrUrl = `https://metadata.novasama.io/qr/${encodeURIComponent(urlId)}_specs.png`
    const latestMetadataQrUrl = `https://metadata.novasama.io/qr/${encodeURIComponent(urlId)}_metadata_latest.apng`

    return {
      id: talismanId,
      isTestnet,
      meta: {
        name,
        title,
      },
      urls: {
        chainspecQrUrl,
        latestMetadataQrUrl,
      },
    }
  })

  const validPortalUrls = (
    await PromisePool.withConcurrency(4)
      .for(portalUrls)
      .process(async (chain) => {
        const [specResp, metadataResp] = await Promise.all([
          fetch(chain.urls.chainspecQrUrl),
          fetch(chain.urls.latestMetadataQrUrl),
        ])
        if (specResp.status !== 200 || metadataResp.status !== 200) {
          console.warn(
            `${chain.id} (${chain.meta.title}) metadata urls (${chain.urls.chainspecQrUrl}), (${chain.urls.latestMetadataQrUrl}) are invalid`,
          )
          return []
        }

        return chain
      })
  ).results
    .flat()
    .sort((a, b) => a.id.localeCompare(b.id))

  await writeJsonFile(FILE_NOVASAMA_METADATA_PORTAL_URLS, validPortalUrls, { format: true })
}
