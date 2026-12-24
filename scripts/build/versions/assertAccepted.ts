import type { ChaindataFile } from './chaindataFile'
import type { Reader } from './readers'
import { createReadabilityReport, describeUnreadable, keepReadable } from './keepReadable'

/** The schemas accept a file without networks or tokens, which would leave a wallet with nothing to show. */
export const assertNotEmpty = (file: ChaindataFile) => {
  if (!file.networks.length || !file.tokens.length) throw new Error('The file has no networks or no tokens')
}

/** Throws unless every reader accepts the file, the way the products check it when they download it. */
export const assertAccepted = async (file: ChaindataFile, readers: Reader[]) => {
  for (const reader of readers) {
    const { readChaindataFile, version } = reader

    const result = readChaindataFile ? await readChaindataFile(file) : reader.ChaindataFileSchema.safeParse(file)
    if (!result.success)
      throw new Error(
        `@talismn/chaindata-provider ${version} rejects the file: ${JSON.stringify(result.error?.issues.slice(0, 3))}`,
      )

    // a reader that ignores unknown data also drops malformed records without rejecting the file
    if (readChaindataFile) {
      const report = createReadabilityReport()
      keepReadable('network', file.networks, [reader], report)
      keepReadable('token', file.tokens, [reader], report)
      if (report.unreadable.length)
        throw new Error(`@talismn/chaindata-provider ${version}: ${describeUnreadable(report.unreadable)}`)
    }
  }
}
