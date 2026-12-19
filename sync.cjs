const { tr } = require('./locale.cjs')
const http = require('node:http')
const { randomBytes } = require('node:crypto')
let pending

function finish(id, success = false) {
  if (!pending || pending.id !== id) return
  const request = pending
  pending = null
  clearTimeout(request.timer)
  request.server.close()
  if (request.response) request.response.writeHead(success ? 200 : 409).end()
  else request.reject(Error('Cancelled'))
}

function login(shell, config, id) {
  if (pending) finish(pending.id)
  return new Promise((resolve, reject) => {
    const state = randomBytes(32).toString('hex')
    const request = { id, reject }
    pending = request
    const server = http.createServer(async (req, res) => {
      if (
        pending !== request ||
        request.response ||
        req.headers.host !== '127.0.0.1:' + server.address()?.port ||
        req.url !== '/' + state
      ) {
        res.writeHead(404).end()
        return
      }
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Referrer-Policy', 'no-referrer')
      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(`<!doctype html><title>BuildRelay</title><body style="background:#101217;color:white;font:18px system-ui;text-align:center;padding:15%"><h2>BuildRelay</h2><p>${tr("Đang chờ ứng dụng xác nhận…")}</p><script>
        const token=location.hash.slice(1)
        history.replaceState(null,'',location.pathname)
        const statusLine=document.querySelector('p')
        const failed=()=>{statusLine.textContent=${JSON.stringify(tr('Chưa xác nhận được phiên. Hãy thử lại trong BuildRelay.'))}}
        if(!token)failed()
        else fetch(location.pathname,{method:'POST',body:token}).then(response=>{
if(response.ok)statusLine.textContent=${JSON.stringify(tr('Đã đăng nhập vào BuildRelay. Bạn có thể đóng tab này.'))}
          else failed()
        }).catch(failed)</script>`)
        return
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + req.headers.host
      ) {
        res.writeHead(403).end()
        return
      }
      let token = ''
      try {
        for await (const chunk of req) {
          token += chunk
          if (token.length > 8192) {
            res.writeHead(413).end()
            return
          }
        }
      } catch {
        return
      }
      if (
        pending !== request ||
        request.response ||
        !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)
      ) {
        res.writeHead(400).end()
        return
      }
      request.response = res
      clearTimeout(request.timer)
      request.timer = setTimeout(() => finish(id), 60000)
      resolve(token)
    })
    request.server = server
    request.timer = setTimeout(() => finish(id), 180000)
    server.on('error', () => finish(id))
    server.listen(0, '127.0.0.1', () => {
      if (pending === request)
        shell
          .openExternal(
            'https://' +
              config.authDomain +
              '/#' +
              server.address().port +
              '/' +
              state,
          )
          .catch(() => finish(id))
    })
  })
}
module.exports = { login, finish }
