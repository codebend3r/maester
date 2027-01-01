import { WREN_PATHS } from '@raven/wren'
import { defineAxeSuite } from '@tooling/web/axe'

defineAxeSuite({
  paths: [WREN_PATHS.home, WREN_PATHS.library, WREN_PATHS.search, WREN_PATHS.settings],
})
