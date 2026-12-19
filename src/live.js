import i18n from '../locale.cjs'
const { tr } = i18n
import * as db from './store'
import { runnable } from './studio-model.mjs'
const running = new Map(),
  links = new Map(),
  logs = new Map()
const row = (id) => db.rows.find((r) => r.id === id)
function paint(id, text) {
  logs.set(id, text)
  const node = document.getElementById('log-' + id)
  if (node && node.textContent !== text) {
    const end = node.scrollTop + node.clientHeight >= node.scrollHeight - 20
    node.textContent = text
    if (end) node.scrollTop = node.scrollHeight
  }
}
function close(id) {
  const link = links.get(id)
  links.delete(id)
  link?.peer.close()
}
async function connect(run, wire) {
  const id = run.id
  close(id)
  const peer = new RTCPeerConnection({
    iceServers:
      db.env?.mode === 'lan' ? [] : [{ urls: 'stun:stun.l.google.com:19302' }],
  })
  const link = {
    peer,
    nonce: wire?.nonce || crypto.randomUUID(),
    sender: !!wire,
    created: Date.now(),
  }
  links.set(id, link)
  const channel = (c) => {
    if (link.channel || c.label !== 'terminal') return c.close()
    link.channel = c
    if (!wire) {
      c.onmessage = (e) => {
        if (links.get(id) === link && typeof e.data === 'string')
          paint(id, e.data.slice(-7000))
      }
      c.onopen = () => paint(id, tr('Đã kết nối · Đang chờ log…'))
    }
  }
  peer.ondatachannel = (e) => channel(e.channel)
  try {
    if (wire)
      await peer.setRemoteDescription({ type: 'offer', sdp: wire.offer })
    else channel(peer.createDataChannel('terminal'))
    await peer.setLocalDescription(
      wire ? await peer.createAnswer() : await peer.createOffer(),
    )
    if (peer.iceGatheringState !== 'complete')
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 4500)
        peer.onicegatheringstatechange = () => {
          if (peer.iceGatheringState === 'complete') {
            clearTimeout(timer)
            resolve()
          }
        }
      })
    if (links.get(id) !== link || row(id)?.state !== 'running') return
    const sdp = peer.localDescription.sdp
    if (wire) await db.save({ ...wire, answer: sdp })
    else {
      const prev = row(run.wire)
      if (prev && (prev.type !== 'wire' || prev.run !== id))
        throw Error('Invalid signal')
      await db.save({
        id: run.wire,
        revision: prev?.revision || 0,
        type: 'wire',
        project: run.project,
        run: id,
        nonce: link.nonce,
        offer: sdp,
      })
    }
  } catch (e) {
    close(id)
    throw e
  }
}
async function signal(run, local) {
  const wire = row(run.wire)
  if (
    !wire ||
    wire.type !== 'wire' ||
    wire.project !== run.project ||
    wire.run !== run.id ||
    !wire.offer ||
    Date.now() - wire.time > 40000
  )
    return
  const link = links.get(run.id)
  if (
    local &&
    !wire.answer &&
    link?.nonce !== wire.nonce &&
    local.accepted !== wire.nonce
  ) {
    local.accepted = wire.nonce
    void connect(run, wire).catch(() => {})
  } else if (
    !local &&
    link &&
    !link.sender &&
    link.nonce === wire.nonce &&
    wire.answer &&
    link.peer.signalingState === 'have-local-offer'
  ) {
    await link.peer.setRemoteDescription({ type: 'answer', sdp: wire.answer })
  }
}
export async function allow(project, kind, scheme, platform) {
  const scope = db.scope
  const ticket = await relay.allowRun(scope, project, kind, scheme, platform)
  if (!ticket) return
  try {
    const item = await db.save({
      ...ticket,
      name: kind === 'LOG' ? tr('Theo dõi log') : kind,
      type: 'pipeline',
      deviceId: db.env.device.id,
      deviceName: db.env.device.name,
      state: 'armed',
      wire: crypto.randomUUID(),
    })
    running.set(item.id, { ticket, scope, seen: false })
    return item
  } catch (e) {
    await relay.forgetRun(ticket.id)
    throw e
  }
}
export const localRun = (id) => running.has(id)
export const logOf = (run) => logs.get(run.id) || run.log || tr('Đang chờ đầu ra…')
export async function watch(run) {
  if (run.state !== 'running' || localRun(run.id) || !run.wire) return
  paint(run.id, tr('Đang kết nối trực tiếp…'))
  try {
    await connect(run)
  } catch {
    paint(run.id, tr('Chưa kết nối được. Thử lại khi cả hai máy đang mở.'))
  }
}
export async function command(run, op) {
  if (op === 'watch') return watch(run)
  if (op === 'start' && run.state === 'armed' && Date.now() < run.expires)
    return db.save({ ...run, state: 'ready' })
  if (op === 'stop' && ['armed', 'running', 'ready'].includes(run.state)) {
    if (localRun(run.id)) await relay.stopRun(run.id)
    await db.save({ ...run, state: 'cancelled' })
  }
}
async function clear(id, run) {
  running.delete(id)
  close(id)
  logs.delete(id)
  await relay.forgetRun(id)
  const wire = row(run?.wire)
  if (wire?.type === 'wire' && wire.run === id && wire.offer && !db.quotaPaused)
    await db.save({ ...wire, offer: '', answer: '' }).catch(() => {})
}
async function advance(id, local) {
  const { ticket, scope } = local
  const run = row(id)
  if (
    scope !== db.scope ||
    (!run && local.seen) ||
    (run && run.project !== ticket.project)
  )
    return clear(id)
  if (!run) {
    if (ticket.expires <= Date.now()) return clear(id)
    return
  }
  if (
    ticket.kind !== run.kind ||
    ticket.os !== run.os ||
    ticket.platform !== run.platform
  )
    return clear(id)
  local.seen = true
  if (run.state === 'cancelled' && local.started) {
    await relay.stopRun?.(id)
    const status = await relay.runStatus(id)
    if (status?.log && !db.quotaPaused) await db.save({ ...run, log: status.log.slice(-2000) })
    await clear(id, run)
    return
  }
  if (!['armed', 'ready', 'running'].includes(run.state)) return clear(id, run)
  if (!local.started && Date.now() >= ticket.expires) {
    await db.save({ ...run, state: 'cancelled' })
    return clear(id, run)
  }
  if (!local.started && runnable(ticket, run)) {
    const current = await db.save({ ...run, state: 'running' })
    local.started = current.revision
    local.pendingStart = true
  }
  const fresh = row(id)
  if (!fresh || !local.started || fresh.revision < local.started) return
  if (fresh.state !== 'running' || fresh.project !== ticket.project ||
      fresh.deviceId !== db.env.device.id || scope !== db.scope ||
      fresh.os !== ticket.os || fresh.kind !== ticket.kind || fresh.platform !== ticket.platform)
    return clear(id, fresh)
  if (local.pendingStart) {
    if (db.waiting || db.quotaPaused || (db.status && !['Đã đồng bộ','Trên máy này'].includes(db.status))) return
    local.pendingStart = false
    try {
      if (fresh.revision !== local.started || Date.now() >= ticket.expires) throw Error()
      await relay.startRun(id, scope)
      return
    } catch {
      local.failed = tr('Không khởi chạy được. Kiểm tra quyền, thời hạn và thư mục.')
    }
  }
  const status = local.failed ? null : await relay.runStatus(id)
  if (!status) {
    await db.save({ ...fresh, state:'failed', log:local.failed || tr('Mất trạng thái tiến trình. Kiểm tra máy nhận trước khi thử lại.') })
    return clear(id, fresh)
  }
  const { state, log } = status
  if (log) paint(id, log)
  const link = links.get(id)
  if (
    link?.channel?.readyState === 'open' &&
    link.channel.bufferedAmount < 16384 &&
    log &&
    link.last !== log
  ) {
    link.channel.send(log)
    link.last = log
  }
  if (state === 'running') {
    await signal(run, local)
    return
  }
  const final = await db.save({ ...fresh, state, log: (log || '').slice(-2000) })
  await clear(id, run)
  return final
}
let busy = false
export async function tick() {
  if (busy) return
  busy = true
  try {
    for (const [id, link] of links) {
      const run = row(id)
      if (!run || run.state !== 'running') {
        close(id)
        logs.delete(id)
      } else if (!link.sender) {
        if (
          Date.now() - link.created > 20000 &&
          link.channel?.readyState !== 'open'
        ) {
          close(id)
          paint(
            id,
            tr('Mạng không cho kết nối trực tiếp hoặc máy đích đã tắt. Log cuối sẽ hiện khi chạy xong.'),
          )
        } else await signal(run).catch(() => close(id))
      }
    }
    for (const [id, local] of running) {
      if (db.quotaPaused && row(id)?.state !== 'cancelled') continue
      if (Date.now() < (local.retry || 0)) continue
      try {
        await advance(id, local)
      } catch {
        local.retry = Date.now() + 10000
      }
    }
  } finally {
    busy = false
  }
}
