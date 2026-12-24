import assert from 'node:assert/strict'
import { it } from 'node:test'

import { dropOutdatedConfigs, selectMiniMetadatas } from './selectMiniMetadatas'

it('keeps mini-metadata of the given version that matches the runtime of their network', () => {
  const miniMetadata = (id: string, fields = {}) => ({
    id,
    chainId: 'polkadot',
    specVersion: 2,
    version: 'v15',
    ...fields,
  })

  const selected = selectMiniMetadatas(
    [
      miniMetadata('b'),
      miniMetadata('b'),
      miniMetadata('a'),
      miniMetadata('other-version', { version: 'v16' }),
      miniMetadata('old-runtime', { specVersion: 1 }),
      miniMetadata('removed-network', { chainId: 'kusama' }),
    ],
    [{ id: 'polkadot', specVersion: 2 }],
    'v15',
  )

  assert.deepEqual(selected, [miniMetadata('a'), miniMetadata('b')])
})

it('drops mini-metadata that was built from another balancesConfig', () => {
  const network = (id: string, palletId?: string) => ({
    id,
    ...(palletId ? { balancesConfig: { 'substrate-tokens': { palletId } } } : {}),
  })
  const kept = dropOutdatedConfigs(
    ['same', 'none', 'changed', 'added', 'removed'].map((chainId) => ({ chainId })),
    [
      network('same', 'Tokens'),
      network('none'),
      network('changed', 'Tokens'),
      network('added'),
      network('removed', 'A'),
    ],
    [
      network('same', 'Tokens'),
      network('none'),
      network('changed', 'Other'),
      network('added', 'A'),
      network('removed'),
    ],
  )

  assert.deepEqual(
    kept.map(({ chainId }) => chainId),
    ['same', 'none'],
  )
})
