import terms from '../terms.json'
import i18n from '../locale.cjs'
import { reportPage } from './reports.js'
import { createIcons, Monitor, Command, Clock3, Activity, CheckCheck, TriangleAlert, Radio, CircleCheck, ArrowRight, Settings2, FolderOpen, Plug, Cloud, Plus, Copy, ArrowLeft, Check, MousePointer2, X, ChevronRight } from 'lucide'
const icons = { Monitor, Command, Clock3, Activity, CheckCheck, TriangleAlert, Radio, CircleCheck, ArrowRight, Settings2, FolderOpen, Plug, Cloud, Plus, Copy, ArrowLeft, Check, MousePointer2, X, ChevronRight }
const icon = name => `<i data-lucide="${name}"></i>`
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const steps = {
  vi: [
    ['Kết nối hai máy', 'Mở BuildRelay trên cả hai máy. Trong Cài đặt, đăng nhập cùng tài khoản Google hoặc vào Thiết bị và mạng để tạo và tham gia phòng LAN.', 'Google sẽ đồng bộ dự án cục bộ chưa liên kết vào tài khoản đầu tiên.'],
    ['Chọn đúng dự án', 'Tạo dự án trên một máy rồi chọn cùng dự án ở máy kia. Vào Cài đặt → Thiết lập AI, liên kết thư mục Git của từng máy.', 'Ví dụ, chọn Android trên Windows và iOS trên Mac. Hai thư mục vẫn riêng biệt.'],
    ['Kết nối Codex', 'Vào Cài đặt → Thiết bị và mạng. Chọn dự án, nền tảng và Kết nối Codex trên mỗi máy. Đăng nhập Codex và xác nhận tự nhận trên máy đích.', 'Tự nhận cần quyền ghi trong BuildRelay và dùng hạn mức AI. Kiểm tra giới hạn chi tiêu trước khi bật.'],
    ['Giao thử một việc', 'Mở Codex ở máy gửi, chọn dự án và gửi câu lệnh bên dưới. Giữ máy nhận thức và mở BuildRelay.', 'Nếu chưa thấy công cụ BuildRelay, mở lại Codex để nạp kết nối MCP.'],
    ['Theo dõi báo cáo', 'Chấm xanh cho biết máy đang kết nối. Xem trạng thái Đang làm rồi đọc kết quả trong Hộp báo cáo. Chỉ duyệt sửa mã hoặc build sau khi kiểm tra phạm vi.', 'Cần trợ giúp? Sao chép câu hỏi bên dưới gửi cho AI. Bạn có thể xem lại tại Cài đặt → Hướng dẫn.'],
  ],
  en: [
    ['Connect two computers', 'Open BuildRelay on both computers. In Settings, sign in with the same Google account or use Devices and network to create and join a LAN room.', 'Google syncs unlinked local projects to the first account you use.'],
    ['Choose one project', 'Create a project on one computer and select it on the other. Open Settings → AI setup and link the local Git folder on each device.', 'For example, choose Android on Windows and iOS on Mac. The folders stay separate.'],
    ['Connect Codex', 'Open Settings → Devices and network. Select the project and platform, then Connect Codex on each device. Sign in to Codex and confirm automatic reports on the receiving computer.', 'Automatic reports require BuildRelay write access and use AI quota. Check spending limits first.'],
    ['Send a first request', 'Open the project in Codex on the sending computer and send the prompt below. Keep the other computer awake with BuildRelay open.', 'If the BuildRelay tools are missing, restart Codex to load the MCP connection.'],
    ['Follow the report', 'A green dot indicates a connected device. Watch for Running, then check the report inbox. Review scope before approving code changes or builds.', 'Need help? Copy the question below into your AI assistant. Revisit this tour in Settings → Quick tour.'],
  ],
}
const prompts = {
  vi: [
    'Dùng BuildRelay kiểm tra dự án hiện tại và máy nhận đang online. Nếu chưa rõ đích, hỏi tôi. Gửi đúng một yêu cầu chỉ đọc cho Codex trên máy kia để tóm tắt commit mới nhất. Không sửa tệp, build hoặc cài đặt. Chờ báo cáo, xác nhận đã đọc và tóm tắt cho tôi. Nếu bị chặn, cho biết bước cần kiểm tra.',
    'Hãy hướng dẫn tôi dùng BuildRelay từng bước. Hỏi tôi dùng máy nào, LAN hay Google và trợ lý AI nào. Giải thích cách liên kết đúng dự án, kết nối Codex, kiểm tra quyền và chi phí, gửi thử yêu cầu chỉ đọc và xem báo cáo. Chỉ hướng dẫn, không chạy lệnh, đổi quyền, gửi việc hoặc yêu cầu mật khẩu, token hay mã mời.',
  ],
  en: [
    'Use BuildRelay to check the current project and online receiver. Ask if the target is unclear. Send exactly one read-only request to Codex on the other computer to summarize the latest commit. Do not edit, build or install. Wait for the report, acknowledge it and summarize it here. If blocked, identify the step to check.',
    'Walk me through BuildRelay. Ask about my devices, LAN or Google, and AI assistant. Explain how to link the right project, connect Codex, check permissions and costs, send a read-only request and view reports. Only guide me. Do not run commands, change permissions, send tasks or request passwords, tokens or invite codes.',
  ],
}

// Render the dashboard with ephemeral inputs. No project store, IPC or AI calls.
function scene(index, t) {
  const now = Date.now()
  const done = index === 4
  const project = { id:'demo', name:'Aurora' }
  const db = {
    scope:'demo', status:'Đã đồng bộ',
    env: { mode:'lan', device:{id:'pc',name:'Studio PC',os:'win32'},
      autoReports: index >= 2 ? { '["demo","demo","Android"]':true } : {} },
    devices:[{id:'mac',name:'MacBook Pro',os:'darwin',time:now,reports:index >= 2 ? ['demo/iOS'] : []}],
    rows:index < 3 ? [] : [{ id:'preview', project:'demo', type:'chat', time:now,
      agent:'Codex', platform:'iOS', senderId:'pc', deviceId:'mac',
      state: done ? 'done' : 'running', name:t('Kiểm tra commit mới nhất','Check the latest commit'),
      answer:done ? t('Đã cập nhật màn hình đăng nhập.','Updated the sign-in screen.') : '' }],
  }
  const dashboard = reportPage({db,now,project,projects:[project],icon,esc,open:new Set(),
    btn:()=>'',time:()=>t('Vừa xong','Just now')})
  const row = (name,label) => `<div class="outline flex">${icon(name)}${label}</div>`
  const panels = [
    [t('Cài đặt','Settings'),row('Monitor',t('Thiết bị và mạng','Devices and network')), 'Cloud',t('Đăng nhập Google','Sign in with Google')],
    ['Aurora',row('Plus',t('Tạo dự án','New project')), 'FolderOpen',t('Thiết lập AI · iOS','AI setup · iOS')],
    ['Studio PC',row('Command','Aurora  ·  Android'),'Plug',t('Kết nối Codex','Connect Codex')],
    ['Codex',row('Command','Aurora  →  MacBook Pro'),'ArrowRight',t('Kiểm tra commit','Check the latest commit')],
  ]
  const panel = panels[index]
  return `<div class="brScene" aria-hidden="true" inert>
    <div class="brGrid"></div>
    <div class="brBoard">
      <div class="brMini flex"><img src="../dist/icon.png" alt="">BuildRelay <span class="end">Aurora</span>${icon('Settings2')}</div>
      ${dashboard}
    </div>
    ${panel ? `<div class="brLift"><strong>${panel[0]}</strong>${panel[1]}
      <div class="primary flex">${icon(panel[2])}${panel[3]}</div>
      <span class="brCursor">${icon('MousePointer2')}</span></div>` : ''}
    <span class="brDemo">${t('Minh họa','Preview')}</span>
  </div>`
}

export function tour(state, termsOnly = false) {
  const dialog = document.createElement('dialog')
  dialog.className = 'brTour'
  dialog.setAttribute('aria-labelledby','brTitle')
  document.body.append(dialog)
  const required = !state.accepted
  let lang = state.language
  let step = termsOnly ? 5 : 0
  let hide = state.hide
  let busy = false
  const t = (vi,en) => lang === 'vi' ? vi : en
  const button = (key,text,cls = '') =>
    `<button type="button" data-tour="${key}" class="${cls}">${text}</button>`
  function paint() {
    const legal = step === 5
    const [title,body,hint] = steps[lang][step] || []
    const prompt = prompts[lang][step-3]
    const last = step === 4 && !required
    const close = t('Đóng','Close')
    dialog.dataset.step = step
    dialog.scrollTop = 0
    dialog.innerHTML = `<div class="brBar flex">
      <img src="../dist/icon.png" alt="">BuildRelay
      <span class="end"></span>
      ${required ? button('lang',t('English','Tiếng Việt'),'outline') : ''}
      ${!legal && !termsOnly ? button('skip',required ? t('Bỏ qua hướng dẫn','Skip tour') : close) : ''}
      ${required ? button('exit',t('Thoát','Exit')) : ''}
    </div>
    ${legal ? `<section class="brLegal">
      <div class="brEyebrow">THE OCEAN DEV  ·  v${state.version}</div>
      <h1 id="brTitle" tabindex="-1">${t('Điều khoản sử dụng','Terms of use')}</h1>
      <p>${required ? t('Đọc trước khi tiếp tục. Nếu không đồng ý, hãy thoát ứng dụng.','Review before continuing. If you disagree, exit the app.') :
        t('Đã đồng ý trên máy này vào ','Accepted on this device on ') + new Date(state.acceptedAt).toLocaleString(lang)}</p>
      <article tabindex="0" aria-label="${t('Nội dung điều khoản','Terms text')}">
        ${terms[lang].map(([heading,description],i)=>`<h2>${i+1}. ${esc(heading)}</h2><p>${esc(description)}</p>`).join('')}
      </article>
      ${required ? `<label><input id="brAgree" type="checkbox">${t('Tôi đã đọc và đồng ý với Điều khoản sử dụng','I have read and agree to the Terms of use')} v${state.version}</label>` : ''}
    </section>` : `<section class="brWalk">
      ${scene(step,t)}
      <div class="brCopy">
        <div class="brEyebrow">${t('BẮT ĐẦU','QUICK TOUR')} &nbsp; / &nbsp; 0${step+1} — 05</div>
        <h1 id="brTitle" tabindex="-1">${title}</h1>
        <p>${body}</p><small>${hint}</small>
        ${prompt ? button('copy',icon('Copy') + (step === 3 ? t('Sao chép lệnh thử','Copy test prompt') : t('Sao chép prompt trợ giúp','Copy help prompt')),'outline') : ''}
        ${prompt ? `<details><summary>${t('Xem prompt','View prompt')}</summary><p>${esc(prompt)}</p></details>` : ''}
      </div></section>`}
    <div class="brBottom flex">
      ${termsOnly ? '' : `<label><input id="brHide" type="checkbox" ${hide?'checked':''}>${t('Không hiện lại hướng dẫn','Don’t show the tour again')}</label>`}
      <span class="end" role="status"></span>
      ${step && !termsOnly ? button('back',icon('ArrowLeft') + t('Quay lại','Back')) : ''}
      ${button('next',legal ? required ? t('Đồng ý và bắt đầu','Agree and start') : close :
        last ? t('Hoàn tất','Finish') : (step === 4 ? t('Đọc điều khoản','Review terms') : t('Tiếp tục','Next')) + icon('ArrowRight'),'primary')}
    </div>`
    dialog.querySelector('[data-tour=next]').disabled = required && legal
    createIcons({icons, root:dialog})
    dialog.querySelector('#brTitle').focus({preventScroll:true})
  }
  let resolveTour
  const result = new Promise(resolve => { resolveTour = resolve })
  const finish = () => {
    dialog.close()
    dialog.remove()
    resolveTour()
  }
  dialog.oncancel = event => {
    event.preventDefault()
    if (!required && !busy) dialog.querySelector('[data-tour=skip], [data-tour=next]').click()
  }
  dialog.onchange = event => {
    event.stopPropagation()
    if (event.target.id === 'brHide') hide = event.target.checked
    if (event.target.id === 'brAgree') dialog.querySelector('[data-tour=next]').disabled = !event.target.checked
  }
  dialog.onclick = async event => {
    event.stopPropagation()
    const target = event.target.closest('[data-tour]')
    if (!target || busy) return
    busy = true
    try {
      const action = target.dataset.tour
      if (action === 'exit') return await relay.window('close')
      if (action === 'lang') {
        lang = await relay.setLanguage(lang === 'vi' ? 'en' : 'vi')
        i18n.setLanguage(lang)
      } else if (action === 'copy') {
        await relay.copy(prompts[lang][step-3])
        target.textContent = t('Đã sao chép','Copied')
        return
      } else if (action === 'back') step--
      else if (action === 'skip' && required) step = 5
      else if (action === 'next' && step < (required ? 5 : 4)) step++
      else {
        const agree = !!dialog.querySelector('#brAgree:checked')
        if (required && (!agree || step !== 5 || action !== 'next')) return
        if (!termsOnly) await relay.finishIntro({ agree, hide, version:terms.version })
        finish()
        return
      }
      paint()
    } catch {
      dialog.querySelector('[role=status]').textContent = t('Chưa thành công. Hãy thử lại.','Could not finish. Retry.')
    } finally { busy = false }
  }
  i18n.setLanguage(lang)
  paint()
  dialog.showModal()
  dialog.querySelector('#brTitle').focus()
  return result
}
