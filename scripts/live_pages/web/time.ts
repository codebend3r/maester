import { COPY } from '@/copy'

const DAY = 864e5
// A moment here is in seconds, as the files tell it.
export const now = () => Date.now() / 1000

export const span = (seconds: number) => {
  const whole = Math.max(0, Math.round(seconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor(whole / 60) % 60
  if (hours) return `${hours}h ${minutes}m`
  return minutes ? `${minutes}m ${whole % 60}s` : `${whole}s`
}

// A test's time, which is often under a second.
export const brief = (seconds: number) => (seconds < 10 ? `${seconds.toFixed(1)}s` : span(seconds))

// Counts up on the page by itself, each second.
export const since = (moment: number | null | undefined) =>
  `<time data-since="${moment ?? ''}"></time>`

export const countUp = () =>
  document.querySelectorAll<HTMLElement>('[data-since]').forEach((element) => {
    element.textContent = span(now() - Number(element.dataset.since))
  })

const CLOCK = new Intl.DateTimeFormat('en', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const CALENDAR = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' })

export const clock = (moment: number) => CLOCK.format(moment * 1000)

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0)

export const dayOf = (moment: number) => {
  const ago = Math.round((midnight(Date.now()) - midnight(moment * 1000)) / DAY)
  return [COPY.today, COPY.yesterday][ago] ?? CALENDAR.format(moment * 1000)
}

// The same, inside a sentence.
export const dayWithin = (moment: number) => {
  const day = dayOf(moment)
  return day === COPY.today || day === COPY.yesterday ? day.toLowerCase() : day
}
