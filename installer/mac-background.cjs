const sharp = require('sharp')
const fs = require('node:fs')

// Finder places the actual draggable app and Applications alias at (148,182) and (492,182).
module.exports = async function macBackground() {
  const logo = await sharp('build/icon.png').resize(32, 32).png().toBuffer()
  const waves = Array.from(
    { length: 13 },
    (_, i) =>
      `<path d="M-12 ${258 + i * 5} Q110 ${376 + i * 3} 300 ${326 + i * 4} T660 ${280 + i * 6}"/>`,
  ).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <defs>
   <linearGradient id="paper" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#f9fbff"/><stop offset="1" stop-color="#e4ecff"/></linearGradient>
   <linearGradient id="ink"><stop stop-color="#8fbaff"/><stop offset="1" stop-color="#4855e5"/></linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#paper)"/>
  <g fill="none" stroke="#bacdf5" stroke-width="1" opacity=".46">${waves}</g>
  <g font-family="Arial, sans-serif" text-anchor="middle">
   <text x="341" y="58" font-size="26" font-weight="bold" fill="#16264b">BuildRelay</text>
   <text x="320" y="93" font-size="16" fill="#40547a">Kéo BuildRelay vào thư mục Applications</text>
   <text x="320" y="310" font-size="11" font-weight="bold" letter-spacing="2.5" fill="#637797">THE OCEAN DEV</text>
  </g>
  <g fill="none" stroke="url(#ink)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M279 182H361M342 163L361 182L342 201"/>
  </g>
  </svg>`
  const file = await sharp(Buffer.from(svg))
    .composite([{ input: logo, left: 232, top: 32 }])
    .png()
    .toBuffer()
  fs.writeFileSync('build/mac-background.png', file)
}
