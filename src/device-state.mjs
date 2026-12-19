// The existing per-device document is also a lease. A probe is sent only
// on startup, recovery or explicit refresh, never on each heartbeat.
export const heartbeat = 10 * 60_000
export const expiry = heartbeat + 2 * 60_000
export function freshDevice(device, mode, now = Date.now()) {
  const age = now - device.time
  const limit = mode === 'lan' ? 10500 : device.presence === 1 ? expiry : 60000
  return (
    !device.offline &&
    Number.isFinite(device.time) &&
    age >= -5000 &&
    age < limit
  )
}
export function deviceOnline(db, device, now = Date.now()) {
  const { mode, device: self } = db.env
  const local = device.id === self.id
  if (mode !== 'lan' && mode !== 'cloud') return local
  if (db.status !== 'Đã đồng bộ' || db.quotaPaused || db.waiting) return false
  if (mode === 'cloud' && globalThis.navigator?.onLine === false) return false
  return local || freshDevice(device, mode, now)
}
export function heartbeatDue(devices, id, lastSent, now) {
  return (
    now - lastSent >= heartbeat &&
    devices.some((d) => d.id !== id && freshDevice(d, 'cloud', now))
  )
}
