const http = require('node:http')
const { randomBytes } = require('node:crypto')
module.exports = function signIn(shell, config) {
  return new Promise((resolve, reject) => {
    const state = randomBytes(32).toString('hex')
    const end = (error, token) => {
      clearTimeout(timer)
      server.close()
      if (error) reject(error)
      else resolve(token)
    }
    const server = http.createServer(async (req, res) => {
      if (
        req.headers.host !== '127.0.0.1:' + server.address().port ||
        req.url !== '/' + state
      ) {
        res.writeHead(404).end()
        return
      }
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Referrer-Policy', 'no-referrer')
      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(`<!doctype html><title>BuildRelay</title><body style="background:#101217;color:white;font:18px system-ui;text-align:center;padding:15%">BuildRelay<script>
        const token = location.hash.slice(1)
        history.replaceState(null,'',location.pathname)
        if(token) fetch(location.pathname,{method:'POST',body:token}).then(response=>{
          document.body.textContent=response.ok?'Quay lại BuildRelay để tiếp tục.':'Phiên đăng nhập đã hết hạn.'
        })</script>`)
      } else if (
        req.method === 'POST' &&
        req.headers.origin === 'http://' + req.headers.host
      ) {
        let token = ''
        for await (const chunk of req) {
          token += chunk
          if (token.length > 8192) {
            res.writeHead(413).end()
            return
          }
        }
        if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
          res.writeHead(400).end()
          return
        }
        res.end('ok')
        end(null, token)
      } else res.writeHead(403).end()
    })
    const timer = setTimeout(() => end(Error('Timeout')), 180000)
    server.on('error', end)
    server.listen(0, '127.0.0.1', () => {
      shell
        .openExternal(
          'https://' +
            config.projectId +
            '.web.app/#' +
            server.address().port +
            '/' +
            state,
        )
        .catch(end)
    })
  })
}
