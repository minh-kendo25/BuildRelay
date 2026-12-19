import { heartbeatDue } from './device-state.mjs'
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
const app = env.mode === 'lan' ? null : initializeApp(env.config)
const auth =
  app && initializeAuth(app, { persistence: indexedDBLocalPersistence })
const db = app && getFirestore(app)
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
    auth ||
      initializeAuth(initializeApp(env.config), {
        persistence: indexedDBLocalPersistence,
      }),
    GoogleAuthProvider.credential(token),
  )
  await writes
  await relay.switchMode('cloud', id, user.uid)
}
export async function local() {
  if (env.mode === 'cloud') await signOut(auth)
  await relay.switchMode('local')
}
let lastConfirmed = null
export function snapshot() {
  return {
    source: env.mode,
    scope,
    syncedAt: lastConfirmed,
    publishedAt: new Date().toISOString(),
    syncStatus: status,
    devices,
    items: rows,
  }
}
export function share() {
  if (env.mcp) return relay.publish(snapshot())
}
export let devices = []
let lastSent = 0,
  lastTick = Date.now(),
  reconnect = false,
  closing = false
let lastCloudCheck = 0
const lastProbes = new Map()
let syncingDevice = false,
  started = false,
  refreshTimer
function scheduleDevice() {
  if (env.mode !== 'cloud' || waiting || quotaPaused || !env.device) return
  if (closing || refreshTimer) return
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    announce().catch(() => {})
  }, 1300)
}
export async function announce(probe = false, rename = false) {
  if (env.mode === 'lan') {
    if (!pending) return
    await pending
    pending = poll()
    return pending
  }
  if (
    env.mode !== 'cloud' ||
    waiting ||
    quotaPaused ||
    !env.device ||
    closing ||
    globalThis.navigator?.onLine === false ||
    syncingDevice
  )
    return
  const now = Date.now()
  if (probe && now - lastCloudCheck < 30000) return 'cooldown'
  const others = devices.filter(
    (d) =>
      d.id !== env.device.id &&
      d.probe &&
      d.probe > now - 30000 &&
      d.probe <= now + 5000 &&
      lastProbes.get(d.id) !== d.probe,
  )
  const handshake = !started || reconnect
  if (
    !rename &&
    !probe &&
    !handshake &&
    !others.length &&
    !heartbeatDue(devices, env.device.id, lastSent, now)
  )
    return
  syncingDevice = true
  try {
    const device = await relay.deviceInfo()
    const old = devices.find((d) => d.id === device.id)
    if (closing) return
    const result = await save({
      ...device,
      presence: 1,
      type: 'device',
      revision: old?.revision || 0,
      probe: probe || handshake ? now : 0,
    })
    if (probe) lastCloudCheck = now
    started = true
    reconnect = false
    lastSent = now
    for (const other of others) lastProbes.set(other.id, other.probe)
    return result
  } finally {
    syncingDevice = false
  }
}
export function watchPresence() {
  if (env.mode !== 'cloud' || !env.device) return
  const refresh = () => {
    if (closing || waiting || quotaPaused) return
    const now = Date.now()
    if (now - lastTick > 90000) reconnect = true
    lastTick = now
    if (status === 'Đã đồng bộ') announce().catch(() => {})
  }
  setInterval(refresh, 30000)
  window.addEventListener('offline', () => {
    reconnect = true
    render()
  })
  window.addEventListener('online', () => {
    reconnect = true
    refresh()
    render()
  })
  relay.onDeviceClosing(async () => {
    closing = true
    const old = devices.find((d) => d.id === env.device.id)
    if (
      !old ||
      waiting ||
      quotaPaused ||
      status !== 'Đã đồng bộ' ||
      globalThis.navigator?.onLine === false
    )
      return
    await save({ ...old, presence: 1, offline: true, probe: 0 })
  })
}
export function destination(id) {
  return devices.find((d) => d.id === id)
}
export function addressed(row) {
  return !row.deviceId || row.deviceId === env.device?.id
}
export function destinations() {
  return Object.fromEntries(
    devices.map((d) => [
      d.id,
      d.name.endsWith(' · ' + d.id.slice(0, 5))
        ? d.name
        : d.name + ' · ' + d.id.slice(0, 5),
    ]),
  )
}
function update(list, message) {
  if (env.mode === 'cloud') {
    devices = list.filter((r) => r.type === 'device' && !r.deleted)
    scheduleDevice()
  }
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
  if (!message || status === 'Đã đồng bộ') lastConfirmed = new Date().toISOString()
  share()
  render()
}
async function poll() {
  clearTimeout(nextPoll)
  try {
    if (env.mode === 'lan') {
      const packet = await relay.lanSync(null, etag)
      etag = packet.etag
      devices = packet.devices.map((d) => ({ ...d, time: Date.now() - d.age }))
      if (packet.result || status !== 'Đã đồng bộ')
        update(packet.result || items)
      else {
        const routes = JSON.stringify(
          devices.map(({ id, name, reports, codexProjects, receiverEpochs, iphoneDebug, version, downloadedVersion }) => [
            version, downloadedVersion,
            iphoneDebug,
            receiverEpochs,
            id,
            name,
            reports,
            codexProjects,
          ]),
        )
        if (routes !== lastRoutes) {
          lastRoutes = routes
          share()
          document.dispatchEvent(new Event('routes'))
        }
        document.dispatchEvent(new Event('devices'))
      }
      return
    }
    const data = await relay.fetchHost(null, etag)
    if (data) {
      etag = data.etag
      update(data.result)
    } else if (status !== 'Đã đồng bộ') update(items)
  } catch {
    if (status !== 'Mất kết nối') {
      status = 'Mất kết nối'
      share()
      render()
    }
  } finally {
    nextPoll = setTimeout(
      () => {
        pending = poll()
      },
      env.mode === 'lan' ? 3000 : 7000,
    )
  }
}
let transferring = false,
  lastRoutes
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
    share()
    render()
    return
  }
  status = 'Chưa đồng bộ'
  share()
  syncProblem =
    'Chưa thể đồng bộ. Dữ liệu trên máy vẫn được giữ.' +
    (error.code ? ' (' + error.code + ')' : '')
  render()
}
export async function start(fn) {
  render = fn
  if (env.mode === 'local') return update(env.local)
  if (env.mode === 'host' || env.mode === 'lan') {
    scope = env.mode === 'lan' ? 'lan:' + env.roomId : env.host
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
        if (!snapshot.metadata.fromCache && !waiting) return
        if (!syncProblem && status !== 'Chờ đồng bộ') {
          status = 'Chờ đồng bộ'
          share()
        }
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
      ['dispatch', 'acknowledge_report'].includes(event.action) &&
      (waiting || status !== 'Đã đồng bộ')
    )
      throw Error('Waiting for sync')
    if (
      !env.shared.includes(event.project) ||
      !env.writable.includes(event.project) ||
      Date.now() - event.reported >= 20000 ||
      pendingProjects.has(event.project)
    )
      throw Error('Project not ready, expired or read only')
    if (
      [
        'reply_chat',
        'claim_chat',
        'claim_job',
        'job_progress',
        'finish_job',
      ].includes(event.action) &&
      !addressed(
        rows.find(
          (r) => r.id === (event.input.jobId || event.input.messageId),
        ) || {},
      )
    )
      throw Error('Wrong destination device')
    const { item, existing } = prepare(
      rows,
      event.project,
      event.action,
      event.input,
      event.eventId,
      env.mac ? 'darwin' : 'win32',
      env.device?.id,
      devices,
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
      ...(event.action === 'request_job' && !saved.projectRun
        ? {projectRun:false, state:saved.state, routing:'manual'} : {}),
      ...(saved.projectRun
        ? { projectRun: true, deviceId: saved.deviceId, state: saved.state }
        : {}),
      ...(saved.relayReport
        ? {
            state: saved.state,
            deviceId: saved.deviceId,
            platform: saved.platform,
            acknowledged: !!saved.acknowledgedAt,
          }
        : {}),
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
    item.type !== 'device' &&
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
          'channel',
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
        item.type === 'device' &&
        (item.id !== env.device.id ||
          (old.exists() && decode(old).type !== 'device'))
      )
        throw Error('409')
      if (
        [
          'job',
          'pipeline',
          'chat',
          'channel',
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
  } else if (env.mode === 'host' || env.mode === 'lan') {
    if (env.mode === 'lan') await relay.lanSync(item, etag)
    else await relay.fetchHost(item)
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
