import assert from 'node:assert/strict'
import { beforeEach, it, mock } from 'node:test'

import { tryFetchPortalChains } from './fetchNovasamaMetadataPortalUrls'

const CONFIG = '[[chains]]\nname = "polkadot"\ntitle = "Polkadot"\n'
const HTML = '\n<!DOCTYPE html>\n<html></html>\n'

const mockResponses = (...responses: Array<() => Response>) => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    const respond = responses[Math.min(fetchMock.mock.callCount(), responses.length - 1)]
    return respond()
  })
  return fetchMock
}

beforeEach(() => {
  mock.restoreAll()
  mock.method(console, 'warn', () => {})
})

it('retries after an error status, a network error, a page that is not TOML and a config without chains', async () => {
  const fetchMock = mockResponses(
    () => new Response(CONFIG, { status: 503 }),
    () => {
      throw new TypeError('fetch failed')
    },
    () => new Response(HTML),
    () => new Response(''),
    () => new Response(CONFIG),
  )

  const chains = await tryFetchPortalChains([0, 0, 0, 0])
  assert.deepEqual(
    chains?.map(({ name }) => name),
    ['polkadot'],
  )
  assert.equal(fetchMock.mock.callCount(), 5)
})

it('returns null when every attempt fails', async () => {
  const fetchMock = mockResponses(() => new Response(HTML, { status: 502 }))

  assert.equal(await tryFetchPortalChains([0, 0]), null)
  assert.equal(fetchMock.mock.callCount(), 3)
})
