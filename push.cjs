const webpush = require('web-push')
function allowed(endpoint) {
  try {
    const url = new URL(endpoint)
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      [
        'fcm.googleapis.com',
        'updates.push.services.mozilla.com',
        'web.push.apple.com',
      ].includes(url.hostname)
    )
  } catch {
    return false
  }
}
function sender(safeStorage, read, save) {
  let last = 0
  const name = (uid) =>
    'push-' +
    require('node:crypto').createHash('sha256').update(uid).digest('hex')
  function key(uid, enabled) {
    const file = name(uid)
    if (enabled === false) {
      save(file, null)
      return null
    }
    let entry = read(file, null)
    if (!entry && enabled) {
      if (!safeStorage.isEncryptionAvailable()) throw Error('No secure storage')
      const keys = webpush.generateVAPIDKeys()
      entry = {
        publicKey: keys.publicKey,
        secret: safeStorage.encryptString(keys.privateKey).toString('base64'),
      }
      save(file, entry)
    }
    return entry?.publicKey || null
  }
  async function send(uid, publicKey, devices, kind) {
    const text = {
      chat: 'Bạn có câu trả lời mới.',
      pipeline: 'Lượt chạy đã kết thúc.',
      job: 'Công việc AI vừa thay đổi.',
      build: 'Có kết quả build mới.',
      test: 'Đã kết nối điện thoại.',
    }[kind]
    const entry = read(name(uid), null)
    if (
      !entry ||
      entry.publicKey !== publicKey ||
      !text ||
      Date.now() - last < 3000
    )
      return 0
    last = Date.now()
    const privateKey = safeStorage.decryptString(
      Buffer.from(entry.secret, 'base64'),
    )
    const results = await Promise.allSettled(
      devices
        .filter((s) => allowed(s?.endpoint))
        .slice(0, 5)
        .map((sub) =>
          webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { auth: sub.keys.auth, p256dh: sub.keys.p256dh },
            },
            text,
            {
              vapidDetails: {
                subject: 'https://buildrelay-oceandev.firebaseapp.com',
                publicKey,
                privateKey,
              },
              TTL: 600,
              timeout: 8000,
            },
          ),
        ),
    )
    return results.filter((r) => r.status === 'fulfilled').length
  }
  return { key, send }
}
module.exports = { sender, allowed }
