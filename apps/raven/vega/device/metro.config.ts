import { getDefaultConfig, mergeConfig } from '@react-native/metro-config'
import { join, resolve } from 'node:path'

const PROJECT = import.meta.dirname
const WORKSPACE = resolve(PROJECT, '..', '..', '..', '..')
const SOURCE = join(PROJECT, 'src')
const ALIAS = '@/'

/**
 * The workspace libraries the app imports. This project installs on its own, outside Bun's
 * workspaces (see apps/raven/vega/CLAUDE.md), so Metro finds them by path and watches their
 * folders; each one's `exports` then point it at the built `dist`.
 */
const WORKSPACE_LIBRARIES = {
  '@raven/core': join(WORKSPACE, 'libs', 'raven', 'core'),
  '@raven/native': join(WORKSPACE, 'libs', 'raven', 'native'),
  // Only its `search` entry (`useSearch`) and its `queries` entry (the shared query layer).
  '@raven/ui': join(WORKSPACE, 'libs', 'raven', 'ui'),
  // The app imports nothing from it, but core's built files do.
  '@shared/http': join(WORKSPACE, 'libs', 'shared', 'http'),
} as const

type ResolveRequest = NonNullable<ReturnType<typeof getDefaultConfig>['resolver']['resolveRequest']>

const defaults = getDefaultConfig(PROJECT)

/**
 * The React Native CLI's own resolver, which sends `react-native` to Vega's
 * `@amazon-devices/react-native-kepler`. A project's `resolveRequest` replaces it in the merge,
 * so this one hands every request on to it.
 */
const platformResolve: ResolveRequest =
  defaults.resolver.resolveRequest ??
  ((context, moduleName, platform) => context.resolveRequest(context, moduleName, platform))

// `@/` is the app's own `src`, as tsconfig's `paths` say.
const resolveRequest: ResolveRequest = (context, moduleName, platform) =>
  platformResolve(
    context,
    moduleName.startsWith(ALIAS) ? join(SOURCE, moduleName.slice(ALIAS.length)) : moduleName,
    platform,
  )

export default mergeConfig(defaults, {
  watchFolders: Object.values(WORKSPACE_LIBRARIES),
  resolver: {
    extraNodeModules: WORKSPACE_LIBRARIES,
    // The libraries' files, compiled here, need Babel's helpers, which only this project installs.
    nodeModulesPaths: [join(PROJECT, 'node_modules')],
    resolveRequest,
  },
})
