import i18n from '../locale.cjs'
const { tr } = i18n
import { doc, runTransaction } from 'firebase/firestore'
import { decode } from '../src/migration.mjs'
export function enablePhone(db, context, notice) {
  const button = document.querySelector('#notify')
  if (!(
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )) {
    button.hidden = false
    button.onclick = () =>
      notice(
        tr('Cần trình duyệt hỗ trợ báo tin. Trên iPhone, thêm trang vào Màn hình chính.'),
      )
    return async () => {}
  }
  const ready = navigator.serviceWorker
    .register('/mobile/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .catch(() => null)
  const label = () => {
    button.hidden = false
    button.textContent = localStorage.pushId ? tr('Tắt báo tin') : tr('Bật báo tin')
  }
  label()
  async function stop() {
    const registration = await ready
    const sub = await registration?.pushManager.getSubscription()
    if (sub) await sub.unsubscribe()
    const { owner } = context()
    const id = localStorage.pushId
    delete localStorage.pushId
    label()
    if (id && owner) {
      const ref = doc(db, 'users', owner, 'items', id)
      await runTransaction(db, async (tx) => {
        const old = decode(await tx.get(ref))
        if (old?.type !== 'pushsub') return
        const item = {
          ...old,
          deleted: true,
          subscription: null,
          revision: old.revision + 1,
        }
        tx.set(ref, { revision: item.revision, payload: JSON.stringify(item) })
      })
    }
  }
  button.onclick = async () => {
    const { owner, rows, online } = context()
    const key = rows.find((r) => r.type === 'pushkey' && r.publicKey)
    if (!owner || !online) return notice(tr('Chờ đồng bộ xong.'))
    button.disabled = true
    try {
      if (localStorage.pushId) {
        await stop()
        return notice(tr('Đã tắt báo tin'))
      }
      if (!key)
        return notice(tr('Bật gửi báo tin trong Trạm AI trên máy tính trước.'))
      if ((await Notification.requestPermission()) !== 'granted')
        return notice(tr('Hãy cho phép thông báo.'))
      const reg = await ready
      const existing = await reg.pushManager.getSubscription()
      if (existing) await existing.unsubscribe()
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(
          atob(key.publicKey.replace(/-/g, '+').replace(/_/g, '/')),
          (c) => c.charCodeAt(0),
        ),
      })
      const id = crypto.randomUUID()
      try {
        await runTransaction(db, async (tx) => {
          const current = decode(
            await tx.get(doc(db, 'users', owner, 'items', key.id)),
          )
          if (
            context().owner !== owner ||
            current?.publicKey !== key.publicKey ||
            current.deleted
          )
            throw Error()
          const row = {
            type: 'pushsub',
            id,
            project: key.project,
            revision: 1,
            time: Date.now(),
            publicKey: key.publicKey,
            subscription: subscription.toJSON(),
          }
          tx.set(doc(db, 'users', owner, 'items', id), {
            revision: 1,
            payload: JSON.stringify(row),
          })
        })
        localStorage.pushId = id
        notice(tr('Đã bật báo tin cả khi đóng trang.'))
      } catch (err) {
        await subscription.unsubscribe()
        throw err
      }
    } catch {
      notice(tr('Chưa bật được. Kiểm tra mạng và quyền thông báo.'))
    } finally {
      label()
      button.disabled = false
    }
  }
  return stop
}
