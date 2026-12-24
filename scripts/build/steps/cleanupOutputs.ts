import fs from 'node:fs'

import { DIR_OUTPUT } from '../../shared/constants'

const FILES_TO_KEEP = ['chaindata.json', 'chaindata.min.json']

/** Removes the intermediate files. The published ones stay: the build takes mini-metadata from them. */
export const cleanupOutputs = () => {
  if (!fs.existsSync(DIR_OUTPUT)) return

  const files = fs.readdirSync(DIR_OUTPUT)
  for (const file of files.filter((file) => !FILES_TO_KEEP.includes(file)))
    fs.rmSync(`${DIR_OUTPUT}/${file}`, { recursive: true, force: true })
}
