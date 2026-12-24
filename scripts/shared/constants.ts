import 'dotenv/config'

import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { DEFAULT_CHAINDATA_URL } from '@talismn/chaindata-provider'

export const GITHUB_TOKEN = process.env.GITHUB_TOKEN ?? ''
export const GITHUB_CDN = 'https://raw.githubusercontent.com'
export const GITHUB_ORG = 'TalismanSociety'
export const GITHUB_REPO = 'chaindata'

// yup, it was that easy :)
export const GITHUB_BRANCH = execSync('git rev-parse --abbrev-ref HEAD').toString().trim()

export const DIR_ASSETS_CHAINS = 'assets/chains'
export const DIR_ASSETS_TOKENS = 'assets/tokens'
export const DIR_ASSETS_TOKENS_DTAO = 'assets/tokens/dtao'
export const DIR_ASSETS_BITTENSOR_HOTKEYS = 'assets/bittensor/hotkeys'

/** Number of the `pub/vN` folder that the installed `@talismn/chaindata-provider` reads */
export const CURRENT_VERSION = Number(DEFAULT_CHAINDATA_URL.match(/\/pub\/v(\d+)\//)?.[1])
if (!CURRENT_VERSION) throw new Error(`No pub folder in DEFAULT_CHAINDATA_URL: ${DEFAULT_CHAINDATA_URL}`)

export const DIR_OUTPUT = `pub/v${CURRENT_VERSION}`

export const NOVASAMA_METADATA_PORTAL_CONFIG =
  'https://raw.githubusercontent.com/novasamatech/metadata-portal/master/config.toml'

export const CHAINLIST_API_URL = 'https://chainlist.org/rpcs.json'

export const FILE_INPUT_NETWORKS_SOLANA = 'data/networks-solana.yaml'
export const FILE_INPUT_NETWORKS_POLKADOT = 'data/networks-polkadot.yaml'
export const FILE_INPUT_NETWORKS_ETHEREUM = 'data/networks-ethereum.yaml'
export const FILE_INPUT_COINGECKO_OVERRIDES = 'data/coingecko-overrides.yaml'

export const FILE_OUTPUT_TOKENS_POLKADOT = `${DIR_OUTPUT}/tokens-polkadot.json`
export const FILE_OUTPUT_TOKENS_ETHEREUM = `${DIR_OUTPUT}/tokens-ethereum.json`
export const FILE_OUTPUT_TOKENS_SOLANA = `${DIR_OUTPUT}/tokens-solana.json`
export const FILE_OUTPUT_TOKENS_ALL = `${DIR_OUTPUT}/tokens.json`
export const FILE_OUTPUT_NETWORKS_POLKADOT = `${DIR_OUTPUT}/networks-polkadot.json`
export const FILE_OUTPUT_NETWORKS_SOLANA = `${DIR_OUTPUT}/networks-solana.json`
export const FILE_OUTPUT_NETWORKS_ETHEREUM = `${DIR_OUTPUT}/networks-ethereum.json`
export const FILE_OUTPUT_NETWORKS_ALL = `${DIR_OUTPUT}/networks.json`
export const FILE_OUTPUT_MINI_METADATAS = `${DIR_OUTPUT}/mini-metadatas.json`
export const FILE_OUTPUT_CHAINDATA = `${DIR_OUTPUT}/chaindata.json`
export const FILE_OUTPUT_CHAINDATA_MINIFIED = `${DIR_OUTPUT}/chaindata.min.json`

export const FILE_RPC_HEALTH_POLKADOT = 'data/generated/rpc-health-polkadot.json'
export const FILE_RPC_HEALTH_ETHEREUM = 'data/generated/rpc-health-ethereum.json'
export const FILE_RPC_HEALTH_SOLANA = 'data/generated/rpc-health-solana.json'
export const FILE_NETWORKS_SPECS_POLKADOT = 'data/cache/polkadot-network-specs.json'
export const FILE_NETWORKS_SPECS_SOLANA = 'data/cache/solana-network-specs.json'
export const FILE_NETWORKS_METADATA_EXTRACTS_POLKADOT = 'data/cache/polkadot-metadata-extracts.json'
export const FILE_POLKADOT_OLDER_MINI_METADATAS = 'data/cache/polkadot-older-mini-metadatas.json'
export const FILE_NOVASAMA_METADATA_PORTAL_URLS = 'data/cache/novasama-metadata-portal-urls.json'
export const FILE_KNOWN_EVM_NETWORKS = 'data/generated/known-evm-networks.json'
export const FILE_KNOWN_EVM_NETWORKS_ICONS_CACHE = 'data/cache/known-evm-networks-icons-cache.json'
export const FILE_DTAO_TOKEN_LOGOS_CACHE = 'data/cache/dtao-token-logos-cache.json'
export const FILE_TAO_HOTKEY_LOGOS = `${DIR_ASSETS_BITTENSOR_HOTKEYS}/logos.json`
export const FILE_DOT_TOKENS_PREBUILD = 'data/cache/polkadot-tokens-prebuild.json'
export const FILE_ETH_TOKENS_PREBUILD = 'data/cache/ethereum-tokens-prebuild.json'
export const FILE_SOL_TOKENS_PREBUILD = 'data/cache/solana-tokens-prebuild.json'

export const FILE_MODULE_CACHE_EVM_ERC20 = 'data/cache/module-cache-evm-erc20.json'
export const FILE_MODULE_CACHE_EVM_UNISWAPV2 = 'data/cache/module-cache-evm-uniswapv2.json'
export const FILE_MODULE_CACHE_SOL_SPL = 'data/cache/module-cache-sol-spl.json'
export const FILE_MODULE_CACHE_SOL_TOKEN2022 = 'data/cache/module-cache-sol-token2022.json'
export const FILE_SOL_MINT_PROGRAM_OWNERS_CACHE = 'data/cache/solana-mint-program-owners.json'
export const FILE_SOL_TOKEN2022_NON_TRANSFERABLE_CACHE = 'data/cache/solana-token2022-non-transferable.json'

export const PROCESS_CONCURRENCY = 15
export const RPC_REQUEST_TIMEOUT = 20_000 // 20_000 ms = 20 seconds

const coingeckoApiUrlString = process.env.COINGECKO_API_URL // can be an empty string, if .env key is set but value is not set
export const COINGECKO_API_URL =
  coingeckoApiUrlString && coingeckoApiUrlString.length > 0 ? coingeckoApiUrlString : 'http://api.coingecko.com'
export const COINGECKO_API_KEY_NAME = process.env.COINGECKO_API_KEY_NAME
export const COINGECKO_API_KEY_VALUE = process.env.COINGECKO_API_KEY_VALUE
export const COINGECKO_LOGO_DOWNLOAD_LIMIT = process.env.COINGECKO_LOGO_DOWNLOAD_LIMIT
  ? Number(process.env.COINGECKO_LOGO_DOWNLOAD_LIMIT)
  : 100

export const PRETTIER_CONFIG = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), {
    encoding: 'utf8',
  }),
).prettier
