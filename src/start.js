import { tour } from './tour.js'
const intro = await relay.introState()
if (!intro.accepted) await tour(intro)
await import('./app.js')
if (intro.accepted && !intro.hide && !document.querySelector('dialog[open]')) {
  await tour(intro)
}
