import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, it } from 'node:test'

import { CURRENT_VERSION, FILE_POLKADOT_OLDER_MINI_METADATAS } from '../../shared/constants'
import { type ChaindataFile, getChaindataFilePaths } from '../versions/chaindataFile'
import { VERSIONS } from '../versions/versions'
import { buildOlderVersions } from './buildOlderVersions'

const updatedVersions = Object.keys(VERSIONS)
  .map(Number)
  .filter((version) => version < CURRENT_VERSION && !VERSIONS[version]?.retired)

const nativeToken = {
  id: '1:evm-native',
  type: 'evm-native',
  platform: 'ethereum',
  networkId: '1',
  symbol: 'ETH',
  name: 'Ether',
  decimals: 18,
}
const file: ChaindataFile = {
  networks: [
    {
      id: '1',
      platform: 'ethereum',
      name: 'Ethereum',
      nativeTokenId: nativeToken.id,
      nativeCurrency: { symbol: 'ETH', name: 'Ether', decimals: 18 },
      rpcs: ['https://rpc.example.com'],
      blockExplorerUrls: [],
    },
  ],
  tokens: [nativeToken],
  miniMetadatas: [],
}

const OUTPUT = 'github-output.txt'
const { cwd, env } = { cwd: process.cwd(), env: { ...process.env } }

const write = (path: string, data: unknown) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(data))
}
const readTokenIds = (version: number) =>
  (JSON.parse(readFileSync(getChaindataFilePaths(version).minified, 'utf-8')) as ChaindataFile).tokens.map(
    (token) => token.id,
  )

// the build reads and writes paths relative to the working directory
beforeEach(() => {
  process.chdir(mkdtempSync(join(tmpdir(), 'chaindata-')))
  process.env.GITHUB_OUTPUT = OUTPUT
  delete process.env.GITHUB_STEP_SUMMARY

  write(FILE_POLKADOT_OLDER_MINI_METADATAS, [])
  for (const version of updatedVersions) write(getChaindataFilePaths(version).formatted, file)
})
afterEach(() => {
  const directory = process.cwd()
  process.chdir(cwd)
  process.env = env
  rmSync(directory, { recursive: true })
})

it('reports no failed version when the releases can read everything', async () => {
  write(getChaindataFilePaths(CURRENT_VERSION).formatted, file)
  await buildOlderVersions()

  for (const version of updatedVersions) assert.deepEqual(readTokenIds(version), [nativeToken.id])
  assert.equal(readFileSync(OUTPUT, 'utf-8'), 'failed_versions=\n')
})

it('publishes a version without its unreadable records, and reports it as failed', async () => {
  const readable = { ...nativeToken, id: 'readable' }
  const unreadable = { ...nativeToken, id: 'unreadable', decimals: '18' }
  write(getChaindataFilePaths(CURRENT_VERSION).formatted, { ...file, tokens: [nativeToken, readable, unreadable] })
  await buildOlderVersions()

  for (const version of updatedVersions) assert.deepEqual(readTokenIds(version), [nativeToken.id, readable.id])
  assert.equal(readFileSync(OUTPUT, 'utf-8'), `failed_versions=${updatedVersions.map((v) => `v${v}`).join(' ')}\n`)
})
