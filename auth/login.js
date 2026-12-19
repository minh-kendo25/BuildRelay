import i18n from '../locale.cjs'
const { tr } = i18n
i18n.setLanguage(navigator.language?.startsWith('vi') ? 'vi' : 'en')
for (const node of document.querySelectorAll('title, h1, p, button')) {
  if (!node.childElementCount) node.textContent = tr(node.textContent)
}
for (const node of document.querySelectorAll('[aria-label]')) {
  node.setAttribute('aria-label', tr(node.getAttribute('aria-label')))
}
import config from '../firebase-config.json'
import { initializeApp } from 'firebase/app'
import {
  initializeAuth, browserSessionPersistence, browserPopupRedirectResolver,
  GoogleAuthProvider, signInWithRedirect, getRedirectResult, signOut
} from 'firebase/auth'

const button = document.querySelector('button')
const message = document.querySelector('p')
const key = 'buildrelay.pending'
const valid = value => /^\d{4,5}\/[a-f0-9]{64}$/.test(value) &&
  Number(value.split('/')[0]) >= 1024 && Number(value.split('/')[0]) <= 65535

async function login(){
  const incoming = location.hash.slice(1)
  if (location.hostname !== config.authDomain && valid(incoming)) {
    location.replace('https://' + config.authDomain + '/#' + incoming)
    return
  }
  // Keep the callback in this tab only, off the OAuth redirect URL.
  if(valid(incoming)){
    sessionStorage.setItem(key, JSON.stringify({callback:incoming,started:Date.now()}))
    history.replaceState(null,'','/')
  }
  const pending=JSON.parse(sessionStorage.getItem(key)||'null')
  if(!pending || !valid(pending.callback))return
  const expired=()=>Date.now()-pending.started>175000
  function expire(){
    sessionStorage.removeItem(key)
    message.textContent=tr('Phiên đã hết hạn. Mở BuildRelay và chọn Đăng nhập lại.')
    button.hidden=true
  }
  if(expired())return expire()
  const auth=initializeAuth(initializeApp(config),{
    persistence:browserSessionPersistence,
    popupRedirectResolver:browserPopupRedirectResolver
  })
  const provider=new GoogleAuthProvider()
  provider.setCustomParameters({prompt:'select_account'})
  function retry(error){
    message.textContent=tr('Chưa kết nối được với Google. ')+ (error.code||tr('Vui lòng thử lại.'))
    button.hidden=false
    button.disabled=false
  }
  button.onclick=async()=>{
    if(expired()) return expire()
    button.disabled=true
    message.textContent=tr('Đang chuyển đến Google…')
    try{await signInWithRedirect(auth,provider)}catch(error){retry(error)}
  }
  message.textContent=tr('Đang kiểm tra phiên đăng nhập…')
  try{
    const result=await getRedirectResult(auth)
    if(!result || incoming){
      if(result) await signOut(auth)
      message.textContent=tr('Kết nối tài khoản với BuildRelay trên máy này.')
      button.hidden=false
      return
    }
    const credential=GoogleAuthProvider.credentialFromResult(result)
    const token=credential?.idToken
    await signOut(auth)
    if(!token)throw Error('Missing Google ID token')
    if(expired())return expire()
    sessionStorage.removeItem(key)
    message.textContent=tr('Đang quay lại BuildRelay…')
    location.replace('http://127.0.0.1:'+pending.callback+'#'+token)
  }catch(error){retry(error)}
}
login().catch(()=>{message.textContent=tr('Cho phép lưu dữ liệu của trang rồi thử lại từ BuildRelay.')})
