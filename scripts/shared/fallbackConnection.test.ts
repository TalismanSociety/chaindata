import assert from 'node:assert/strict'
import { it } from 'node:test'

import { createFallbackConnection } from './fallbackConnection'

const REFUSED = 'RPC call is unsafe to be called externally'

// as worded by the public RPCs that refuse state_getKeys
const REFUSALS = [REFUSED, 'the method state_getKeys does not exist/is not available', 'Method is not allowed.']

const setup = (rpcs: string[], errors: Record<string, string>) => {
  const connected: string[] = []
  const destroyed: string[] = []
  const connection = createFallbackConnection(rpcs, ([rpc]) => {
    connected.push(rpc)
    return { rpc, destroy: () => destroyed.push(rpc) }
  })
  const run = () =>
    connection.run(async ({ rpc }) => {
      if (errors[rpc]) throw new Error(errors[rpc])
      return rpc
    })
  return { connection, connected, destroyed, run }
}

it('stays on the first RPC when it answers', async () => {
  const { connected, run } = setup(['a', 'b'], {})
  assert.equal(await run(), 'a')
  assert.deepEqual(connected, ['a'])
})

it('retries on the next RPC when one refuses, and stays there', async () => {
  const { connection, connected, destroyed, run } = setup(['a', 'b', 'c'], { a: REFUSED, b: REFUSED })
  assert.equal(await run(), 'c')
  assert.equal(await run(), 'c')
  assert.deepEqual(connected, ['a', 'b', 'c'])
  connection.destroy()
  assert.deepEqual(destroyed, ['a', 'b', 'c'])
})

for (const message of REFUSALS)
  it(`treats "${message}" as a refusal`, async () => {
    const { run } = setup(['a', 'b'], { a: message })
    assert.equal(await run(), 'b')
  })

it('fails once every RPC has refused', async () => {
  const { connected, run } = setup(['a', 'b'], { a: REFUSED, b: REFUSED })
  await assert.rejects(run(), { message: REFUSED })
  assert.deepEqual(connected, ['a', 'b'])
})

it('does not retry other errors', async () => {
  const { connected, run } = setup(['a', 'b'], { a: 'Request timed out' })
  await assert.rejects(run(), { message: 'Request timed out' })
  assert.deepEqual(connected, ['a'])
})
