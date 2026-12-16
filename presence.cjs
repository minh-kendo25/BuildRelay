const { randomUUID } = require('node:crypto')

// Rotate the key on a new share or app start so queued signals can't
// reconnect a revoked project or survive an account switch.
function presence() {
  let keys = {}
  const peers = new Map()
  function publish(projects, save) {
    const next = Object.fromEntries(
      projects.map((id) => [id, keys[id] || randomUUID()]),
    )
    save(next)
    keys = next
    for (const [id, peer] of peers)
      if (!Object.hasOwn(keys, peer.project)) peers.delete(id)
  }

  function accept(event, now = Date.now()) {
    const { project, key, peer, agent, transport, reported, closed } = event
    if (
      !Object.hasOwn(keys, project) ||
      keys[project] !== key ||
      !['MCP', 'CLI'].includes(transport) ||
      typeof peer !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(peer) ||
      typeof agent !== 'string' ||
      !/^[\p{L}\p{N} ._()/+-]{1,48}$/u.test(agent) ||
      !Number.isSafeInteger(reported) ||
      reported > now ||
      now - reported >= 10000
    )
      return false
    const id = JSON.stringify([
      project,
      transport,
      transport === 'CLI' ? agent : peer,
    ])
    const previous = peers.get(id)
    // Directory iteration need not match arrival order.
    if (previous?.closed) return false
    if (previous && reported < previous.reported) return !!event.confirm
    peers.set(id, { project, agent, transport, reported, closed: !!closed })
    return true
  }

  function list(now = Date.now()) {
    const rows = []
    for (const [id, peer] of peers) {
      const age = now - peer.reported
      if (age < 0 || age > 10 * 60 * 1000) {
        peers.delete(id)
        continue
      }
      const state =
        peer.transport === 'CLI'
          ? 'cli'
          : peer.closed
            ? 'closed'
            : age >= 45000
              ? 'stale'
              : 'online'
      rows.push({ ...peer, state })
    }
    return rows.sort((a, b) => b.reported - a.reported)
  }
  return { publish, accept, list }
}
module.exports = { presence }
