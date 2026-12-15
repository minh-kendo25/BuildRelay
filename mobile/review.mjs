import { collection, doc, runTransaction } from 'firebase/firestore'
import { decode } from '../src/migration.mjs'
import { transition } from '../src/workflow.mjs'
export async function review(db, uid, job, op, stillSignedIn) {
  if (
    !['approve', 'cancel'].includes(op) ||
    !['pending', 'ready'].includes(job.state)
  )
    throw Error('409')
  const group = collection(db, 'users', uid, 'items')
  return runTransaction(db, async (tx) => {
    const ref = doc(group, job.id)
    const [snapshot, parent] = await Promise.all([
      tx.get(ref),
      tx.get(doc(group, job.project)),
    ])
    const fresh = decode(snapshot),
      p = decode(parent)
    if (
      !stillSignedIn() ||
      p?.type !== 'project' ||
      p.deleted ||
      fresh?.project !== job.project ||
      fresh.state !== job.state
    )
      throw Error('409')
    const item = {
      ...transition(fresh, op, { revision: job.revision }),
      time: Date.now(),
      revision: job.revision + 1,
    }
    tx.set(ref, { payload: JSON.stringify(item), revision: item.revision })
    return item
  })
}
