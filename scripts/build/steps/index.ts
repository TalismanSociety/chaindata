import { addThemeColors } from './addThemeColors'
import { buildConsolidatedData } from './buildConsolidatedData'
import { buildEthereumNetworks } from './buildEthereumNetworks'
import { buildEthereumTokens } from './buildEthereumTokens'
import { buildOlderVersions } from './buildOlderVersions'
import { buildPolkadotMiniMetadatas } from './buildPolkadotMiniMetadatas'
import { buildPolkadotNetworks } from './buildPolkadotNetworks'
import { buildPolkadotTokens } from './buildPolkadotTokens'
import { buildSolanaNetworks } from './buildSolanaNetworks'
import { buildSolanaTokens } from './buildSolanaTokens'
import { cleanupOutputs } from './cleanupOutputs'
import { updateRetiredVersions } from './updateRetiredVersions'

export const buildSteps: Array<() => Promise<void> | void> = [
  cleanupOutputs,

  buildPolkadotNetworks,
  buildPolkadotTokens,
  buildPolkadotMiniMetadatas,

  buildEthereumNetworks,
  buildEthereumTokens,

  buildSolanaNetworks,
  buildSolanaTokens,

  addThemeColors,
  buildConsolidatedData,

  // PRO TIP: comment this one while debugging outputs
  cleanupOutputs,

  buildOlderVersions,
  updateRetiredVersions,
]
