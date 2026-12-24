import z from 'zod/v4'

import { DotNetworkConfigSchema } from './DotNetworkConfig'

/** Loose, because the fields can differ between versions. The build checks them with the releases that read them. */
const OlderMiniMetadataSchema = z.looseObject({
  id: z.string().nonempty(),
  source: z.string().nonempty(),
  chainId: z.string().nonempty(),
  specVersion: z.uint32(),
  version: z.string().nonempty(),
})

export type OlderMiniMetadata = z.infer<typeof OlderMiniMetadataSchema>

const NetworkOlderMiniMetadatasSchema = z.strictObject({
  /** network id */
  id: z.string().nonempty(),
  /** the runtime and the config that they were built from */
  specVersion: z.uint32(),
  balancesConfig: DotNetworkConfigSchema.shape.balancesConfig,
  miniMetadatas: z.array(OlderMiniMetadataSchema),
})

export type NetworkOlderMiniMetadatas = z.infer<typeof NetworkOlderMiniMetadatasSchema>

export const OlderMiniMetadatasFileSchema = z.array(NetworkOlderMiniMetadatasSchema)
