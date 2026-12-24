import type z from 'zod/v4'
import uniqBy from 'lodash/uniqBy'

/** The parts of a published `@talismn/chaindata-provider` version that decide which files it accepts */
export type Reader = {
  version: string
  MINIMETADATA_VERSION: string
  NetworkSchema: z.ZodType
  TokenSchema: z.ZodType
  /** strict: rejects unknown fields and types */
  ChaindataFileSchema: z.ZodType
  /** exported by the versions that ignore what they don't know */
  readChaindataFile?: (file: unknown) => Promise<{ success: true } | { success: false; error: z.ZodError }>
  SUPPORTED_FEATURES?: readonly string[]
}

export const loadReader = async (version: string): Promise<Reader> => {
  const provider = await import(`chaindata-provider-${version}`)

  for (const name of ['MINIMETADATA_VERSION', 'NetworkSchema', 'TokenSchema', 'ChaindataFileSchema'])
    if (!provider[name]) throw new Error(`@talismn/chaindata-provider@${version} doesn't export ${name}`)

  return { ...provider, version }
}

export const loadReaders = (versions: string[]) => Promise.all(versions.map(loadReader))

/**
 * The `MINIMETADATA_VERSION` that all releases reading a folder share. A folder holds the mini-metadata of one version,
 * because each wallet downloads the whole file and can only use its own.
 */
export const getMiniMetadataVersion = (
  readers: [Pick<Reader, 'version' | 'MINIMETADATA_VERSION'>, ...Pick<Reader, 'version' | 'MINIMETADATA_VERSION'>[]],
) => {
  const distinct = uniqBy(readers, (reader) => reader.MINIMETADATA_VERSION)
  if (distinct.length > 1)
    throw new Error(
      `A folder can't hold more than one mini-metadata version: ${distinct
        .map((reader) => `@talismn/chaindata-provider ${reader.version} uses ${reader.MINIMETADATA_VERSION}`)
        .join(', ')}`,
    )

  return readers[0].MINIMETADATA_VERSION
}
