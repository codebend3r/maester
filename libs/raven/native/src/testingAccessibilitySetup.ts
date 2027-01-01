import { afterEach, jest } from '@jest/globals'
import type * as TestingLibrary from '@testing-library/react-native'
import { expectAccessible } from '@/test/accessibility'

/**
 * Turns every screen test of an app into an accessibility check (its `axe` script): the screen as each test
 * leaves it is read as a screen reader reads it. It runs before the app's `jestSetup.ts`, whose import of the
 * Testing Library clears the screen after each test, and so loads the library only once one is over.
 */
afterEach(() => {
  const { screen } = jest.requireActual<typeof TestingLibrary>('@testing-library/react-native')
  // A test that drew nothing has nothing to read.
  if (screen.isDetached) return
  expectAccessible(screen.toJSON())
})
