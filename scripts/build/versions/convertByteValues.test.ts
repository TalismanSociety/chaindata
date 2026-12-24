import assert from 'node:assert/strict'
import { it } from 'node:test'

import { toPrefixedByteValues } from './convertByteValues'

const convert = (token: { networkId: string; type: string; onChainId?: string }) =>
  toPrefixedByteValues({ networks: [], tokens: [{ id: 'unchanged', ...token }], miniMetadatas: [] }).tokens[0]

// ids and values as published in v9
it('gives tokens the id and onChainId that releases before v12 know', () => {
  assert.deepEqual(
    convert({
      networkId: 'acala',
      type: 'substrate-tokens',
      onChainId: '{"type":"Erc20","value":"0xf4c723e61709d90f89939c1852f516e373d418a8"}',
    }),
    {
      id: 'acala:substrate-tokens:N4IgLgngDgpiBcICiAnAxgJgAwgDQgDcBDAGwFc5EALGAD3i1oDMAWNAdgwGYYA2ARnZYAnABNhWJgA5hwrsLT8pAVgxNl-XjC7suolkqJSQAXyA',
      networkId: 'acala',
      type: 'substrate-tokens',
      onChainId: '{"type":"Erc20","value":"hex:0xf4c723e61709d90f89939c1852f516e373d418a8"}',
    },
  )

  assert.deepEqual(
    convert({
      networkId: 'pendulum',
      type: 'substrate-tokens',
      onChainId:
        '{"type":"Stellar","value":{"type":"AlphaNum4","value":{"code":"0x545a53","issuer":"0x34c94b2a4ba9e8b57b22547dcbb30f443c4cb02da3829a89aa1bd4780e4466ba"}}}',
    }),
    {
      id: 'pendulum:substrate-tokens:N4IgLgngDgpiBcIDKYYBs0EMBOIA0IAbpmgK5zyiSwIgCCaUAFpgHKkC2ALPkSeQlABjAPYATCiABGASwB28ACoAtJLxkBnDeVyImMAB7wADAYDMXIQE4uUgEyZbmKzAAcUgKwB2e3Y9cvMSEpKTNjADMuLjMhSyljOzFMM1c7K0xXdMwARikxANdjGCiANhKpTBAAXxqgA',
      networkId: 'pendulum',
      type: 'substrate-tokens',
      onChainId:
        '{"type":"Stellar","value":{"type":"AlphaNum4","value":{"code":"bin:TZS","issuer":"hex:0x34c94b2a4ba9e8b57b22547dcbb30f443c4cb02da3829a89aa1bd4780e4466ba"}}}',
    },
  )
})

it('keeps the zero bytes of a padded Stellar code as hex', () => {
  const token = convert({
    networkId: 'pendulum',
    type: 'substrate-tokens',
    onChainId: '{"code":"0x545a5300","issuer":"0x34"}',
  })
  assert.equal(token?.onChainId, '{"code":"hex:0x545a5300","issuer":"hex:0x34"}')
})

it('leaves tokens without byte values alone', () => {
  const erc20 = { networkId: '1', type: 'evm-erc20' }
  const number = { networkId: 'acala', type: 'substrate-tokens', onChainId: '{"type":"LiquidCrowdloan","value":13}' }

  assert.deepEqual(convert(erc20), { id: 'unchanged', ...erc20 })
  assert.deepEqual(convert(number), { id: 'unchanged', ...number })
})
