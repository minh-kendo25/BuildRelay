const { randomUUID } = require('node:crypto')

// Preference is independent of a live write grant. Switching a connection off
// always destroys the grant. An existing read-only connection stays read-only.
function accessState(settings) {
  const shared = [...settings.shared]
  const writable = shared.filter((id) => settings.grants[id])
  const readOnly = new Set(settings.readOnly ?? [])
  for (const id of shared) {
    if (settings.grants[id]) readOnly.delete(id)
    else readOnly.add(id)
  }
  return { shared, mcp: shared.length > 0, writable, readOnly: [...readOnly] }
}
function changeAccess(settings, id, key, enabled) {
  if (typeof enabled !== 'boolean' || !['sharing', 'writing'].includes(key))
    throw Error('Invalid access setting')
  const state = accessState(settings)
  const shared = new Set(state.shared)
  const readOnly = new Set(state.readOnly)
  if (key === 'sharing') {
    if (enabled) shared.add(id)
    else shared.delete(id)
  } else {
    if (enabled) readOnly.delete(id)
    else readOnly.add(id)
  }
  const grants = { ...settings.grants }
  if (shared.has(id) && !readOnly.has(id)) grants[id] ??= randomUUID()
  else delete grants[id]
  return {
    shared: [...shared],
    mcp: shared.size > 0,
    readOnly: [...readOnly],
    grants,
  }
}
module.exports = { accessState, changeAccess }
