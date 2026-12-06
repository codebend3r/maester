import { BRAND_ICONS, type BrandIcon, brandIcon, el, link } from '@/dom'
import { formatBytes } from '@/releases'
import type { ReleaseFile } from '@/releases'

const CLASSES = { link: 'file-link', size: 'file-size' } as const

// The logo each platform's files wear.
const PLATFORM_ICONS = {
  mac: BRAND_ICONS.apple,
  windows: BRAND_ICONS.windows,
  androidTv: BRAND_ICONS.android,
  androidPhone: BRAND_ICONS.android,
} as const satisfies Record<ReleaseFile['platform'], BrandIcon>

type FileItemProps = {
  file: ReleaseFile
}

// A release file as one list item: its platform's logo, its label and its size, linking to the download.
export const fileItem = ({ file }: FileItemProps): HTMLElement =>
  el({
    tag: 'li',
    children: [
      link({
        href: file.url,
        className: CLASSES.link,
        children: [
          brandIcon({ name: PLATFORM_ICONS[file.platform] }),
          el({ tag: 'span', text: file.label }),
          el({ tag: 'span', className: CLASSES.size, text: formatBytes({ bytes: file.bytes }) }),
        ],
      }),
    ],
  })
