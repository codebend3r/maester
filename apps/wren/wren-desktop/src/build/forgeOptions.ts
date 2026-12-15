import { join } from 'node:path'

/**
 * What forge.config.ts and the main process share. Forge loads its config with jiti, which does
 * not read tsconfig `paths`, so this file imports nothing from the project.
 */

/**
 * Wren's web app's build, from this project's folder. Forge copies it into the app's resources
 * under its own name, and unpackaged the web host serves it from here.
 */
export const WEB_DIST = join('..', 'wren-web', 'dist')

/**
 * The Wren mark as the app icon, from this project's folder and without an extension: the
 * packager adds `.icns` on macOS, and an unpackaged launch puts the `.png` in the Dock. The `.icns`
 * is made from the `.png` with `sips` and `iconutil` (`scripts/make_icon.sh`).
 */
export const APP_ICON = join('resources', 'icon')

// What the dmg is named by: `wren-<version>-<arch>.dmg`.
export const DMG_FILE_STEM = 'wren'

// The macOS tool that seals a packaged app ad hoc.
export const AD_HOC_SIGNER = 'codesign'

type AdHocArgsProps = { app: string }

/**
 * `codesign`'s arguments to seal a packaged app ad hoc when no identity signs it, so Apple
 * silicon runs it: Wren holds no code outside the places `--deep` signs (no addon, no libmpv).
 */
export const adHocArgs = ({ app }: AdHocArgsProps): string[] => [
  '--force',
  '--deep',
  '--sign',
  '-',
  app,
]
