import { remote } from 'webdriverio'

import { APP_NAME } from '@/identity'
import { E2E_CONFIG } from '@e2e/e2eConfig'

// How long Appium keeps a session nobody asks anything of, in seconds.
const COMMAND_IDLE_S = 300

/**
 * What Vega's Appium driver is asked for: the device by its `vda://` address and the app by its
 * component's name. WebdriverIO's types know no `vega:` capability, so the object is named.
 */
const CAPABILITIES = {
  platformName: 'Vega',
  'appium:automationName': 'automation-toolkit/JSON-RPC',
  'vega:device': E2E_CONFIG.device,
  'appium:appURL': APP_NAME,
  // A flow watches the server for longer than Appium's minute while the player holds still.
  'appium:newCommandTimeout': COMMAND_IDLE_S,
} as const

// A WebdriverIO session on the app, through Vega's Appium driver.
export const openSession = () =>
  remote({
    hostname: '127.0.0.1',
    port: E2E_CONFIG.appiumPort,
    logLevel: 'error',
    capabilities: CAPABILITIES,
  })

export type Session = Awaited<ReturnType<typeof openSession>>

// An element whose text is `text`, as Vega's UI toolkit lists text in its page source.
export const byText = (text: string): string => `//*[text=${JSON.stringify(text)}]`

// A control whose label is `label`: a card or a button, which Vega lists by its description.
export const byLabel = (label: string): string => `//*[@description=${JSON.stringify(label)}]`

// The control labelled `label`, only while the remote is on it.
export const byFocusedLabel = (label: string): string =>
  `//*[@description=${JSON.stringify(label)} and @focused="true"]`

// The text field inside the box labelled `label`, only while the remote is in it: Vega names the box and focuses its field.
export const byFocusedField = (label: string): string =>
  `${byLabel(label)}//*[@role="edit" and @focused="true"]`
