/**
 * The environment variables an unpackaged run reads, for the end to end suite: a throwaway
 * profile, and another Raven for `/api`. A packaged app reads neither, so the environment cannot
 * move Wren's sign-in, its settings or where its window was.
 */
export const TEST_HOOKS = {
  serverOrigin: 'WREN_DESKTOP_SERVER_ORIGIN',
  userData: 'WREN_DESKTOP_USER_DATA',
} as const
