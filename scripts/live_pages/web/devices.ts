import maester from '@apps/raven/splash/public/favicon.svg'
import raven from '@apps/raven/web/public/favicon.svg'
import wren from '@apps/wren/wren-web/public/favicon.svg'
import {
  DEVICES,
  PRODUCTS,
  STATES,
  type Device,
  type Item,
  type Product,
  type State,
} from '@/model'

const ICONS = {
  [PRODUCTS.raven]: raven,
  [PRODUCTS.wren]: wren,
  [PRODUCTS.maester]: maester,
} as const satisfies Record<Product, string>

// A rectangle: x, y, width, height and the radius of its corners.
type Box = readonly [x: number, y: number, width: number, height: number, radius: number]
type Drawn = { box: Box; name: string }
const rectangle = ({ box: [x, y, width, height, radius], name }: Drawn) =>
  `<rect class="${name}" x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}"/>`
const shell = (...box: Box) => rectangle({ box, name: 'shell' })

const DOTS = [19, 26, 33].map((x) => `<circle class="dot" cx="${x}" cy="31" r="2"/>`).join('')
const TV = `<path class="foot" d="M42 106 36 116M118 106l6 10"/>${shell(6, 20, 148, 86, 5)}`

// Each device, back to front: what it is made of, then the screen on it.
type Part = { body: string; screen: Box }
const PARTS = {
  [DEVICES.browser]: [{ body: shell(10, 24, 140, 94, 7) + DOTS, screen: [14, 38, 132, 76, 3] }],
  [DEVICES.laptop]: [
    {
      body: shell(24, 28, 112, 80, 7) + shell(8, 108, 144, 9, 4.5),
      screen: [29, 33, 102, 70, 3],
    },
  ],
  [DEVICES.phone]: [{ body: shell(55, 18, 50, 99, 11), screen: [59, 22, 42, 91, 8] }],
  [DEVICES.tablet]: [{ body: shell(39, 18, 82, 99, 9), screen: [45, 24, 70, 87, 5] }],
  [DEVICES.pair]: [
    { body: shell(24, 18, 82, 99, 9), screen: [30, 24, 70, 87, 5] },
    { body: shell(94, 49, 37, 68, 8), screen: [97, 52, 31, 62, 6] },
  ],
  [DEVICES.tv]: [{ body: TV, screen: [10, 24, 140, 78, 3] }],
  [DEVICES.stick]: [{ body: TV + shell(134, 98, 12, 19, 3), screen: [10, 24, 140, 78, 3] }],
} as const satisfies Record<Device, readonly Part[]>

const crossOf = ([x, y, width, height]: Box) => {
  const arm = Math.min(width, height) * 0.62 * 0.24
  const [across, down] = [x + width / 2, y + height / 2]
  return `<path class="cross" d="M${across - arm} ${down - arm}l${arm * 2} ${arm * 2}M${across + arm} ${down - arm}l${-arm * 2} ${arm * 2}"/>`
}

// Every screen cuts its picture to its own corners, by an id no other one has.
const counted = { screens: 0 }

type Screen = { box: Box; product: Product; isBroken: boolean }
const screenOf = ({ box, product, isBroken }: Screen) => {
  const [x, y, width, height, radius] = box
  const id = `c${counted.screens}`
  counted.screens += 1
  const size = Math.min(width, height) * 0.62
  const bird = `<image class="bird" href="${ICONS[product]}" x="${x + (width - size) / 2}" y="${y + (height - size) / 2}" width="${size}" height="${size}"/>`
  const beam = `<rect class="beam" x="${x - 30}" y="${y}" width="70" height="${height}"/>`
  return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}"/></clipPath><g clip-path="url(#${id})">${rectangle({ box, name: 'screen' })}${bird}${beam}</g>${isBroken ? crossOf(box) : ''}`
}

type Pictured = { item: Pick<Item, 'device' | 'product'>; state: State }
// A device with its product's icon on the screen, lit as its state says.
export const picture = ({ item: { device, product }, state }: Pictured) => {
  const isBroken = state === STATES.failed || state === STATES.stopped
  const parts = PARTS[device].map(
    ({ body, screen }) => body + screenOf({ box: screen, product, isBroken }),
  )
  return `<svg class="${state} ${product}" viewBox="0 0 160 118" aria-hidden="true">${parts.join('')}</svg>`
}
