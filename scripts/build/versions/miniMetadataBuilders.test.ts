import assert from 'node:assert/strict'
import { it } from 'node:test'

import { MINIMETADATA_VERSION as builtVersion } from '@talismn/balances'
import { MINIMETADATA_VERSION as readVersion } from '@talismn/chaindata-provider'

import { getOlderMiniMetadataVersions, loadMiniMetadataBuilder } from './miniMetadataBuilders'
import { MINI_METADATA_BUILDERS } from './versions'

it('builds the mini-metadata version that the installed provider reads', () => {
  assert.equal(builtVersion, readVersion)
})

it('has a release that builds the mini-metadata of every supported version, and no others', async () => {
  const versions = await getOlderMiniMetadataVersions()
  assert.deepEqual(Object.keys(MINI_METADATA_BUILDERS).sort(), versions.sort())

  for (const version of versions) assert.ok((await loadMiniMetadataBuilder(version)).length)
})
