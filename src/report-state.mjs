import { transition } from './workflow.mjs'

const hour = 60 * 60 * 1000

// This is a view of the last committed update, never a timeout on the worker.
export function reportState(row, now = Date.now()) {
  const age = now - row.time
  const status = row.autoFailed ? 'failed' : row.state
  if (['ready', 'running'].includes(status) && age >= hour / 2) return 'quiet'
  if (
    status === 'cancelled' ||
    (status === 'failed' && age >= hour) ||
    (status === 'done' && age >= 24 * hour)
  )
    return 'history'
  return status
}

export function closeQuiet(row, revision, now = Date.now()) {
  if (
    !row ||
    row.deleted ||
    row.revision !== revision ||
    !['job', 'chat'].includes(row.type) ||
    reportState(row, now) !== 'quiet'
  )
    throw Error('409')
  return row.type === 'job'
    ? transition(row, 'cancel', { revision })
    : { ...row, state: 'cancelled' }
}
