// The environment a desktop app's main process reads, `process.env` or a test's own.
export type HookEnv = Readonly<Record<string, string | undefined>>

type HookOfProps = { isPackaged: boolean; env: HookEnv; name: string }

/**
 * A test hook's value: what an unpackaged run's environment names, else ''. A packaged app never
 * reads one, so the environment cannot move its data or its server.
 */
export const hookOf = ({ isPackaged, env, name }: HookOfProps): string =>
  isPackaged ? '' : (env[name] ?? '')

type ServerOriginFromProps = HookOfProps & {
  // What the build put in, '' or undefined when it named none.
  built: string | undefined
  // The app's name, which starts its warnings.
  appName: string
  // The server's public origin, played from when neither the hook nor the build names one.
  defaultOrigin: string
  isOrigin: (value: unknown) => value is string
  warn: (message: string) => void
}

/**
 * The server `/api` goes to: the one an unpackaged run's environment names under `name` (a test
 * hook), else the one the build names, else `defaultOrigin`. Anything named that is not an origin
 * is ignored, with a warning.
 */
export const serverOriginFrom = ({
  isPackaged,
  env,
  name,
  built,
  appName,
  defaultOrigin,
  isOrigin,
  warn,
}: ServerOriginFromProps): string => {
  const hook = hookOf({ isPackaged, env, name })
  if (isOrigin(hook)) return hook
  if (hook !== '') warn(`${appName} ignored ${name}: it is not an http or https origin.`)
  if (isOrigin(built)) return built
  if ((built ?? '') !== '') {
    warn(
      `${appName} was built with a ${name} that is not an http or https origin, so it uses ${defaultOrigin}.`,
    )
  }
  return defaultOrigin
}
