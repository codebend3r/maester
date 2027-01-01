// What every view of the page writes with: its elements, its words for numbers and times.

export const byId = (id: string) => {
  const element = document.getElementById(id)
  if (!element) throw new Error(`The page has no #${id}`)
  return element
}

const ESCAPES: ReadonlyMap<string, string> = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
])
export const escaped = (text: string) =>
  text.replace(/[&<>"]/g, (mark) => ESCAPES.get(mark) ?? mark)

export const number = new Intl.NumberFormat('en')
export const listed = new Intl.ListFormat('en', { type: 'conjunction' })

type Counted = { count: number; word: string }
export const plural = ({ count, word }: Counted) => {
  const ending = word.endsWith('s') ? 'es' : 's'
  return `${number.format(count)} ${word}${count === 1 ? '' : ending}`
}

export const span = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor(whole / 60) % 60
  if (hours) return `${hours}h ${minutes}m`
  if (minutes) return `${minutes}m ${whole % 60}s`
  return `${whole}s`
}
export const exact = (seconds: number) => (seconds < 10 ? `${seconds.toFixed(1)}s` : span(seconds))
export const since = (at: number) =>
  `<time data-since="${at}">${span((Date.now() - at) / 1000)}</time>`

const drawn = new Map<string, string>()

type Drawing = { id: string; html: string }
// Writes only what changed, so a light in motion is never cut short.
export const put = ({ id, html }: Drawing) => {
  if (drawn.get(id) === html) return
  drawn.set(id, html)
  const element = byId(id)
  element.innerHTML = html
  element.hidden = !html
}

// A file that calls the page by name: a page opened from disk may not fetch one, but may run it.
export const bring = (file: string) => {
  const script = document.createElement('script')
  script.src = `${file}?${Date.now()}`
  const remove = () => script.remove()
  script.addEventListener('load', remove)
  script.addEventListener('error', remove)
  document.head.append(script)
}
