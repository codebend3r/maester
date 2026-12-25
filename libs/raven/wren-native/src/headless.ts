/**
 * What imports no React Native or Expo module, so bun's tests load it as the device does: Wren's
 * routes and the build's extra facts. What reaches the device is in `index.ts`.
 */
export {
  WREN_PAGES,
  WREN_ROUTES,
  WREN_SCREENS,
  WREN_TABS,
  albumsInOrderHref,
  collectionPathOf,
  genreHref,
  libraryHref,
  pageHref,
} from '@/routes'
export { WREN_ROUTE_PARAMS } from '@raven/wren'
export { BUILD_EXTRA } from '@/about/buildExtra'
