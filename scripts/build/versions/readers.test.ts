import assert from 'node:assert/strict'
import { it } from 'node:test'

import { getMiniMetadataVersion, loadReader } from './readers'

it('refuses releases with different mini-metadata versions in one folder', async () => {
  const [first, last, next] = [await loadReader('2.3.0'), await loadReader('2.5.2'), await loadReader('2.6.0')]

  assert.equal(getMiniMetadataVersion([first, last]), 'v15')
  assert.throws(() => getMiniMetadataVersion([last, next]), /2\.5\.2 uses v15, .* 2\.6\.0 uses v16/)
})
