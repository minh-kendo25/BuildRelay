const { version } = require('./terms.json')

function onboarding(settings, save) {
  const accepted = () => settings.terms?.version === version &&
    Number.isSafeInteger(settings.terms.acceptedAt) && settings.terms.acceptedAt > 0
  const state = () => ({
    accepted: accepted(),
    hide: settings.hideTour === true,
    language: settings.language === 'en' ? 'en' : 'vi',
    version,
    acceptedAt: accepted() ? settings.terms.acceptedAt : null,
  })
  function finish(input) {
    if (input?.version !== version || typeof input.hide !== 'boolean' ||
        (!accepted() && input.agree !== true)) throw Error('Terms acceptance required')
    const next = { ...settings, hideTour: input.hide }
    if (!accepted()) next.terms = { version, acceptedAt: Date.now(), language: state().language }
    save('settings', next)
    Object.assign(settings, next)
    return state()
  }
  const publicActions = new Set(['introState','finishIntro','setLanguage','window','copy'])
  return { state, accepted, finish, allows: (name) => accepted() || publicActions.has(name) }
}
module.exports = { onboarding }
