import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { ChaindataFile } from './chaindataFile'
import type { ChaindataVersion } from './versions'
import { assertAccepted } from './assertAccepted'
import { convertToOlderVersion } from './convertToOlderVersion'
import { loadReader, type Reader } from './readers'

const strict = await loadReader('2.3.0')
/** a reader that ignores what it doesn't know, and implements one feature */
const tolerant: Reader = {
  ...strict,
  version: 'tolerant',
  readChaindataFile: async () => ({ success: true }),
  SUPPORTED_FEATURES: ['known-feature'],
}

const network = (id: string, fields = {}) => ({
  id,
  platform: 'ethereum',
  name: id,
  nativeTokenId: `${id}:evm-native`,
  nativeCurrency: { symbol: 'ETH', name: 'Ether', decimals: 18 },
  rpcs: ['https://rpc.example.com'],
  blockExplorerUrls: [],
  ...fields,
})
const nativeToken = (networkId: string, fields = {}) => ({
  id: `${networkId}:evm-native`,
  type: 'evm-native',
  platform: 'ethereum',
  networkId,
  symbol: 'ETH',
  name: 'Ether',
  decimals: 18,
  ...fields,
})
const file = (data: Partial<ChaindataFile> = {}): ChaindataFile => ({
  networks: [network('1'), network('2')],
  tokens: [nativeToken('1'), nativeToken('2')],
  miniMetadatas: [],
  ...data,
})

const convert = (
  current: ChaindataFile,
  { readers = [strict], version = {} }: { readers?: Reader[]; version?: Partial<ChaindataVersion> } = {},
) =>
  convertToOlderVersion(current, {
    version: 15,
    currentVersion: 16,
    versions: { 15: { firstRelease: {}, ...version } },
    readers,
    minimetadataVersion: 'v15',
    miniMetadatas: [],
  })

const ids = (records: { id?: string }[]) => records.map((record) => record.id)

describe('convertToOlderVersion', () => {
  it('publishes a file of the same format unchanged', async () => {
    const { file: converted } = await convert(file())
    assert.deepEqual(converted, file())
  })

  it('removes reviewed fields, nested ones included, and leaves out reviewed types', async () => {
    const { file: converted, report } = await convert(
      file({
        networks: [
          network('1', { newField: 1, nativeCurrency: { symbol: 'ETH', name: 'Ether', decimals: 18, nested: 1 } }),
          network('2'),
        ],
        tokens: [...file().tokens, { id: 'new', type: 'new-type', networkId: '1' }],
      }),
      { version: { leftOut: ['network.newField', 'network.nativeCurrency.nested', 'token type new-type'] } },
    )

    assert.deepEqual(converted, file())
    assert.deepEqual(Object.fromEntries(report.leftOut), {
      'network.newField': 1,
      'network.nativeCurrency.nested': 1,
      'token type new-type': 1,
    })
  })

  it('refuses unreviewed fields and types for readers that reject unknown data', async () => {
    const newField = file({ networks: [network('1', { newField: 1 }), network('2')] })
    const newType = file({ tokens: [...file().tokens, { id: 'new', type: 'new-type', networkId: '1' }] })

    await assert.rejects(convert(newField), /network\.newField/)
    await assert.rejects(convert(newType), /token type new-type/)
  })

  it('publishes everything for readers that ignore unknown data', async () => {
    const newer = file({
      networks: [network('1', { newField: 1 }), network('2', { requires: ['unknown-feature'] })],
      tokens: [...file().tokens, { id: 'new', type: 'new-type', networkId: '1' }],
    })

    const { file: converted } = await convert(newer, { readers: [tolerant] })
    assert.deepEqual(converted, newer)
  })

  it('leaves out records that require a feature, for readers that reject unknown data', async () => {
    const tokens = [...file().tokens, nativeToken('1', { id: 'other', requires: ['known-feature'] })]

    const { file: converted, report } = await convert(file({ tokens }), { readers: [tolerant, strict] })
    assert.deepEqual(ids(converted.tokens), ['1:evm-native', '2:evm-native'])
    assert.equal(report.requires, 1)
  })

  it('leaves out a network with its tokens when its native token is left out', async () => {
    const { file: converted } = await convert(
      file({
        tokens: [
          nativeToken('1'),
          { ...nativeToken('2'), type: 'new-type' },
          nativeToken('2', { id: 'other-token-of-2' }),
        ],
      }),
      { version: { leftOut: ['token type new-type'] } },
    )
    assert.deepEqual(ids(converted.networks), ['1'])
    assert.deepEqual(ids(converted.tokens), ['1:evm-native'])
  })

  it('leaves out a network whose native token belongs to a network that is left out', async () => {
    const { file: converted } = await convert(
      file({
        networks: [
          network('1', { requires: ['unknown-feature'] }),
          network('2', { nativeTokenId: '1:evm-native' }),
          network('3'),
        ],
        tokens: [nativeToken('1'), nativeToken('2'), nativeToken('3')],
      }),
    )
    assert.deepEqual(converted, file({ networks: [network('3')], tokens: [nativeToken('3')] }))
  })

  it('leaves out and reports unreadable records, however many there are', async () => {
    const unreadable = Array.from({ length: 50 }, (_, index) => network(`bad-${index}`, { rpcs: 'not a list' }))

    const { file: converted, report } = await convert(file({ networks: [...unreadable, ...file().networks] }))
    assert.deepEqual(converted, file())
    assert.equal(report.unreadable.length, 50)
  })

  it('refuses to publish when no network is readable, and says why', async () => {
    const networks = file().networks.map((record) => ({ ...record, rpcs: 'not a list' }))
    await assert.rejects(convert(file({ networks })), /no networks or no tokens. 2 records are unreadable/)
  })

  it('refuses to publish a file without networks and tokens, which the readers accept', async () => {
    const losesEverything = () => ({ networks: [], tokens: [], miniMetadatas: [] })
    await assertAccepted(losesEverything(), [strict])
    await assert.rejects(convert(file(), { version: { convertFromNext: losesEverything } }), /no networks or no tokens/)
  })

  it('applies the conversions of every version in between, newest first', async () => {
    const rename = (from: string, to: string) => (data: ChaindataFile) => ({
      ...data,
      networks: data.networks.map(({ [from]: value, ...rest }) => ({ ...rest, [to]: value })),
    })
    const current = file({
      networks: file().networks.map(({ name, ...rest }) => ({ ...rest, newestName: name })),
    })

    const { file: converted } = await convertToOlderVersion(current, {
      version: 15,
      currentVersion: 18,
      versions: {
        15: { firstRelease: {}, convertFromNext: rename('newName', 'name') },
        16: { firstRelease: {} },
        17: { firstRelease: {}, convertFromNext: rename('newestName', 'newName') },
      },
      readers: [strict],
      minimetadataVersion: 'v15',
      miniMetadatas: [],
    })
    assert.deepEqual(converted, file())
  })

  it('refuses a file that a reader rejects as a whole', async () => {
    const rejects: Reader = {
      ...strict,
      version: '9.9.9',
      ChaindataFileSchema: {
        safeParse: () => ({ success: false, error: { issues: [{ message: 'nope' }] } }),
      } as unknown as Reader['ChaindataFileSchema'],
    }
    await assert.rejects(convert(file(), { readers: [strict, rejects] }), /9\.9\.9 rejects the file/)
  })
})

describe('assertAccepted', () => {
  const changedField = file({ networks: [network('1'), network('2', { rpcs: 'not a list' })] })

  it('refuses a file with a changed field, for both kinds of readers', async () => {
    await assert.rejects(assertAccepted(changedField, [strict]), /2\.3\.0 rejects the file/)
    await assert.rejects(assertAccepted(changedField, [tolerant]), /1 records are unreadable/)
  })

  it('accepts unknown data only for readers that ignore it', async () => {
    const newField = file({ networks: [network('1', { newField: 1 }), network('2')] })
    await assertAccepted(newField, [tolerant])
    await assert.rejects(assertAccepted(newField, [strict]), /2\.3\.0 rejects the file/)
  })
})
