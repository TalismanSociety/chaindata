/** A record of a published file, in the format of any version */
// biome-ignore lint/suspicious/noExplicitAny: the fields depend on the version
export type ChaindataRecord = Record<string, any>

export type ChaindataFile = {
  networks: ChaindataRecord[]
  tokens: ChaindataRecord[]
  miniMetadatas: ChaindataRecord[]
}

export const getChaindataFilePaths = (version: number) => ({
  formatted: `pub/v${version}/chaindata.json`,
  minified: `pub/v${version}/chaindata.min.json`,
  /** the file of a retired version as it was when it was retired */
  backup: `pub/v${version}/chaindata.backup.json`,
})
