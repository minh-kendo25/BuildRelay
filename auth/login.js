import config from '../firebase-config.json'
import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth'
const auth = initializeAuth(initializeApp(config), {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
})
const callback = location.hash.slice(1)
const button = document.querySelector('button')
const message = document.querySelector('p')
if (
  /^\d{4,5}\/[a-f0-9]{64}$/.test(callback) &&
  +callback.split('/')[0] <= 65535
) {
  message.textContent = 'Đăng nhập vào ứng dụng trên máy này.'
  button.hidden = false
  button.onclick = async () => {
    try {
      button.disabled = true
      const result = await signInWithPopup(auth, new GoogleAuthProvider())
      const token = GoogleAuthProvider.credentialFromResult(result).idToken
      if (!token) throw Error()
      location.replace('http://127.0.0.1:' + callback + '#' + token)
    } catch (error) {
      message.textContent =
        'Đăng nhập chưa hoàn tất. ' + (error.code || 'Thử lại.')
      button.disabled = false
    }
  }
}
