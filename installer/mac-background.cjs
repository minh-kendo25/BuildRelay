const sharp = require('sharp')
const { window: { width, height }, contents } = require('../package.json').build.dmg

module.exports = async function macBackground() {
  // Finder supplies the two draggable icons and their labels above the instructions.
  const arrowY = contents[0].y
  const steps = [
    'Chọn <tspan font-weight="bold">Xong</tspan> để đóng cảnh báo.',
    'Vào <tspan font-weight="bold">Cài đặt hệ thống → Quyền riêng tư &amp; Bảo mật</tspan>.',
    'Cuộn tới <tspan font-weight="bold">Bảo mật</tspan>, chọn <tspan font-weight="bold">Vẫn mở</tspan> cạnh BuildRelay rồi xác nhận.',
  ]
  const rows = steps.map((step, i) => `
    <g transform="translate(54 ${302 + i * 36})">
      <circle r="12" fill="#e7ecff"/>
      <text y="5" text-anchor="middle" font-size="14" font-weight="bold" fill="#364bc4">${i + 1}</text>
      <text x="23" y="5" font-size="16">${step}</text>
    </g>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <linearGradient id="paper" x2="0" y2="1">
        <stop stop-color="#f9fbff"/><stop offset="1" stop-color="#e4ecff"/>
      </linearGradient>
      <linearGradient id="ink"><stop stop-color="#8fbaff"/><stop offset="1" stop-color="#4855e5"/></linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#paper)"/>
    <g font-family="Arial, sans-serif" fill="#16264b">
      <g text-anchor="middle">
        <text x="320" y="42" font-size="23" font-weight="bold">Kéo BuildRelay vào Applications</text>
        <text x="320" y="71" font-size="16" fill="#40547a">Sau đó mở BuildRelay từ Finder → Ứng dụng.</text>
      </g>
      <path d="M279 0H361M342 -19L361 0L342 19" transform="translate(0 ${arrowY})"
        fill="none" stroke="url(#ink)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="20" y="237" width="600" height="190" rx="17" fill="white"/>
      <text x="42" y="271" font-size="18" font-weight="bold">Nếu Apple không thể xác minh BuildRelay</text>
      ${rows}
      <text x="42" y="410" font-size="14" fill="#526584">Chỉ tiếp tục nếu bạn tin tưởng nguồn tải và tệp cài đặt.</text>
    </g>
  </svg>`
  await sharp(Buffer.from(svg)).png().toFile('build/mac-background.png')
}
