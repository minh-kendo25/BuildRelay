import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { initializeApp } from 'firebase/app'
import {
  connectFirestoreEmulator,
  getFirestore,
  doc,
  setDoc,
  getDocFromServer,
  terminate,
  runTransaction,
} from 'firebase/firestore'
import { decode } from '../src/migration.mjs'
import { makeJob, transition } from '../src/workflow.mjs'
import { review } from '../mobile/review.mjs'
const host = process.env.FIRESTORE_EMULATOR_HOST
test(
  'phone approval, competing desktops, wrong account and deleted project',
  { skip: !host },
  async (t) => {
    assert.match(host, /^127\.0\.0\.1:\d+$/)
    const uid = randomUUID()
    function connect(user) {
      const db = getFirestore(
        initializeApp({ projectId: 'demo-buildrelay' }, randomUUID()),
      )
      connectFirestoreEmulator(db, '127.0.0.1', Number(host.split(':')[1]), {
        mockUserToken: { sub: user, user_id: user, email_verified: true },
      })
      t.after(() => terminate(db))
      return db
    }
    const phone = connect(uid),
      pc = connect(uid),
      mac = connect(uid),
      other = connect(randomUUID())
    const parent = {
      id: randomUUID(),
      name: 'Product',
      revision: 1,
      type: 'project',
    }
    const job = {
      ...makeJob({
        project: parent.id,
        os: 'darwin',
        platform: 'iOS',
        agent: 'Claude Code',
        name: 'Verify',
      }),
      id: randomUUID(),
      time: Date.now(),
      revision: 1,
    }
    const ref = (db, id) => doc(db, 'users', uid, 'items', id)
    const payload = (row) => ({
      payload: JSON.stringify(row),
      revision: row.revision,
    })
    await setDoc(ref(pc, parent.id), payload(parent))
    await setDoc(ref(pc, job.id), payload(job))
    await assert.rejects(
      review(other, uid, job, 'approve', () => true),
      { code: 'permission-denied' },
    )
    const approved = await review(phone, uid, job, 'approve', () => true)
    await assert.rejects(review(phone, uid, job, 'cancel', () => true))
    const claim = (db) =>
      runTransaction(db, async (tx) => {
        const r = ref(db, job.id)
        const actual = decode(await tx.get(r))
        const next = transition(actual, 'claim', {
          agent: 'Claude Code',
          os: 'darwin',
          sessionId: randomUUID(),
          revision: approved.revision,
        })
        tx.set(r, payload({ ...next, revision: approved.revision + 1 }))
      })
    const attempts = await Promise.allSettled([claim(mac), claim(pc)])
    assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal(
      decode(await getDocFromServer(ref(phone, job.id))).state,
      'running',
    )
    const next = { ...job, id: randomUUID() }
    await setDoc(ref(pc, next.id), payload(next))
    await setDoc(
      ref(pc, parent.id),
      payload({ ...parent, revision: 2, deleted: true }),
    )
    await assert.rejects(review(phone, uid, next, 'approve', () => true))
  },
)
