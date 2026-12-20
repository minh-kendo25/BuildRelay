const fs = require('node:fs')
const esbuild = require('esbuild')
const sharp = require('sharp')
async function build() {
  fs.mkdirSync('dist/hosting', { recursive: true })
  fs.mkdirSync('build', { recursive: true })
  const logo =
    '<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#61afff"/><stop offset="1" stop-color="#4541ed"/></linearGradient></defs><rect x="12" y="12" width="1000" height="1000" rx="255" fill="url(#g)"/><path fill="white" d="M177 277h355l119 119-119 119H177l119-119zm315 238h355L728 634l119 119H492L373 634z"/></svg>'
  await sharp(Buffer.from(logo)).png().toFile('build/icon.png')
  await require('./installer/sidebar.cjs')()
  await require('./installer/mac-background.cjs')()
  await sharp('build/icon.png').resize(192).png().toFile('dist/icon.png')
  fs.copyFileSync('dist/icon.png', 'dist/hosting/icon.png')
  fs.copyFileSync('auth/index.html', 'dist/hosting/index.html')
  for (const set of ['latin', 'latin-ext', 'vietnamese'])
    fs.copyFileSync(
      'node_modules/@fontsource-variable/inter/files/inter-' +
        set +
        '-wght-normal.woff2',
      'dist/' + set + '.woff2',
    )
  fs.copyFileSync(
    'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2',
    'dist/mono.woff2',
  )
  const bundle = (input, out, platform = 'browser') =>
    esbuild.buildSync({
      entryPoints: [input],
      bundle: true,
      platform,
      minify: true,
      outfile: 'dist/' + out,
    })
  bundle('auth/login.js', 'hosting/login.js')
  fs.mkdirSync('dist/hosting/mobile', { recursive: true })
  for (const file of ['index.html', 'style.css', 'sw.js', 'app.webmanifest'])
    fs.copyFileSync('mobile/' + file, 'dist/hosting/mobile/' + file)
  bundle('mobile/app.js', 'hosting/mobile/app.js')
  bundle('lan.cjs', 'lan.cjs', 'node')
  bundle('push.cjs', 'push.cjs', 'node')
  bundle('bridge.js', 'bridge.cjs', 'node')
  bundle('cli.js', 'cli.cjs', 'node')
  if (!process.argv.includes('--auth')) {
    const {metafile} = esbuild.buildSync({
      metafile: true,
      entryPoints: { app: 'src/start.js' },
      bundle: true,
      format: 'esm',
      minify: true,
      outdir: 'dist',
      splitting: true,
      chunkNames: 'lazy/[name]-[hash]',
    })
    // Remove only obsolete generated entry chunks, so upgrades never ship stale code.
    const current = new Set(Object.keys(metafile.outputs).map(file => require('path').basename(file)))
    for (const file of fs.readdirSync('dist/lazy')) {
      if (/^(app|browser|chunk)(-[A-Z0-9]{8})?\.js$/.test(file) && !current.has(file))
        fs.unlinkSync('dist/lazy/' + file)
    }
  }
}
build().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
