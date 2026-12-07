import { DotNetworkSchema, parseTokenId, type Token, type TokenId, TokenSchema } from '@talismn/chaindata-provider'
import { z } from 'zod/v4'

import { checkDuplicates } from '../../shared/checkDuplicates'
import {
  FILE_DOT_TOKENS_PREBUILD,
  FILE_INPUT_NETWORKS_POLKADOT,
  FILE_OUTPUT_NETWORKS_POLKADOT,
  FILE_OUTPUT_TOKENS_POLKADOT,
} from '../../shared/constants'
import { getTokenLogoUrl } from '../../shared/getLogoUrl'
import { parseJsonFile, parseYamlFile } from '../../shared/parseFile'
import { type DotNetworkConfig, DotNetworksConfigFileSchema } from '../../shared/schemas'
import { DotTokensPreBuildFileSchema } from '../../shared/schemas/DotTokensPreBuild'
import { writeJsonFile } from '../../shared/writeFile'

export const buildPolkadotTokens = async () => {
  const dotTokensCache = parseJsonFile(FILE_DOT_TOKENS_PREBUILD, DotTokensPreBuildFileSchema)
  const dotNetworksConfig = parseYamlFile(FILE_INPUT_NETWORKS_POLKADOT, DotNetworksConfigFileSchema)
  const dotNetworks = parseJsonFile(FILE_OUTPUT_NETWORKS_POLKADOT, z.array(DotNetworkSchema))

  const dotTokens: Token[] = dotNetworks
    .flatMap((network) => dotTokensCache.filter((t) => t.networkId === network.id))
    .map((token) =>
      // gamma credits are γSN<netuid>, "SN<netuid> <subnet> Credits", whatever the balances library names them
      token.type === 'substrate-gamma'
        ? {
            ...token,
            symbol: `γSN${token.netuid}`,
            name: [`SN${token.netuid}`, token.subnetName, 'Credits'].filter(Boolean).join(' '),
          }
        : token,
    )
    .map((token) => {
      const networkConfig = dotNetworksConfig.find((n) => n.id === token.networkId)
      if (!networkConfig) return token
      const tokenConfig = findTokenConfigByTokenId(token.id, networkConfig)
      if (!tokenConfig) return token

      return Object.assign({}, token, { isDefault: true }, tokenConfig)
    })
    .map((token) => {
      // fix logo
      return { ...token, logo: getTokenLogoUrl(token.logo, token.coingeckoId, token.symbol) }
    })
    .map((token) => {
      // force a default logo for subnet tokens that dont have a logo from coingecko
      return !token.logo && (token.type === 'substrate-dtao' || token.type === 'substrate-gamma')
        ? {
            ...token,
            logo: getTokenLogoUrl('./assets/tokens/dtao.svg', token.coingeckoId, token.symbol),
          }
        : token
    })
    .sort((t1, t2) => t1.id.localeCompare(t2.id))

  checkDuplicates(dotTokens)

  await writeJsonFile(FILE_OUTPUT_TOKENS_POLKADOT, dotTokens, {
    schema: z.array(TokenSchema),
  })
}

const findTokenConfigByTokenId = (tokenId: TokenId, network: DotNetworkConfig) => {
  const parsed = parseTokenId(tokenId)
  switch (parsed.type) {
    case 'substrate-native':
      return network.nativeCurrency
    case 'substrate-assets':
      return network.tokens?.['substrate-assets']?.find((t) => t.assetId === parsed.assetId)
    case 'substrate-psp22':
      return network.tokens?.['substrate-psp22']?.find((t) => t.contractAddress === parsed.contractAddress)
    case 'substrate-tokens':
      return network.tokens?.['substrate-tokens']?.find((t) => t.onChainId === parsed.onChainId)
    case 'substrate-foreignassets':
      return network.tokens?.['substrate-foreignassets']?.find((t) => t.onChainId === parsed.onChainId)
    case 'substrate-hydration':
      return network.tokens?.['substrate-hydration']?.find((t) => t.onChainId === parsed.onChainId)
    case 'substrate-dtao':
      // TODO remove any on next dep update
      return network.tokens?.['substrate-dtao']?.find((t) => t.netuid === parsed.netuid)
    case 'substrate-gamma':
      return network.tokens?.['substrate-gamma']?.find((t) => t.netuid === parsed.netuid)
    default:
      throw new Error(`Unknown token type: ${parsed.type} for tokenId: ${tokenId}`)
  }
}
