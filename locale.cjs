// UI copy only. Never translate protocol values, project names or user content.
const english = require('./english.json')
let current = 'vi'
function setLanguage(language) {
  current = language === 'en' ? 'en' : 'vi'
  if (typeof document !== 'undefined') document.documentElement.lang = current
  return current
}
function language() { return current }
function tr(value) {
  if (current !== 'en' || typeof value !== 'string') return value
  const key = value.trim()
  if (!Object.hasOwn(english, key)) return value
  return value.replace(key, () => english[key])
}
module.exports = { tr, language, setLanguage }
