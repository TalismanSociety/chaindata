// Public RPCs often refuse the storage key queries that list the tokens of a network, but pass the health check
const REFUSED_ERROR_MESSAGES = [
  'RPC call is unsafe to be called externally',
  'does not exist/is not available',
  'Method is not allowed',
]

const isRefused = (err: unknown) =>
  err instanceof Error && REFUSED_ERROR_MESSAGES.some((message) => err.message.includes(message))

/**
 * Runs requests on a connection to the first of `rpcs`. When that RPC refuses a request, reconnects to the next one
 * and retries, until every RPC has refused it. Later requests stay on the RPC that was reached last.
 */
export const createFallbackConnection = <Connector extends { destroy: () => void }>(
  rpcs: string[],
  connect: (rpcs: string[]) => Connector,
) => {
  let orderedRpcs = rpcs
  let connector = connect(orderedRpcs)

  return {
    run: async <T>(request: (connector: Connector) => Promise<T>): Promise<T> => {
      for (let attempt = 1; ; attempt++) {
        try {
          return await request(connector)
        } catch (err) {
          if (!isRefused(err) || attempt >= rpcs.length) throw err
          connector.destroy()
          orderedRpcs = [...orderedRpcs.slice(1), ...orderedRpcs.slice(0, 1)]
          connector = connect(orderedRpcs)
        }
      }
    },
    destroy: () => connector.destroy(),
  }
}
