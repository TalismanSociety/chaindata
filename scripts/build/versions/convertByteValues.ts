import { subForeignAssetTokenId, subTokensTokenId } from '@talismn/chaindata-provider'

import type { ChaindataFile, ChaindataRecord } from './chaindataFile'

/**
 * `onChainId` is JSON. v12 and later write its byte values as `0x…`, the versions before write `hex:0x…`, and
 * `bin:<text>` for the code of a Stellar asset. The schemas accept both, but a release that gets the wrong one can't
 * encode the id: it finds no balance and can't transfer the token. The token id is derived from `onChainId`, so it
 * changes too.
 */
export const toPrefixedByteValues = (file: ChaindataFile): ChaindataFile => ({
  ...file,
  tokens: file.tokens.map(convertToken),
})

/** a code of letters and digits: a padded one stays hex, because `bin:` can't hold its zero bytes */
const STELLAR_CODE = /"code":"0x((?:3[0-9]|[46][1-9a-f]|[57][0-9a])+)"/gi

const TOKEN_ID_BY_TYPE: Record<string, (networkId: string, onChainId: string) => string> = {
  'substrate-tokens': subTokensTokenId,
  'substrate-foreignassets': subForeignAssetTokenId,
}

const convertToken = (token: ChaindataRecord): ChaindataRecord => {
  const getTokenId = TOKEN_ID_BY_TYPE[token.type]
  if (!getTokenId || typeof token.onChainId !== 'string') return token

  const onChainId = token.onChainId
    .replace(STELLAR_CODE, (_, hex) => `"code":"bin:${Buffer.from(hex, 'hex').toString()}"`)
    .replace(/"(?:u8a:)?(0x[0-9a-f]*)"/gi, '"hex:$1"')
  return onChainId === token.onChainId ? token : { ...token, id: getTokenId(token.networkId, onChainId), onChainId }
}
