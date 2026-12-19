import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { build } from 'esbuild'
import { duplicateSession, exhausted, quotaMessage } from '../src/free.mjs'

test('default reports stay read-only and project mode has no direct metered API', () => {
  const manifest = JSON.parse(readFileSync('package.json'))
  assert.ok(manifest.build.files.includes('runner.cjs'))
  assert.ok(manifest.build.files.includes('project-codex.cjs'))
  assert.doesNotMatch(
    readFileSync('project-codex.cjs', 'utf8'),
    /dangerously-bypass|api\.openai\.com|api\.anthropic\.com/,
  )
  for (const file of [
    'main.cjs',
    'runner.cjs',
    'preload.cjs',
    'src/studio.js',
    'src/auto.mjs',
    'src/chat.js',
    'src/app.js',
  ])
    assert.doesNotMatch(
      readFileSync(file, 'utf8'),
      /armReceiver|runAnalysis|workspace-write|dangerously-bypass|hub:arm:|api\.openai\.com|api\.anthropic\.com/,
    )
})

test('only unchanged progress in the same session, project and platform can be skipped', () => {
  const a = {
    id: randomUUID(),
    type: 'session',
    agent: 'Codex',
    project: randomUUID(),
    name: 'Audit',
    os: 'win32',
    state: 'working',
    platform: 'Android',
    files: ['ui.kt'],
  }
  assert.equal(
    duplicateSession(a, { ...a, eventId: randomUUID(), reported: Date.now() }),
    true,
  )
  for (const change of [
    { id: randomUUID() },
    { project: randomUUID() },
    { type: 'task' },
    { agent: 'Claude Code' },
    { os: 'darwin' },
    { state: 'done' },
    { platform: 'iOS' },
    { name: 'New' },
    { files: ['test.kt'] },
  ])
    assert.equal(duplicateSession(a, { ...a, ...change }), false)
})

test('Firestore throttle pauses reads and writes without losing the visible project or claiming a save', async () => {
  assert.ok(exhausted({ code: 'firestore/resource-exhausted' }))
  assert.equal(exhausted({ code: 'permission-denied' }), false)
  const project = {
    id: randomUUID(),
    type: 'project',
    revision: 2,
    name: 'Keep',
  }
  const data = { payload: JSON.stringify(project), revision: 2 }
  let writes = 0,
    stopped = 0,
    snapshots
  globalThis.relay = {
    init: async () => ({ mode: 'cloud', config: {} }),
    cloudReady: async () => ({ folders: {}, local: [], preview: [] }),
  }
  globalThis.testDatabase = {
    listen: (_, opts, callback) => {
      snapshots = callback
      return () => stopped++
    },
    commit: async () => {
      writes++
      throw Object.assign(Error('quota'), { code: 'resource-exhausted' })
    },
  }
  try {
    const bundle = await build({
      entryPoints: ['src/store.js'],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      plugins: [
        {
          name: 'offline-firebase',
          setup(b) {
            b.onResolve({ filter: /^firebase\// }, (args) => ({
              path: args.path,
              namespace: 'fake',
            }))
            b.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({
              contents: `
          export const initializeApp=()=>({}),getFirestore=()=>({}),collection=()=>({}),doc=()=>({}),
          onSnapshot=globalThis.testDatabase.listen,runTransaction=globalThis.testDatabase.commit,
          indexedDBLocalPersistence={},GoogleAuthProvider={},signInWithCredential=()=>{},signOut=()=>{},
          initializeAuth=()=>({authStateReady:async()=>{},currentUser:{uid:'test',email:'test@example.invalid'}})
        `,
            }))
          },
        },
      ],
    })
    const store = await import(
      'data:text/javascript;base64,' +
        Buffer.from(bundle.outputFiles[0].contents).toString('base64')
    )
    await store.start(() => {})
    snapshots({
      metadata: {},
      docs: [{ id: project.id, exists: () => true, data: () => data }],
    })
    assert.equal(store.rows[0].name, 'Keep')
    for (let i = 0; i < 2; i++)
      await assert.rejects(store.save({ ...project, name: 'Not saved' }), {
        message: quotaMessage,
      })
    assert.equal(stopped, 1)
    assert.equal(writes, 1)
    assert.equal(store.quotaPaused, true)
    assert.equal(store.status, 'Tạm dừng đồng bộ')
    snapshots({ metadata: {}, docs: [] })
    assert.equal(store.rows[0].name, 'Keep')
  } finally {
    delete globalThis.relay
    delete globalThis.testDatabase
  }
})
