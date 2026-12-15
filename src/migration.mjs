import { doc, runTransaction } from 'firebase/firestore'

export const projectOf = (row) =>
  row.type === 'project' ? row.id : row.project

export function decode(entry) {
  if (!entry.exists()) return undefined
  const { payload, revision } = entry.data()
  return { ...JSON.parse(payload), id: entry.id, revision }
}

// The guest and Firestore revision counters advance independently. Only
// fast-forward if the server is still at the last revision copied from here.
function decision(row, remote) {
  if (!remote) return 'copy'
  if (remote.deleted) return 'skip'
  if (remote.type !== row.type || projectOf(remote) !== projectOf(row))
    return 'conflict'
  const source = remote._local
  if (!source) return 'skip'
  if (source.revision >= row.revision) return 'skip'
  return source.at === remote.revision ? 'copy' : 'conflict'
}

export function planLocal(local, cloud) {
  const byId = new Map(cloud.map((row) => [row.id, row]))
  const batches = new Map()
  let conflict = false
  for (const row of local) {
    const id = projectOf(row)
    const parent = byId.get(id)
    if (parent?.deleted || (parent && parent.type !== 'project')) continue
    const action = decision(row, byId.get(row.id))
    if (action === 'conflict') conflict = true
    if (action !== 'copy') continue
    if (!batches.has(id)) batches.set(id, [])
    const batch = batches.get(id)
    if (row.type === 'project') batch.unshift(row)
    else batch.push(row)
    byId.set(row.id, row)
  }
  return { visible: [...byId.values()], batches, conflict }
}

export async function copyLocal(group, batches) {
  let rejected
  for (const [id, rows] of batches) {
    try {
      await copyProject(group, id, rows)
    } catch (error) {
      // A record rejected by the rules must not strand unrelated projects.
      if (
        error.code !== 'permission-denied' &&
        error.code !== 'invalid-argument'
      )
        throw error
      rejected = error
    }
  }
  if (rejected) throw rejected
}

async function copyProject(group, id, rows) {
  // Keep transactions small. Re-read the parent even on subsequent chunks
  // so a concurrent delete on the other computer always takes precedence.
  for (let index = 0; index < rows.length; index += 9) {
    const chunk = rows.slice(index, index + 9)
    const ids = [...new Set([id, ...chunk.map((row) => row.id)])]
    await runTransaction(group.firestore, async (tx) => {
      const snapshots = await Promise.all(
        ids.map((key) => tx.get(doc(group, key))),
      )
      const current = new Map(snapshots.map((s) => [s.id, decode(s)]))
      const parent = current.get(id)
      if (parent?.deleted || (parent && parent.type !== 'project')) return
      if (!parent && chunk[0].type !== 'project') throw Error('Missing project')
      for (const row of chunk) {
        const remote = current.get(row.id)
        if (decision(row, remote) !== 'copy') continue
        const revision = (remote?.revision || 0) + 1
        const item = {
          ...row,
          revision,
          _local: { revision: row.revision, at: revision },
        }
        tx.set(doc(group, row.id), {
          payload: JSON.stringify(item),
          revision,
        })
      }
    })
  }
}
