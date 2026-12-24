import type { ChaindataFile } from './chaindataFile'
import { toPrefixedByteValues } from './convertByteValues'

export type ChaindataVersion = {
  /** First production release that reads this folder. Release candidates and canary builds don't count. */
  firstRelease: { extension?: string; mobile?: string }

  /** Only the RPCs of a retired folder are updated. VERSIONS.md explains when to retire one. */
  retired?: true

  /**
   * `@talismn/chaindata-provider` versions that read this folder. Every folder that isn't retired needs them, once a
   * product release reads it. The build publishes the folder only when each of them accepts the file. Each one is
   * installed under the alias `chaindata-provider-<version>` (see package.json).
   *
   * List the first and the last version published for the folder, and any PR snapshot that a product shipped with. All
   * of them have the same `MINIMETADATA_VERSION`, because a folder holds the mini-metadata of one version.
   */
  readers?: string[]

  /**
   * What the current data has and the readers of this folder don't know: token types and platforms that are left out,
   * and fields that are removed. The build stops updating the folder when it finds one that isn't listed, because
   * someone has to check that older releases still handle the records correctly without it. Folders whose readers all
   * ignore unknown data (`@talismn/chaindata-provider` after 2.6.2) don't need it: they get everything.
   */
  leftOut?: string[]

  /**
   * Turns a file of the next version into this version's format. Needed when the next version renames, removes or
   * changes the meaning or the encoding of a field. Additions don't need it. Retired versions keep theirs, because the
   * file goes through every version between the current one and the one it is converted to.
   *
   * @example
   * // v18 renamed `isTestnet` to `testnet`
   * 17: {
   *   convertFromNext: (file) => ({
   *     ...file,
   *     networks: file.networks.map(({ testnet, ...network }) => ({ ...network, isTestnet: testnet })),
   *   }),
   * }
   */
  convertFromNext?: (file: ChaindataFile) => ChaindataFile
}

/**
 * Every `pub/vN` folder with a `chaindata.json`, and which releases read it.
 * VERSIONS.md explains when to add a version and when to retire one.
 */
export const VERSIONS: Record<number, ChaindataVersion> = {
  4: { firstRelease: { extension: '2.12.0' }, retired: true },
  5: { firstRelease: { extension: '3.0.0' }, retired: true },
  6: { firstRelease: { extension: '3.1.7' }, retired: true },
  7: { firstRelease: { extension: '3.1.9' }, retired: true },
  8: { firstRelease: { extension: '3.1.15' }, retired: true },
  9: {
    firstRelease: { extension: '3.1.16', mobile: '1.0.0' },
    readers: ['1.3.4', '1.4.0', '0.0.0-pr2413-20260508013611'],
    leftOut: ['token type sol-token2022', 'token type substrate-gamma', 'network.hasFrontierMirrorWithdraw'],
  },
  10: { firstRelease: { extension: '3.6.0' }, retired: true },
  11: { firstRelease: { extension: '3.7.0', mobile: '1.0.5' }, retired: true, convertFromNext: toPrefixedByteValues },
  12: { firstRelease: { extension: '3.7.1', mobile: '1.0.6' }, retired: true },
  13: {
    firstRelease: { extension: '3.8.0', mobile: '1.0.8' },
    readers: ['2.0.1', '2.0.3', '0.0.0-pr2526-20260806021810'],
    leftOut: ['token type substrate-gamma', 'network.hasFrontierMirrorWithdraw'],
  },
  14: {
    firstRelease: { extension: '3.10.0', mobile: '1.0.12' },
    readers: ['2.0.4', '2.2.0', '0.0.0-pr2571-20260922083657'],
    leftOut: ['token type substrate-gamma', 'network.hasFrontierMirrorWithdraw'],
  },
  15: {
    firstRelease: { extension: '3.12.0', mobile: '1.0.15' },
    readers: ['2.3.0', '2.5.2'],
    leftOut: ['token type substrate-gamma'],
  },
  16: {
    firstRelease: { extension: '3.16.0', mobile: '1.0.18' },
    readers: ['2.6.0', '2.6.2'],
  },
}

/**
 * For each `MINIMETADATA_VERSION` that the `readers` above use, except the installed one: the `@talismn/balances`
 * version that builds this mini-metadata, installed under the alias `balances-<version>` (see package.json).
 * fetch-external builds it again whenever a network upgrades its runtime, so that the wallets don't have to.
 */
export const MINI_METADATA_BUILDERS: Record<string, string> = {
  v9: '1.3.7',
  v13: '3.0.3',
  v14: '3.0.6',
  v15: '3.1.6',
}
