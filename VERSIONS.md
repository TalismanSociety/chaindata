# Published versions

Read this before you bump `@talismn/chaindata-provider`, change the format of the data, or stop updating an old `pub/vN` folder.

## Why there are several

A release of a Talisman product reads one `pub/vN` folder, chosen by the `@talismn/chaindata-provider` version inside it. When a new release moves to a new folder, people keep using the old release for weeks or months, and the app stores add review time before anyone can update. Chaindata therefore keeps the older folders up to date, so that people on older releases still get new networks, tokens and RPCs.

Each folder is in one of three states:

| State   | What every build does                                                                                                   |
| ------- | ----------------------------------------------------------------------------------------------------------------------- |
| Current | Writes the new data. This is the folder that the installed `@talismn/chaindata-provider` reads                          |
| Updated | Writes the same data, converted to the older format, without what that format can't hold                                |
| Retired | Refreshes the RPCs and removes networks that no longer exist. Everything else stays as it was (`chaindata.backup.json`) |

[`scripts/build/versions/versions.ts`](scripts/build/versions/versions.ts) is the list of folders. Each older folder there either has `readers` and is updated, or is marked `retired`. A network or token removed from the current data also disappears from the updated folders.

## How an older folder is built

1. `buildConsolidatedData` writes the current folder, and checks that the releases already reading it accept the new file.
2. `buildOlderVersions` takes that file and, for each updated folder:
   1. applies the `convertFromNext` of each version between the two, if there are any
   2. checks every network and token with the schemas of the folder's `readers`, which are the published packages themselves (installed under aliases such as `chaindata-provider-2.3.0`). If one of them rejects unknown data (2.6.2 and older), unknown fields are removed, and unknown token types, unknown platforms and records with `requires` are left out. Newer readers skip those themselves and get everything. A record that a reader can't read for any other reason is left out as well, and reported as unreadable
   3. leaves out networks without their native token, and tokens without their network
   4. adds the [mini-metadata](#mini-metadata) that these readers use
   5. checks the whole file with every reader, and only then publishes it
3. `updateRetiredVersions` updates the retired folders.

A folder with unreadable records is published without them, however many there are, so that its releases keep getting everything else. If a folder can't be updated at all, it keeps its last published file and the others are still published. In both cases the workflow on `main` fails after its commit, so **a red "Chaindata Build" run means that some people have stopped getting updates, or have lost networks or tokens**. On a pull request, "Build chaindata & check older versions" fails instead. The job summary lists what was added, removed and left out in each folder.

## Mini-metadata

Mini-metadata is the part of a Substrate chain's metadata that the wallet needs to read balances. A wallet can only use it if it was built for its own `MINIMETADATA_VERSION`, from the runtime the chain runs now. When it is missing, the wallet downloads the chain's full metadata and builds it itself, which takes seconds of processing per chain. Chaindata therefore builds it for every supported release.

Each folder holds the mini-metadata of one version, so that wallets don't download any that they can't use. A new `MINIMETADATA_VERSION` therefore needs a new folder, and the build fails without one. The reverse isn't true: a new folder keeps the `MINIMETADATA_VERSION` when the mini-metadata hasn't changed, and then both folders get the same mini-metadata.

`fetch-external` checks every network every 6 hours. When a network has upgraded its runtime, or its `balancesConfig` has changed, it downloads the metadata and builds:

- the installed version, with the installed `@talismn/balances` (`data/cache/polkadot-metadata-extracts.json`). A new balance module in that package also triggers a build
- the version of each older supported release, with the `@talismn/balances` version listed for it in `MINI_METADATA_BUILDERS` in `versions.ts` (`data/cache/polkadot-older-mini-metadatas.json`)

After 5 minutes, a run starts no more networks for the older versions and leaves them for the next run, so a version that has just become an older one can take a few runs to fill up. Until then its folder keeps what was published before.

Between the change and the next run, wallets of every version build it themselves. They also do for networks that `fetch-external` can't reach or can't build for. The job summary of the build lists those for each older folder, and the log of the "Chaindata Fetch External" run has the reason (`Failed to download the metadata`, `Failed to build mini-metadata`).

When you bump `@talismn/chaindata-provider` and `@talismn/balances` to a new `MINIMETADATA_VERSION`, the previous one becomes an older version. In the pull request that [cuts the new folder](#cutting-a-new-folder):

1. Find the last `@talismn/balances` version that builds it. `npm view @talismn/balances@<version> dependencies.@talismn/chaindata-provider` shows which provider a version uses, and so which `MINIMETADATA_VERSION`.
2. Install it with `pnpm add -D balances-<version>@npm:@talismn/balances@<version>`, and add it to `MINI_METADATA_BUILDERS`.

The older builders read metadata up to version 15, which is also the highest that `fetchBestMetadata` of the installed `@talismn/sapi` downloads. If a `@talismn/sapi` bump raises that, keep `fetchOlderMiniMetadatas` on version 15.

`pnpm test` fails when a supported release has no builder, or when a builder makes another version than the one it is listed for.

## Does my change need a new folder?

Releases with `@talismn/chaindata-provider` 2.6.2 and older reject the whole file if it holds one field, token type or platform they don't know. Newer ones ignore what they don't know. So the answer depends on who reads the current folder:

| Change                                                                            | v16 | v17 and later                                        |
| --------------------------------------------------------------------------------- | --- | ---------------------------------------------------- |
| Networks, tokens, RPCs, logos in the existing format                              | No  | No                                                   |
| Mini-metadata content (`MINIMETADATA_VERSION`)                                    | Yes | Yes                                                  |
| New token type, platform or optional field                                        | Yes | No                                                   |
| New field that is dangerous to ignore                                             | Yes | No, set `requires` on the records that have it       |
| New value in an existing enum, or a looser format for an existing field           | Yes | No, if you set `requires` on the records that use it |
| Field renamed, removed, retyped, or given another meaning or encoding             | Yes | Yes                                                  |
| New required field, or a change to the `networks`/`tokens`/`miniMetadatas` layout | Yes | Yes                                                  |

A new token type, platform or field also has to go in the `leftOut` of every updated folder whose readers are 2.6.2 or older, even when it needs no new folder. Check first that those releases work without it, as in step 4 of [Cutting a new folder](#cutting-a-new-folder). Until then the build doesn't update that folder and fails with `Older releases don't know: ...`.

`requires` is a list of feature names on a network or token. A release that doesn't implement one of them leaves the record out. To add one, add the field and its name in `SUPPORTED_FEATURES` in the same release of `@talismn/chaindata-provider`, then set `requires: ['<name>']` on the records here. [UPDATING_CHAINDATA.md](https://github.com/TalismanSociety/talisman-extension/blob/dev/packages/chaindata-provider/UPDATING_CHAINDATA.md) in the private wallet repository covers that side of the change.

If a change needs a new folder and you didn't cut one, the build fails with "It needs a new folder". It can't detect a field that keeps its type and gets another meaning or encoding, or an ignored field that needed `requires`. Those are for you to notice. For example, v12 writes bytes in `onChainId` as `0x…` where v11 has `hex:0x…`. Both are valid strings, but a release that gets the wrong one shows no balance for the token.

## Cutting a new folder

The folder number comes from `CHAINDATA_PUB_FOLDER` in `@talismn/chaindata-provider`. In the pull request that bumps the package to a version with a new folder (`vN`, after `vM`):

1. Add `N` to `versions.ts`, with an empty `firstRelease: {}`.
2. Check that `vM` lists its `readers`: the first and the last `@talismn/chaindata-provider` version published for it, and any PR snapshot a product shipped with. Add a missing one to `package.json` with `pnpm add -D chaindata-provider-<version>@npm:@talismn/chaindata-provider@<version>`. If `MINIMETADATA_VERSION` changed, add a builder for the previous one, as described in [Mini-metadata](#mini-metadata).
3. If the new format renames, removes, retypes or changes the meaning or encoding of a field, add a `convertFromNext` to `vM` that turns a `vN` file back into a `vM` file. The older folders go through it as well. To find changes that the schemas don't show, compare the values of the same tokens in `pub/vM` and in the new file.
4. Run `pnpm build:dev`. It ends with an error if an older folder can't be updated or has unreadable records: search its output for `NOT updated` and `WITHOUT`. For a folder with readers that reject unknown data, `NOT updated` appears when a token type, platform or field isn't in the folder's `leftOut`. Check that the older releases work without it. If they do, add it to `leftOut`. If a record would be wrong or dangerous without the field, set `requires` on it so that it is left out.
5. Add `vN` to the table in the [README](README.md#chaindata-pub-versions) and update the version it mentions.
6. Don't commit `pub/`. The build on `main` creates `pub/vN` after the merge.

You can merge before any product release reads `vN`: `vM` stays updated.

## When a product release ships

Do this for every production release of the extension or the mobile app that has a `@talismn/chaindata-provider` version not yet covered in `versions.ts`:

- If it is the first release that reads its folder, set `firstRelease.extension` or `firstRelease.mobile` to it. `pnpm report-version-usage` relies on this.
- Add its `@talismn/chaindata-provider` version to the folder's `readers` and to `package.json`. Between the first and the last version of a folder you can remove the ones in the middle, except PR snapshots that shipped in a product.

## Retiring a folder

A folder can be retired when under 0.1% of the sessions of the extension, and under 0.1% of the sessions of the mobile app, still read it.

1. Run `pnpm report-version-usage` with a Posthog personal API key in `POSTHOG_API_KEY`. It prints the share of sessions per folder for the last 7 and 28 days, and marks the folders that are below 0.1% in all of them. The sessions are counted by queries saved in Posthog. Read the notes below the table before you retire a folder: they say what the numbers can't show.
2. Search the TalismanSociety organization on GitHub for `chaindata/main/pub/vN`. Scripts and services that read the file by URL aren't counted. Move them to the current folder first.
3. In `versions.ts`, replace the folder's `readers` and `leftOut` with `retired: true`. Keep the entry, and keep its `convertFromNext` if it has one, because the folders before it go through it.
4. Remove the `chaindata-provider-*` aliases that nothing else uses from `package.json`. If `pnpm test` then reports a mini-metadata version that no supported release uses, remove it from `MINI_METADATA_BUILDERS`, and its `balances-*` alias from `package.json`. Run `pnpm install`.

The next build copies the last published file to `chaindata.backup.json` and only updates RPCs from then on. Don't delete the folder: people on those releases would get no data at all.

To bring a retired folder back, replace `retired` with its `readers` and `leftOut`, and add its mini-metadata version to `MINI_METADATA_BUILDERS` again.

## When the build fails

| Message                                                                | What to do                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Releases that read vN can't read the new data. It needs a new folder` | Nothing is published. The new data doesn't fit the current format. Cut a new folder, or change the data. The cause names the reader and the field                                                                                                                |
| `A folder can't hold more than one mini-metadata version`              | If it names an `(installed)` version, nothing is published: `MINIMETADATA_VERSION` changed without a new folder. Follow [Cutting a new folder](#cutting-a-new-folder). Otherwise only that folder stops updating: one of its `readers` belongs to another folder |
| `Add vN to versions.ts`                                                | `@talismn/chaindata-provider` moved to a new folder. Follow [Cutting a new folder](#cutting-a-new-folder)                                                                                                                                                        |
| `Older releases don't know: ...`                                       | Only that folder stops updating. The data now uses a type or field that the folder's releases don't know. Decide between `leftOut` and `requires`, as in step 4 of [Cutting a new folder](#cutting-a-new-folder)                                                 |
| `... records are unreadable`, in an older folder                       | An existing field changed. The folder is published without these records, or not at all if no network or no token is left. Add a `convertFromNext`                                                                                                               |
| `... rejects the file`                                                 | Only that folder stops updating. The records are fine one by one but not together. Compare with `ChaindataFileSchema` of that reader                                                                                                                             |
| `The file has no networks or no tokens`                                | A data source or a conversion is broken. If the whole build failed, nothing is published, otherwise only that folder stops updating                                                                                                                              |
| `It has no readers in versions.ts`                                     | Only that folder stops updating. Add the versions that its releases use, or retire it                                                                                                                                                                            |
| `... has a firstRelease in versions.ts but no readers`                 | Nothing is published. Follow [When a product release ships](#when-a-product-release-ships)                                                                                                                                                                       |
| `Add mini-metadata vN to MINI_METADATA_BUILDERS`                       | "Chaindata Fetch External" stops and nothing it fetched is committed. Follow [Mini-metadata](#mini-metadata)                                                                                                                                                     |
