type ElProps<Tag extends keyof HTMLElementTagNameMap> = {
  tag: Tag
  className?: string
  text?: string
  children?: readonly Element[]
}

// One element with its class and its text or children, built without markup strings.
export const el = <Tag extends keyof HTMLElementTagNameMap>({
  tag,
  className,
  text,
  children,
}: ElProps<Tag>): HTMLElementTagNameMap[Tag] => {
  const node = document.createElement(tag)
  if (className !== undefined) node.className = className
  if (text !== undefined) node.textContent = text
  if (children !== undefined) node.replaceChildren(...children)
  return node
}

type LinkProps = Omit<ElProps<'a'>, 'tag'> & { href: string }

export const link = ({ href, ...rest }: LinkProps): HTMLAnchorElement => {
  const node = el({ tag: 'a', ...rest })
  node.href = href
  return node
}

const SVG = { namespace: 'http://www.w3.org/2000/svg', svg: 'svg', use: 'use' } as const
const SPRITE = '/brand/icons.svg'
const ICON_ATTRIBUTES = { className: 'class', hidden: 'aria-hidden', href: 'href' } as const
const BRAND_ICON_CLASS = 'icon icon-brand'

// The platform logos in the icon sprite, by the id of each one's symbol.
export const BRAND_ICONS = {
  apple: 'apple',
  android: 'android',
  windows: 'windows',
} as const
export type BrandIcon = (typeof BRAND_ICONS)[keyof typeof BRAND_ICONS]

type BrandIconProps = { name: BrandIcon }

// A platform's logo from the sprite, hidden from a screen reader: the text beside it names it.
export const brandIcon = ({ name }: BrandIconProps): SVGSVGElement => {
  const svg = document.createElementNS(SVG.namespace, SVG.svg)
  const use = document.createElementNS(SVG.namespace, SVG.use)
  svg.setAttribute(ICON_ATTRIBUTES.className, BRAND_ICON_CLASS)
  svg.setAttribute(ICON_ATTRIBUTES.hidden, String(true))
  use.setAttribute(ICON_ATTRIBUTES.href, `${SPRITE}#${name}`)
  svg.append(use)
  return svg
}
