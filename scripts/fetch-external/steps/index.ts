import { checkEthereumRpcs } from './checkEthereumRpcs'
import { checkPolkadotRpcs } from './checkPolkadotRpcs'
import { checkSolanaRpcs } from './checkSolanaRpcs'
import { fetchCoingeckoTokenNames } from './fetchCoingeckoTokenNames'
import { fetchCoingeckoTokensLogos } from './fetchCoingeckoTokensLogos'
import { fetchDotNetworksMetadataExtracts } from './fetchDotNetworksMetadataExtracts'
import { fetchDotNetworksSpecs } from './fetchDotNetworksSpecs'
import { fetchDotTokens } from './fetchDotTokens'
import { fetchDtaoTokensLogos } from './fetchDtaoTokensLogos'
import { fetchEthTokens } from './fetchEthTokens'
import { fetchKnownEvmNetworks } from './fetchKnownEvmNetworks'
import { fetchKnownEvmNetworksCoingeckoLogos } from './fetchKnownEvmNetworksCoingeckoLogos'
import { fetchKnownEvmNetworksLogos } from './fetchKnownEvmNetworksLogos'
import { fetchKnownEvmTokens } from './fetchKnownEvmTokens'
import { fetchNovasamaMetadataPortalUrls } from './fetchNovasamaMetadataPortalUrls'
import { fetchOlderMiniMetadatas } from './fetchOlderMiniMetadatas'
import { fetchSolNetworksSpecs } from './fetchSolNetworkSpecs'
import { fetchSolTokens } from './fetchSolTokens'
import { fetchVanaVrc20Tokens } from './fetchVanaVrc20Tokens'
import { fixForeignAssets } from './fixForeignAssets'
import { validateConfigFiles } from './validateConfigFiles'

export const fetchExternalSteps: Array<() => Promise<void> | void> = [
  validateConfigFiles,
  fetchKnownEvmNetworks,
  fetchVanaVrc20Tokens,
  checkPolkadotRpcs,
  checkEthereumRpcs,
  checkSolanaRpcs,
  fetchKnownEvmNetworksCoingeckoLogos,
  fetchKnownEvmTokens,
  fetchKnownEvmNetworksLogos,
  fetchNovasamaMetadataPortalUrls,
  fetchDotNetworksSpecs,
  fetchDotNetworksMetadataExtracts,
  fetchOlderMiniMetadatas,
  fetchSolNetworksSpecs,
  fetchDotTokens,
  fetchDtaoTokensLogos,
  fetchEthTokens,
  fetchSolTokens,
  fixForeignAssets,
  fetchCoingeckoTokensLogos,
  fetchCoingeckoTokenNames,
]
