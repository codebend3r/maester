export const trimPath = (path: string): string => path.replace(/\/+$/, '')

export const baseOf = (path: string): string => trimPath(path).split('/').at(-1) ?? ''

export const parentOf = (path: string): string => trimPath(path).split('/').slice(0, -1).join('/')

type UnderArgs = { path: string; root: string }

export const isUnder = ({ path, root }: UnderArgs): boolean =>
  trimPath(path).startsWith(`${trimPath(root)}/`)

// The letter folder a library files a title under: the first letter, with a digit as `#`.
export const letterOf = (folderName: string): string => {
  const first = folderName.charAt(0).toUpperCase()
  return /[A-Z]/.test(first) ? first : '#'
}
