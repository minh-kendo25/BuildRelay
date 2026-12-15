import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  indexedDBLocalPersistence,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
} from 'firebase/auth'
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  runTransaction,
} from 'firebase/firestore'
export const env = await relay.init()
const app = initializeApp(env.config)
const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence })
const db = getFirestore(app)
export let rows = [],
  status = 'Đang kết nối',
  account = '',
  scope = env.mode
let items = [],
  group,
  etag,
  nextPoll,
  pending,
  render
export async function google(id, received) {
  const token = await relay.login(id)
  received()
  await signInWithCredential(auth, GoogleAuthProvider.credential(token))
  await relay.switchMode('cloud', id)
}
export async function local() {
  if (env.mode === 'cloud') await signOut(auth)
  await relay.switchMode('local')
}
export function share() {
  if (env.mcp)
    return relay.publish({
      source: env.mode,
      scope,
      syncedAt: new Date().toISOString(),
      items: rows,
    })
}
function update(list) {
  items = list
  const projects = new Set(
    list.filter((i) => i.type === 'project' && !i.deleted).map((i) => i.id),
  )
  rows = list
    .filter(
      (i) => !i.deleted && (projects.has(i.id) || projects.has(i.project)),
    )
    .sort((a, b) => b.time - a.time)
  status = env.mode === 'local' ? 'Trên máy này' : 'Đã đồng bộ'
  share()
  render()
}
async function poll() {
  clearTimeout(nextPoll)
  try {
    const data = await relay.fetchHost(null, etag)
    if (data) {
      etag = data.etag
      update(data.result)
    } else if (status !== 'Đã đồng bộ') update(items)
  } catch {
    status = 'Mất kết nối'
    render()
  } finally {
    nextPoll = setTimeout(() => {
      pending = poll()
    }, 7000)
  }
}
export async function start(fn) {
  render = fn
  if (env.mode === 'local') return update(env.local)
  if (env.mode === 'host') {
    scope = env.host
    pending = poll()
    return pending
  }
  await auth.authStateReady()
  if (!auth.currentUser) return local()
  const { email, uid } = auth.currentUser
  account = email
  scope = uid
  group = collection(db, 'users', uid, 'items')
  render()
  await relay.cloudReady()
  onSnapshot(
    group,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
        status = 'Chờ đồng bộ'
        render()
        return
      }
      const data = []
      for (const entry of snapshot.docs) {
        try {
          const { payload, revision } = entry.data()
          data.push({ ...JSON.parse(payload), id: entry.id, revision })
        } catch {}
      }
      update(data)
    },
    (error) => {
      status = 'Lỗi ' + error.code
      render()
    },
  )
}

let writes = Promise.resolve()
export function save(input) {
  const request = writes.then(() => commit(input))
  writes = request.catch(() => {})
  return request
}
let importing = false
export async function importSessions() {
  if (importing || !rows.length) return
  importing = true
  try {
    for (const event of await relay.sessions()) {
      const old = items.find((r) => r.id === event.id)
      const permitted =
        env.shared.includes(event.project) &&
        rows.some((p) => p.type === 'project' && p.id === event.project)
      if (
        permitted &&
        (!old ||
          (old.type === 'session' &&
            old.project === event.project &&
            old.reported < event.reported))
      ) {
        await save({ ...event, revision: old?.revision || 0 })
      }
      await relay.ack(event.eventId)
    }
  } finally {
    importing = false
  }
}
async function commit(input) {
  const item = {
    id: crypto.randomUUID(),
    ...input,
    time: Date.now(),
    revision: (input.revision || 0) + 1,
  }
  if (env.mode === 'cloud') {
    if (!group) throw Error('Chưa kết nối')
    const ref = doc(group, item.id)
    await runTransaction(db, async (tx) => {
      const old = await tx.get(ref)
      if ((old.data()?.revision || 0) + 1 !== item.revision) throw Error('409')
      tx.set(ref, { payload: JSON.stringify(item), revision: item.revision })
    })
  } else if (env.mode === 'host') {
    await relay.fetchHost(item)
    await pending
    pending = poll()
    await pending
  } else {
    if (
      (items.find((i) => i.id === item.id)?.revision || 0) + 1 !==
      item.revision
    )
      throw Error('409')
    const next = [item, ...items.filter((i) => i.id !== item.id)]
    await relay.local(next)
    update(next)
  }
}
