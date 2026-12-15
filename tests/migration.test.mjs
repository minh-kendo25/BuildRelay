import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { initializeApp } from 'firebase/app'
import {
  connectFirestoreEmulator,
  getFirestore,
  collection,
  getDocsFromServer,
  doc,
  setDoc,
  terminate,
} from 'firebase/firestore'
import { planLocal, copyLocal, decode } from '../src/migration.mjs'

const project = {
  id: randomUUID(),
  type: 'project',
  name: 'App',
  revision: 7,
  time: 800,
}
const child = (type, platform) => ({
  id: randomUUID(),
  type,
  platform,
  name: type,
  revision: 3,
  project: project.id,
  time: 900,
})
const local = [
  child('task', 'Chung'),
  child('build', 'Android'),
  child('build', 'iOS'),
  child('session', 'iOS'),
  ...Array.from({ length: 17 }, () => child('note', 'Chung')),
  project,
]
const sameName = { ...project, id: randomUUID() }

test('a new project retains child IDs, time and both builds even if a name matches', () => {
  const plan = planLocal(local, [sameName])
  assert.equal(plan.visible.length, local.length + 1)
  assert.equal(plan.batches.size, 1)
  assert.equal(plan.batches.get(project.id)[0], project)
  assert.deepEqual(
    plan.visible.filter((i) => i.type === 'build').map((i) => i.platform),
    ['Android', 'iOS'],
  )
})

test('a remote deletion hides all local children and is never re-imported', () => {
  const plan = planLocal(local, [{ ...project, deleted: true }])
  assert.equal(plan.batches.size, 0)
  assert.equal(plan.visible.length, 1)
  assert.ok(plan.visible[0].deleted)
})

const host = process.env.FIRESTORE_EMULATOR_HOST
test(
  'Firestore import resumes, honors independent revisions, deletes and concurrent edits',
  { skip: !host },
  async (t) => {
    assert.match(host, /^127\.0\.0\.1:\d+$/)
    const db = getFirestore(initializeApp({ projectId: 'demo-buildrelay' }))
    connectFirestoreEmulator(db, '127.0.0.1', Number(host.split(':')[1]), {
      mockUserToken: { sub: 'user1', user_id: 'user1', email_verified: true },
    })
    t.after(() => terminate(db))
    const group = collection(db, 'users', 'user1', 'items')
    const list = async () => (await getDocsFromServer(group)).docs.map(decode)
    const save = (row) =>
      setDoc(doc(group, row.id), {
        payload: JSON.stringify(row),
        revision: row.revision,
      })
    await save({ ...sameName, revision: 1 })
    const stale = planLocal(local, await list()).batches
    const first = new Map([[project.id, stale.get(project.id).slice(0, 9)]])
    await copyLocal(group, first)
    assert.equal((await list()).length, 10)
    const left = planLocal(local, await list()).batches
    // A write rejected by the deployed rules must leave the first chunk
    // intact. Retry from a fresh server snapshot with the valid local data.
    const invalid = left
      .get(project.id)
      .map((row, index) =>
        index === 0 ? { ...row, detail: 'x'.repeat(16001) } : row,
      )
    await assert.rejects(copyLocal(group, new Map([[project.id, invalid]])), {
      code: 'permission-denied',
    })
    assert.equal((await list()).length, 10)
    const resumed = planLocal(local, await list()).batches
    await copyLocal(group, resumed)
    await copyLocal(group, stale)
    const remote = await list()
    assert.equal(remote.length, local.length + 1)
    const one = remote.find((i) => i.id === project.id)
    assert.equal(one.time, project.time)
    assert.equal(one.revision, 1)
    assert.equal(one._local.revision, 7)
    assert.equal(planLocal(local, remote).batches.size, 0)
    for (const row of local) {
      const entry = remote.find((i) => i.id === row.id)
      assert.equal(entry.project, row.project)
      assert.equal(entry.platform, row.platform)
      assert.equal(entry.revision, 1)
    }
    const updated = [{ ...project, revision: 8, name: 'Updated offline' }]
    await copyLocal(group, planLocal(updated, remote).batches)
    const edited = (await list()).find((i) => i.id === project.id)
    assert.equal(edited.revision, 2)
    assert.equal(edited.name, 'Updated offline')
    const newer = [{ ...project, revision: 9, name: 'Conflicting edit' }]
    const race = planLocal(newer, [edited]).batches
    await save({ ...edited, revision: 3, name: 'From Mac' })
    await copyLocal(group, race)
    const after = await list()
    assert.equal(after.find((i) => i.id === project.id).name, 'From Mac')
    assert.equal(planLocal(newer, after).conflict, true)
    const task = remote.find((i) => i.type === 'task')
    await save({ ...task, revision: 2, deleted: true })
    await copyLocal(group, stale)
    assert.equal(planLocal(local, await list()).batches.size, 0)
    const more = planLocal([child('note', 'Chung')], await list()).batches
    await save({ ...edited, revision: 4, deleted: true })
    await copyLocal(group, more)
    assert.equal((await list()).length, remote.length)
    assert.equal(planLocal(local, await list()).batches.size, 0)
    const bad = { ...project, id: randomUUID(), name: 'x'.repeat(16001) }
    const good = { ...project, id: randomUUID() }
    await assert.rejects(
      copyLocal(group, planLocal([bad, good], await list()).batches),
      { code: 'permission-denied' },
    )
    const final = await list()
    assert.ok(final.some((row) => row.id === good.id))
    assert.ok(!final.some((row) => row.id === bad.id))
  },
)
