import assert from 'node:assert/strict'
import { it } from 'node:test'

import { getMissing, getReusable } from './fetchOlderMiniMetadatas'

it('builds mini-metadata again when the runtime or the balancesConfig of the network changes', () => {
  const miniMetadatas = [{ id: 'a', source: 'substrate-tokens', chainId: 'acala', specVersion: 2, version: 'v15' }]
  const config = (palletId: string) => ({ 'substrate-tokens': { palletId } })
  const cached = { id: 'acala', specVersion: 2, balancesConfig: config('Tokens'), miniMetadatas }

  assert.deepEqual(getReusable(cached, 2, config('Tokens')), miniMetadatas)
  assert.deepEqual(getReusable(cached, 3, config('Tokens')), [])
  assert.deepEqual(getReusable(cached, 2, config('OrmlTokens')), [])
  assert.deepEqual(getReusable(cached, 2, undefined), [])
})

it('builds a version again when one of its modules has no mini-metadata', () => {
  const miniMetadata = (version: string, source: string) => ({
    id: '',
    source,
    chainId: 'acala',
    specVersion: 2,
    version,
  })
  const modules = [{ type: 'substrate-native' }, { type: 'substrate-tokens' }]

  const missing = getMissing(
    [
      miniMetadata('v14', 'substrate-native'),
      miniMetadata('v14', 'substrate-tokens'),
      miniMetadata('v15', 'substrate-native'),
    ],
    [
      { version: 'v14', modules },
      { version: 'v15', modules },
    ],
  )
  assert.deepEqual(
    missing.map(({ version }) => version),
    ['v15'],
  )
})
