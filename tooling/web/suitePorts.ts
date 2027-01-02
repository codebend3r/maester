/**
 * Where each browser suite serves its page, one port a suite so they can all run at once. The Raven
 * server fixture's ports are `FIXTURE_SERVER`'s (`@raven/core/fixtureServer`), the web apps'
 * Lighthouse servers listen on 4173 to 4180, which each lighthouserc.json names too, and
 * maester.tv's dev server on 5190.
 */
export const SUITE_PORTS = {
  splashFlows: 4190,
  splashAxe: 4191,
  sparrowAxe: 4192,
  // The desktop apps' pages, off the apps' own ports, so a suite runs while its app is open.
  ravenDesktopAxe: 4193,
  wrenDesktopAxe: 4194,
  componentsAxe: 4195,
} as const
