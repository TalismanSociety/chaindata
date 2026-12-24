import { type ChaindataVersion, VERSIONS } from './build/versions/versions'
import { CURRENT_VERSION } from './shared/constants'

/**
 * Prints the share of extension and mobile sessions that read each pub folder.
 * VERSIONS.md explains how to use it to retire a folder.
 *
 * The sessions are counted by queries that are saved in Posthog, one in each project that has some, all with the same
 * name. A query returns the columns of `UsageRow`. Its leading `--` comments are printed below the table.
 */

const POSTHOG_API_URL = 'https://us.posthog.com/api'
const QUERY_NAME = 'Chaindata: sessions by app release'
/** With a query missing, the shares of the folders it counts would look too low */
const QUERY_COUNT = 3
const RETIRE_BELOW_PERCENT = 0.1

type Product = keyof ChaindataVersion['firstRelease']
type UsageRow = [product: Product, release: string | null, sessions7d: number, sessions28d: number]
type SavedQuery = { name: string; query: { source?: { query?: string } } | null }

const PRODUCTS: Product[] = ['extension', 'mobile']

const request = async <T>(path: string, body?: unknown): Promise<T> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  // a proxy may add the key instead
  if (process.env.POSTHOG_API_KEY) headers.Authorization = `Bearer ${process.env.POSTHOG_API_KEY}`

  const response = await fetch(`${POSTHOG_API_URL}${path}`, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) throw new Error(`Posthog answered ${response.status}: ${(await response.text()).slice(0, 300)}`)
  return (await response.json()) as T
}

const fetchSavedQueries = async () => {
  const { results: projects } = await request<{ results: { id: number }[] }>('/projects/?limit=100')

  const queries = await Promise.all(
    projects.map(async ({ id }) => {
      const params = new URLSearchParams({ search: QUERY_NAME, saved: 'true', basic: 'true', limit: '100' })
      const { results } = await request<{ results: SavedQuery[] }>(`/projects/${id}/insights/?${params}`)
      return results
        .filter(({ name }) => name === QUERY_NAME)
        .map(({ query }) => ({ projectId: id, sql: query?.source?.query ?? '' }))
    }),
  )
  return queries.flat()
}

const runQuery = async ({ projectId, sql }: { projectId: number; sql: string }) => {
  const { results } = await request<{ results: UsageRow[] }>(`/projects/${projectId}/query/`, {
    query: { kind: 'HogQLQuery', query: sql },
  })
  // no sessions at all means that the query no longer matches, not that nobody uses the product
  if (!results.length) throw new Error(`"${QUERY_NAME}" returns nothing in project ${projectId}. Check the query`)

  const unknown = results.find(([product]) => !PRODUCTS.includes(product))
  if (unknown) throw new Error(`"${QUERY_NAME}" returns an unknown product in project ${projectId}: ${unknown[0]}`)
  return results
}

const getNotes = (sql: string) => {
  const lines = sql.trim().split('\n')
  const end = lines.findIndex((line) => !line.startsWith('--'))
  return lines.slice(0, end).map((line) => line.replace(/^--\s*/, ''))
}

const isAtLeast = (release: string, minimum: string) =>
  release.localeCompare(minimum, 'en', { numeric: true, sensitivity: 'base' }) >= 0

const getFolder = (product: Product, release: string | null) => {
  if (!release || !/^\d+\.\d+\.\d+/.test(release)) return 'unknown release'

  const version = Object.entries(VERSIONS).findLast(([, { firstRelease }]) => {
    const minimum = firstRelease[product]
    return !!minimum && isAtLeast(release, minimum)
  })
  return version ? `v${version[0]}` : 'v3 and older'
}

const queries = await fetchSavedQueries()
if (queries.length !== QUERY_COUNT)
  throw new Error(
    `Found ${queries.length} saved queries named "${QUERY_NAME}" instead of ${QUERY_COUNT}. Check their names, and that the API key can read every project`,
  )
const rows = (await Promise.all(queries.map(runQuery))).flat()

/** percentage of the product's sessions by folder, product and period */
const shares = new Map<string, Record<string, number>>()

const columns = PRODUCTS.flatMap((product) => {
  const productRows = rows.filter((row) => row[0] === product)

  return (['7d', '28d'] as const).map((period) => {
    const column = `${product} ${period}`
    const getSessions = ([, , sessions7d, sessions28d]: UsageRow) => (period === '7d' ? sessions7d : sessions28d)
    const total = productRows.reduce((sum, row) => sum + getSessions(row), 0)
    if (!total) throw new Error(`No ${product} sessions in the last ${period}. Check the queries`)

    for (const row of productRows) {
      const folder = getFolder(product, row[1])
      const share = shares.get(folder) ?? {}
      share[column] = (share[column] ?? 0) + (100 * getSessions(row)) / total
      shares.set(folder, share)
    }
    return column
  })
})

const getStatus = (folder: string) => {
  const version = Number(folder.slice(1))
  if (version === CURRENT_VERSION) return 'current'
  if (!VERSIONS[version] || VERSIONS[version].retired) return 'retired'

  const isBelow = columns.every((column) => (shares.get(folder)?.[column] ?? 0) < RETIRE_BELOW_PERCENT)
  return isBelow ? `updated, below ${RETIRE_BELOW_PERCENT}%: can be retired, unless a note says otherwise` : 'updated'
}

const folders = [...new Set([...Object.keys(VERSIONS).map((version) => `v${version}`), ...shares.keys()])].sort(
  (a, b) => b.localeCompare(a, 'en', { numeric: true }),
)

console.table(
  Object.fromEntries(
    folders.map((folder) => [
      folder,
      {
        ...Object.fromEntries(columns.map((column) => [column, `${(shares.get(folder)?.[column] ?? 0).toFixed(3)}%`])),
        status: folder.startsWith('v') ? getStatus(folder) : '',
      },
    ]),
  ),
)

console.log(['Notes:', ...queries.flatMap(({ sql }) => getNotes(sql)).map((note) => `- ${note}`)].join('\n'))
