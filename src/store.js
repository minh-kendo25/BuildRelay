import { prepare } from './actions.mjs'
import { duplicateSession, exhausted, quotaMessage } from './free.mjs'
import { initializeApp } from 'firebase/app'
import { projectOf, decode, planLocal, copyLocal } from './migration.mjs'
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
  waiting = env.mode === 'cloud',
  syncProblem = '',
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
  const { user } = await signInWithCredential(
    auth,
    GoogleAuthProvider.credential(token),
  )
  await writes
  await relay.switchMode('cloud', id, user.uid)
}
export async function local() {
  if (env.mode === 'cloud') await signOut(auth)
  await relay.switchMode('local')
}
export function snapshot() {
  return {
    source: env.mode,
    scope,
    syncedAt: new Date().toISOString(),
    items: rows,
  }
}
export function share() {
  if (env.mcp) return relay.publish(snapshot())
}
function update(list, message) {
  items = list
  const projects = new Set(
    list.filter((i) => i.type === 'project' && !i.deleted).map((i) => i.id),
  )
  rows = list
    .filter(
      (i) => !i.deleted && (projects.has(i.id) || projects.has(i.project)),
    )
    .sort((a, b) => b.time - a.time)
  status = message || (env.mode === 'local' ? 'Trên máy này' : 'Đã đồng bộ')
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
let transferring = false
let unsubscribe
export let quotaPaused = false
let pendingProjects = new Set()
function failed(error) {
  if (quotaPaused) return
  if (exhausted(error)) {
    quotaPaused = true
    unsubscribe?.()
    status = 'Tạm dừng đồng bộ'
    syncProblem = quotaMessage
    render()
    return
  }
  status = 'Chưa đồng bộ'
  syncProblem =
    'Chưa thể đồng bộ. Dữ liệu trên máy vẫn được giữ.' +
    (error.code ? ' (' + error.code + ')' : '')
  render()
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
  let linked
  try {
    linked = await relay.cloudReady(uid)
  } catch (error) {
    failed(error)
    return
  }
  env.folders = linked.folders
  const preview = new Set(linked.preview)
  pendingProjects = preview
  update(
    linked.local.filter((row) => preview.has(projectOf(row))),
    'Chờ đồng bộ',
  )
  unsubscribe = onSnapshot(
    group,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (quotaPaused) return
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
        if (!syncProblem) status = 'Chờ đồng bộ'
        render()
        return
      }
      let plan
      try {
        plan = planLocal(linked.local, snapshot.docs.map(decode))
      } catch (error) {
        failed(error)
        return
      }
      waiting = false
      const { visible, batches, conflict } = plan
      pendingProjects = new Set(batches.keys())
      syncProblem = conflict
        ? 'Cả hai bản đều đã thay đổi. Đang hiển thị bản Google. Đăng xuất để xem bản trên máy.'
        : ''
      update(
        visible,
        batches.size
          ? 'Đang đồng bộ'
          : conflict
            ? 'Có khác biệt'
            : 'Đã đồng bộ',
      )
      // Only a server snapshot (never the local write echo) confirms import.
      if (!batches.size && preview.size) {
        relay.confirmLocal(uid, [...preview]).catch(failed)
        preview.clear()
      }
      if (!batches.size || transferring) return
      transferring = true
      copyLocal(group, batches)
        .catch(failed)
        .finally(() => {
          transferring = false
        })
    },
    failed,
  )
}

let writes = Promise.resolve()
export function save(input) {
  const request = writes.then(() => commit(input))
  writes = request.catch(() => {})
  return request
}
function executeCommand(event) {
  const request = writes.then(async () => {
    if (quotaPaused) throw Error(quotaMessage)
    if (
      !env.shared.includes(event.project) ||
      !env.writable.includes(event.project) ||
      Date.now() - event.reported >= 20000 ||
      pendingProjects.has(event.project)
    )
      throw Error('Project not ready, expired or read only')
    const { item, existing } = prepare(
      rows,
      event.project,
      event.action,
      event.input,
      event.eventId,
      env.mac ? 'darwin' : 'win32',
    )
    const saved = existing || (await commit(item))
    // Firestore acknowledges the transaction before the listener necessarily
    // sees it. The next command must compare against the committed revision.
    if (!existing && env.mode === 'cloud') {
      const deadline = Date.now() + 6000
      while (
        !items.some(
          (row) => row.id === saved.id && row.revision >= saved.revision,
        )
      ) {
        if (Date.now() >= deadline)
          throw Error(
            'Write committed. Refresh project_status before sending any more changes.',
          )
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    }
    await share()
    return {
      saved: true,
      unchanged: !!existing,
      projectId: event.project,
      id: saved.id,
      type: saved.type,
      revision: saved.revision,
    }
  })
  writes = request.catch(() => {})
  return request
}
let importing = false
export async function importInbox(onConnections, busy = false) {
  if (!rows.length) return
  // A pending Firestore write or open file picker must not block local pings.
  if (importing || busy) {
    onConnections?.((await relay.sessions(true)).connections)
    return
  }
  importing = true
  try {
    const { events, connections } = await relay.sessions()
    onConnections?.(connections)
    for (const event of events) {
      if (event.type === 'command') {
        const result = await executeCommand(event).catch((error) => ({
          error: error.message.includes('409')
            ? 'Conflict. Read project_status again.'
            : error.code || error.message,
        }))
        await relay.ack(event.eventId, result)
        continue
      }
      if (quotaPaused || pendingProjects.has(event.project)) continue
      const old = items.find((r) => r.id === event.id)
      const permitted =
        env.shared.includes(event.project) &&
        rows.some((p) => p.type === 'project' && p.id === event.project)
      if (
        permitted &&
        !(env.mode === 'cloud' && duplicateSession(old, event)) &&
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
  if (quotaPaused)
    throw Object.assign(Error(quotaMessage), { code: quotaMessage })
  const item = {
    id: crypto.randomUUID(),
    ...input,
    time: Date.now(),
    revision: (input.revision || 0) + 1,
  }
  if (JSON.stringify(item).length >= 16000)
    throw Object.assign(Error(), {
      code: 'Nội dung quá dài. Hãy rút gọn trước khi lưu.',
    })
  if (
    item.type !== 'project' &&
    !rows.some((p) => p.type === 'project' && p.id === item.project)
  )
    throw Error('409')
  if (env.mode === 'cloud') {
    if (!group) throw Error('Chưa kết nối')
    if (pendingProjects.has(projectOf(item))) {
      throw Object.assign(Error(), {
        code: 'Hãy chờ dự án đồng bộ xong rồi lưu lại.',
      })
    }
    const ref = doc(group, item.id)
    await runTransaction(db, async (tx) => {
      if (
        [
          'job',
          'pipeline',
          'chat',
          'ability',
          'wire',
          'pushsub',
          'pushkey',
        ].includes(item.type)
      ) {
        const project = decode(await tx.get(doc(group, item.project)))
        if (!project || project.deleted || project.type !== 'project')
          throw Error('409')
      }
      const old = await tx.get(ref)
      if (
        [
          'job',
          'pipeline',
          'chat',
          'ability',
          'wire',
          'pushsub',
          'pushkey',
        ].includes(item.type) &&
        old.exists()
      ) {
        const before = decode(old)
        if (
          before.deleted ||
          before.type !== item.type ||
          before.project !== item.project
        )
          throw Error('409')
      }
      if ((old.data()?.revision || 0) + 1 !== item.revision) throw Error('409')
      tx.set(ref, { payload: JSON.stringify(item), revision: item.revision })
    }).catch((error) => {
      if (!exhausted(error)) throw error
      failed(error)
      throw Object.assign(Error(quotaMessage), { code: quotaMessage })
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
  return item
}
