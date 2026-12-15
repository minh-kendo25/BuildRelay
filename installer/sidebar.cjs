const sharp = require('sharp')
const fs = require('node:fs')

// NSIS uses a bottom-up 24-bit Windows bitmap with aligned scanlines.
async function sidebar() {
  const width = 164,
    height = 314
  const paths = Array.from(
    { length: 29 },
    (_, n) =>
      `<path d="M-15 ${187 + n * 3} C 66 ${136 + n * 5} 86 ${300 - n * 3} 180 ${195 + n * 2}"/>`,
  ).join('')
  const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0.6" y2="1"><stop stop-color="#313c80"/><stop offset=".55" stop-color="#171d3a"/><stop offset="1" stop-color="#0d1122"/></linearGradient></defs>
    <rect width="164" height="314" fill="url(#sky)"/>
    <text x="82" y="124" text-anchor="middle" fill="white" font-family="Arial" font-size="21" font-weight="bold">BuildRelay</text>
    <g fill="none" stroke="#769fff" opacity=".62" stroke-width=".7">${paths}</g>
    <text x="82" y="293" text-anchor="middle" fill="#bbc8f9" font-family="Arial" font-size="10" letter-spacing="1">THE OCEAN DEV</text>
  </svg>`
  const logo = await sharp('build/icon.png').resize(54).png().toBuffer()
  const pixels = await sharp(Buffer.from(artwork))
    .composite([{ input: logo, left: 55, top: 43 }])
    .raw()
    .ensureAlpha()
    .toBuffer()
  const bmp = Buffer.alloc(54 + width * height * 3)
  bmp.write('BM')
  bmp.writeUInt32LE(bmp.length, 2)
  bmp.writeUInt32LE(54, 10)
  bmp.writeUInt32LE(40, 14)
  bmp.writeUInt32LE(width, 18)
  bmp.writeUInt32LE(height, 22)
  bmp.writeUInt16LE(1, 26)
  bmp.writeUInt16LE(24, 28)
  for (let i = 0; i < width * height; i++) {
    const j =
      54 + ((height - 1 - Math.floor(i / width)) * width + (i % width)) * 3
    for (let channel = 0; channel < 3; channel++)
      bmp[j + channel] = pixels[4 * i + 2 - channel]
  }
  fs.writeFileSync('build/installerSidebar.bmp', bmp)
}
module.exports = sidebar
