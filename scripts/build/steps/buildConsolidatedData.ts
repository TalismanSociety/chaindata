import { existsSync } from 'node:fs'

import {
  AnyMiniMetadataSchema,
  ChaindataFileSchema,
  isNativeToken,
  MINIMETADATA_VERSION,
  type Network,
  NetworkSchema,
  type Token,
  TokenSchema,
} from '@talismn/chaindata-provider'
import keyBy from 'lodash/keyBy'
import { z } from 'zod/v4'

import {
  CURRENT_VERSION,
  FILE_NETWORKS_METADATA_EXTRACTS_POLKADOT,
  FILE_OUTPUT_CHAINDATA,
  FILE_OUTPUT_CHAINDATA_MINIFIED,
  FILE_OUTPUT_MINI_METADATAS,
  FILE_OUTPUT_NETWORKS_ALL,
  FILE_OUTPUT_NETWORKS_ETHEREUM,
  FILE_OUTPUT_NETWORKS_POLKADOT,
  FILE_OUTPUT_NETWORKS_SOLANA,
  FILE_OUTPUT_TOKENS_ALL,
  FILE_OUTPUT_TOKENS_ETHEREUM,
  FILE_OUTPUT_TOKENS_POLKADOT,
  FILE_OUTPUT_TOKENS_SOLANA,
} from '../../shared/constants'
import { parseJsonFile } from '../../shared/parseFile'
import { DotNetworkMetadataExtractsFileSchema } from '../../shared/schemas/DotNetworkMetadataExtract'
import { writeJsonFile } from '../../shared/writeFile'
import { assertAccepted, assertNotEmpty } from '../versions/assertAccepted'
import { type ChaindataFile, getChaindataFilePaths } from '../versions/chaindataFile'
import { getMiniMetadataVersion, loadReaders } from '../versions/readers'
import { dropOutdatedConfigs, selectMiniMetadatas } from '../versions/selectMiniMetadatas'
import { VERSIONS } from '../versions/versions'

const MiniMetadatasFileSchema = z.array(AnyMiniMetadataSchema)

/** The last published file: of the current folder or, on the first build of a new folder, of the one before it. */
const getPreviousChaindata = () => {
  const version = [CURRENT_VERSION, CURRENT_VERSION - 1].find((v) => existsSync(getChaindataFilePaths(v).formatted))
  if (!version) throw new Error(`Neither v${CURRENT_VERSION} nor the version before it has a published file`)

  return parseJsonFile<ChaindataFile>(getChaindataFilePaths(version).formatted)
}

const getCurrentReaders = () => {
  const version = VERSIONS[CURRENT_VERSION]
  if (!version) throw new Error(`Add v${CURRENT_VERSION} to versions.ts. VERSIONS.md explains how to cut a new folder`)

  const { readers = [], firstRelease } = version
  if (!readers.length && Object.keys(firstRelease).length)
    throw new Error(`v${CURRENT_VERSION} has a firstRelease in versions.ts but no readers`)

  return loadReaders(readers)
}

export const buildConsolidatedData = async () => {
  const ethTokens = parseJsonFile<Token[]>(FILE_OUTPUT_TOKENS_ETHEREUM)
  const dotTokens = parseJsonFile<Token[]>(FILE_OUTPUT_TOKENS_POLKADOT)
  const solTokens = parseJsonFile<Token[]>(FILE_OUTPUT_TOKENS_SOLANA)
  const allTokens = [...ethTokens, ...dotTokens, ...solTokens]

  const ethNetworks = parseJsonFile<Network[]>(FILE_OUTPUT_NETWORKS_ETHEREUM)
  const dotNetworks = parseJsonFile<Network[]>(FILE_OUTPUT_NETWORKS_POLKADOT)
  const solNetworks = parseJsonFile<Network[]>(FILE_OUTPUT_NETWORKS_SOLANA)
  const allNetworks = [...ethNetworks, ...dotNetworks, ...solNetworks]

  const testnetNetworks = allNetworks.filter((network) => network.isTestnet)
  const testnetNetworkIds = new Set(testnetNetworks.map((network) => network.id))

  for (const network of testnetNetworks) delete network.nativeCurrency.coingeckoId
  for (const token of allTokens) {
    if (testnetNetworkIds.has(token.networkId)) delete token.coingeckoId
  }

  await writeJsonFile(FILE_OUTPUT_TOKENS_ALL, allTokens, { schema: z.array(TokenSchema) })
  await writeJsonFile(FILE_OUTPUT_NETWORKS_ALL, allNetworks, { schema: z.array(NetworkSchema) })

  const networksById = keyBy(allNetworks, (n) => n.id)
  const tokensById = keyBy(allTokens, (t) => t.id)

  const allMiniMetadatas = parseJsonFile(FILE_OUTPUT_MINI_METADATAS, MiniMetadatasFileSchema)

  const networks = allNetworks.filter((n) => {
    const nativeToken = tokensById[n.nativeTokenId]
    if (!nativeToken) {
      console.warn(`Ignoring network ${n.id}: no native token ${n.nativeTokenId} found`)
      return false
    }
    return true
  })

  const tokens = allTokens.filter((token) => {
    const network = networksById[token.networkId]
    if (!network) {
      console.warn(`Ignoring token ${token.id}: no network ${token.networkId} found`)
      return false
    }
    return true
  })

  const miniMetadatas = allMiniMetadatas.filter((m) => {
    const network = networksById[m.chainId]
    if (!network) {
      // this is becoming very verbose, disable for now
      // console.warn(`Ignoring miniMetadata ${m.id}: no network ${m.chainId} found`)
      return false
    }
    return true
  })

  // for native tokens without logo, use network logo if available
  for (const token of tokens.filter((t) => isNativeToken(t) && !t.logo)) {
    const network = networksById[token.networkId]
    if (network) token.logo = network.logo
  }

  const previous = getPreviousChaindata()
  const extracts = parseJsonFile(FILE_NETWORKS_METADATA_EXTRACTS_POLKADOT, DotNetworkMetadataExtractsFileSchema)
  const candidates = [
    ...dropOutdatedConfigs(previous.miniMetadatas, previous.networks, networks),
    ...dropOutdatedConfigs(miniMetadatas, extracts, networks),
  ]
  const readers = await getCurrentReaders()
  const minimetadataVersion = getMiniMetadataVersion([{ version: '(installed)', MINIMETADATA_VERSION }, ...readers])

  const chaindata = {
    networks,
    tokens,
    miniMetadatas: selectMiniMetadatas(candidates, networks, minimetadataVersion),
  }

  assertNotEmpty(chaindata)
  await assertAccepted(chaindata, readers).catch((cause) => {
    throw new Error(`Releases that read v${CURRENT_VERSION} can't read the new data. It needs a new folder`, { cause })
  })

  await writeJsonFile(FILE_OUTPUT_CHAINDATA, chaindata, { schema: ChaindataFileSchema })
  await writeJsonFile(FILE_OUTPUT_CHAINDATA_MINIFIED, chaindata, { schema: ChaindataFileSchema, format: false })
}
