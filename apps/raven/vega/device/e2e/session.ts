import { remote } from 'webdriverio'

import { APP_NAME } from '@/identity'
import { E2E_CONFIG } from '@e2e/e2eConfig'

/**
 * What Vega's Appium driver is asked for: the device by its `vda://` address and the app by its
 * component's name. WebdriverIO's types know no `vega:` capability, so the object is named.
 */
const CAPABILITIES = {
  platformName: 'Vega',
  'appium:automationName': 'automation-toolkit/JSON-RPC',
  'vega:device': E2E_CONFIG.device,
  'appium:appURL': APP_NAME,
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
