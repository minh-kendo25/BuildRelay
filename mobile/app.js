import i18n from '../locale.cjs'
const { tr } = i18n
i18n.setLanguage(navigator.language?.startsWith('vi') ? 'vi' : 'en')
for (const node of document.querySelectorAll('title, h1, p, button')) {
  if (!node.childElementCount) node.textContent = tr(node.textContent)
}
for (const node of document.querySelectorAll('[aria-label]')) {
  node.setAttribute('aria-label', tr(node.getAttribute('aria-label')))
}
import { enablePhone } from './phone'
import { doc, runTransaction } from 'firebase/firestore'
import config from '../firebase-config.json'
import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  GoogleAuthProvider,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import { collection, getFirestore, onSnapshot } from 'firebase/firestore'
import { decode } from '../src/migration.mjs'
import { review } from './review.mjs'
import { visible, card } from './view.mjs'
const app = initializeApp(config, 'phone')
const auth = initializeAuth(app, {
  persistence: browserSessionPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
})
const db = getFirestore(app)
const $ = (s) => document.querySelector(s)
let rows = [],
  filter = '',
  tab = 'job',
  disconnect,
  timer,
  owner,
  online = false
const error = (s) => ($('#error').textContent = s)
function notice(text, notify = false) {
  clearTimeout(timer)
  $('output').textContent = text
  timer = setTimeout(() => ($('output').textContent = ''), 4400)
  if (
    notify &&
    'Notification' in window &&
    Notification.permission === 'granted' &&
    sessionStorage.alerts === 'yes'
  )
    try {
      new Notification('BuildRelay', { body: text })
    } catch {}
}
function draw() {
  const projects = rows.filter((p) => p.type === 'project')
  if (!projects.some((p) => p.id === filter)) filter = ''
  $('#filter').replaceChildren(
    new Option(tr('Tất cả dự án'), ''),
    ...projects.map((p) => new Option(p.name, p.id)),
  )
  $('#filter').value = filter
  const list = rows.filter((r) => !filter || r.project === filter)
  for (const button of document.querySelectorAll('nav button')) {
    button.classList.toggle('on', button.dataset.tab === tab)
    if (button.dataset.tab === 'job')
      button.textContent =
        tr('Giao việc · ') +
        list.filter((r) => r.type === 'job' && r.state === 'pending').length
  }
  const feed = list
    .filter((r) => r.type === tab || (tab === 'build' && r.type === 'pipeline'))
    .sort(
      (a, b) => Number(b.state === 'pending') - Number(a.state === 'pending'),
    )
  $('#feed').innerHTML =
    feed.map((r) => card(r, rows)).join('') ||
    tr('<p>Chưa có dữ liệu trong mục này.</p>')
  for (const button of document.querySelectorAll('[data-op]'))
    button.disabled = !online
}
$('#filter').onchange = (e) => {
  filter = e.target.value
  draw()
}
$('nav').onclick = (e) => {
  if (e.target.dataset.tab) {
    tab = e.target.dataset.tab
    draw()
  }
}
$('#login').onclick = async () => {
  $('#login').disabled = true
  try {
    await signInWithRedirect(auth, new GoogleAuthProvider())
  } catch {
    error(tr('Không kết nối được Google. Hãy mở bằng Safari hoặc Chrome.'))
    $('#login').disabled = false
  }
}
const stopPush = enablePhone(db, () => ({ owner, rows, online }), notice)
$('#logout').onclick = async () => {
  if (localStorage.pushId)
    await stopPush().catch(() => notice(tr('Kiểm tra lại quyền thông báo.')))
  await signOut(auth).catch(() => error(tr('Không đăng xuất được.')))
}
$('#feed').onclick = async (e) => {
  const op = e.target.dataset.op
  if (owner && online && ['startRun', 'stopRun'].includes(op)) {
    const { id, rev } = e.target.closest('article').dataset
    const row = rows.find((r) => r.type === 'pipeline' && r.id === id)
    const uid = owner
    if (
      !row ||
      !confirm(
        (op === 'startRun' ? tr('Chạy ') : tr('Dừng ')) +
          row.kind +
          ' · ' +
          row.platform +
          '?',
      )
    )
      return
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'users', uid, 'items', id)
        const r = decode(await tx.get(ref))
        const p = decode(
          await tx.get(doc(db, 'users', uid, 'items', row.project)),
        )
        if (
          uid !== owner ||
          !p ||
          p.deleted ||
          p.type !== 'project' ||
          !r ||
          r.deleted ||
          r.project !== row.project ||
          r.type !== 'pipeline' ||
          r.revision !== Number(rev) ||
          !(op === 'startRun'
            ? r.state === 'armed' && Date.now() < r.expires
            : ['ready', 'running', 'armed'].includes(r.state))
        )
          throw Error()
        const next = {
          ...r,
          state: op === 'startRun' ? 'ready' : 'cancelled',
          time: Date.now(),
          revision: r.revision + 1,
        }
        tx.set(ref, { revision: next.revision, payload: JSON.stringify(next) })
      })
      notice(tr('Đã gửi yêu cầu'))
    } catch {
      notice(tr('Không lưu được. Kiểm tra lại trạng thái.'))
    }
    return
  }
  if (!owner || !online || !['approve', 'cancel'].includes(op)) return
  const { id, rev } = e.target.closest('article').dataset
  const job = rows.find((j) => j.type === 'job' && j.id === id)
  if (
    !job ||
    job.revision !== Number(rev) ||
    !confirm(
      (op === 'approve' ? tr('Duyệt') : tr('Từ chối hoặc thu hồi')) +
        ' “' +
        job.name +
        '”?',
    )
  )
    return
  const uid = owner
  e.target.disabled = true
  try {
    await review(
      db,
      uid,
      job,
      op,
      () => owner === uid && auth.currentUser?.uid === uid,
    )
    if (owner === uid) notice(op === 'approve' ? tr('Đã duyệt') : tr('Đã hủy'))
  } catch {
    if (owner === uid)
      notice(tr('Không thể lưu. Kiểm tra kết nối và trạng thái mới.'))
  } finally {
    draw()
  }
}
function connect(user) {
  disconnect?.()
  owner = user?.uid
  rows = []
  filter = ''
  online = false
  clearTimeout(timer)
  $('output').textContent = ''
  $('#account').textContent = user?.email || ''
  $('#intro').hidden = !!user
  $('#workspace').hidden = $('#logout').hidden = !user
  $('#login').disabled = false
  draw()
  if (!user) return
  let first = true
  error(tr('Đang đồng bộ…'))
  disconnect = onSnapshot(
    collection(db, 'users', user.uid, 'items'),
    { includeMetadataChanges: true },
    (snap) => {
      if (owner !== user.uid) return
      online = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites
      if (!online) {
        error(tr('Đang chờ đồng bộ…'))
        draw()
        return
      }
      const before = new Map(rows.map((r) => [r.id, r.revision]))
      rows = visible(snap.docs.map(decode))
      if (!first) {
        const update = rows.find(
          (r) =>
            ['job', 'build'].includes(r.type) &&
            r.revision !== before.get(r.id) &&
            (!filter || r.project === filter),
        )
        if (update)
          notice(
            update.type === 'build'
              ? 'Build ' + update.platform + ' · ' + update.state
              : tr('Giao việc · ') +
                  (update.state === 'pending' ? tr('Chờ duyệt') : tr('Có cập nhật')),
            true,
          )
      }
      first = false
      error('')
      draw()
    },
    () => {
      if (owner === user.uid) {
        rows = []
        online = false
        draw()
        error(tr('Không tải được dự án. Đăng nhập lại để kiểm tra.'))
      }
    },
  )
}
getRedirectResult(auth)
  .catch(() => error(tr('Google chưa đăng nhập được. Vui lòng thử lại.')))
  .finally(() => onAuthStateChanged(auth, connect))
setInterval(() => {
  if (owner && tab === 'session') draw()
}, 60000)
