// Content-defined boundaries survive offset changes in NSIS and DMG files.
// The map is only a download hint. updates.stage always verifies the final
// installer against the independent release digest before making it available.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const gear = Array.from({ length: 256 }, (_, i) =>
  createHash('sha256').update(String(i)).digest().readUInt32LE(),
)
function chunks(b) {
  let start = 0,
    out = []
  while (start < b.length) {
    let end = Math.min(start + 8192, b.length),
      limit = Math.min(start + 49152, b.length),
      h = 0
    while (end < limit) {
      h = ((h << 1) + gear[b[end++]]) | 0
      if (!(h & 16383)) break
    }
    out.push([
      end - start,
      createHash('sha256').update(b.subarray(start, end)).digest('base64'),
    ])
    start = end
  }
  return out
}

async function scan(file) {
  const source = await fs.promises.open(file, 'r')
  try {
    const { size } = await source.stat()
    if (!size || size > 512 * 1024 * 1024) throw Error('Invalid source')
    const buf = Buffer.alloc(2 * 1024 * 1024),
      result = []
    let pos = 0
    while (pos < size) {
      const { bytesRead } = await source.read(
        buf,
        0,
        Math.min(size - pos, buf.length),
        pos,
      )
      if (!bytesRead) throw Error('Incomplete base')
      const batch = chunks(buf.subarray(0, bytesRead))
      if (pos + bytesRead < size) batch.pop()
      if (!batch.length) throw Error('Short read')
      for (const block of batch) {
        result.push(block)
        pos += block[0]
      }
    }
    return result
  } finally {
    await source.close()
  }
}
function plan(base, blocks, size) {
  const offsets = new Map()
  let cursor = 0
  for (const [len, key] of base) {
    offsets.set(key, { cursor, len })
    cursor += len
  }
  if (!Array.isArray(blocks) || blocks.length > Math.ceil(size / 8192))
    throw Error('Bad map')
  const runs = []
  let start = 0,
    needed = 0,
    requests = 0
  for (const [len, key] of blocks) {
    if (
      !Number.isInteger(len) ||
      len < 1 ||
      len > 49152 ||
      start + len > size ||
      typeof key !== 'string' ||
      key.length !== 44
    )
      throw Error('Bad block')
    const hit = offsets.get(key)
    const from = hit?.len === len ? hit.cursor : null
    const last = runs.at(-1)
    if (from === null) needed += len
    if (
      last &&
      (from === null
        ? last.from === null
        : last.from !== null && last.from + last.len === from)
    )
      last.len += len
    else {
      if (from === null) requests++
      runs.push({ start, from, len })
    }
    start += len
  }
  if (start !== size || needed > size * 0.75 || requests > 24)
    throw Error('Use full installer')
  return { runs, needed }
}
async function readMap(url, request) {
  const res = await request(url + '.brmap', {
    signal: AbortSignal.timeout(12000),
  })
  if (res.status !== 200 || !res.url.startsWith('https://'))
    throw Error('Map unavailable')
  const parts = []
  let total = 0
  for await (const part of res.body) {
    if ((total += part.length) > 4 * 1024 * 1024) throw Error('Map too large')
    parts.push(part)
  }
  return JSON.parse(Buffer.concat(parts).toString())
}
function candidate(dir, downloads, { current, asset }) {
  const files = []
  if (/^v?\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(current))
    files.push(
      path.join(dir, 'updates', 'v' + current.replace(/^v/, ''), asset.name),
    )
  if (downloads) files.push(path.join(downloads, asset.name))
  return files.find((f) => {
    try {
      const s = fs.lstatSync(f)
      return s.isFile() && s.size > asset.size / 2 && s.size < asset.size * 2
    } catch {
      return false
    }
  })
}
async function transfer(url, asset, part, base, request, progress) {
  let runs = [{ start: 0, len: asset.size, from: null }],
    needed = asset.size
  if (base) {
    const blocks = await readMap(url, request)
    ;({ runs, needed } = plan(await scan(base), blocks, asset.size))
  }
  const out = await fs.promises.open(part, 'wx', 0o600)
  let source,
    received = 0,
    link = url
  const tick = () => progress?.({ received, total: needed, delta: !!base })
  try {
    tick()
    const copy = Buffer.alloc(512 * 1024)
    if (base) source = await fs.promises.open(base, 'r')
    for (const { start, len, from } of runs) {
      if (from !== null) {
        for (let i = 0; i < len;) {
          const n = Math.min(copy.length, len - i)
          if ((await source.read(copy, 0, n, from + i)).bytesRead !== n)
            throw Error('Base changed')
          await out.writeFile(copy.subarray(0, n))
          i += n
        }
        continue
      }
      const end = start + len - 1
      let pos = start
      for (let attempt = 0; pos <= end; attempt++) {
        const range = !!base || pos > 0
        const res = await request(link, {
          headers: range ? { Range: 'bytes=' + pos + '-' + end } : {},
          signal: AbortSignal.timeout(base ? 90000 : 360000),
        })
        if (
          !res.url.startsWith('https://') ||
          (range
            ? res.status !== 206 ||
              res.headers.get('content-range') !==
                'bytes ' + pos + '-' + end + '/' + asset.size
            : res.status !== 200)
        ) {
          await res.body?.cancel?.()
          throw Error('Unexpected response')
        }
        link = res.url
        try {
          for await (const chunk of res.body) {
            if (pos + chunk.length > end + 1) throw Error('Oversize')
            await out.writeFile(chunk)
            pos += chunk.length
            received += chunk.length
            tick()
          }
        } catch (error) {
          if (attempt >= 2 || pos > end) throw error
        }
        if (pos <= end && attempt >= 2) throw Error('Incomplete response')
      }
    }
  } finally {
    await out.close()
    await source?.close()
  }
}
module.exports = { scan, plan, candidate, transfer }
if (require.main === module) {
  ;(async () => {
    for (const file of process.argv.slice(2)) {
      const blocks = await scan(file)
      fs.writeFileSync(file + '.brmap', JSON.stringify(blocks))
      console.log(path.basename(file), blocks.length, 'blocks')
    }
  })().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
}
