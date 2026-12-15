import { type AudioBitrate, isAudioBitrate, isRecord, nullable } from '@raven/core'
import { DEFAULT_SHARED_PREFS } from '@raven/wren'
import { createWrenPrefsStore } from '@raven/wren-data'

// The storage limits Settings offers, in gigabytes; null is no limit.
export const STORAGE_LIMITS_GB = [null, 2, 5, 10, 20] as const

type StorageLimitGb = (typeof STORAGE_LIMITS_GB)[number]

const isStorageLimitGb = (value: unknown): value is StorageLimitGb =>
  STORAGE_LIMITS_GB.some((limit) => limit === value)

// A cellular quality: a transcode's bitrate, or null for the file itself.
const isCellularKbps = nullable(isAudioBitrate)

// What the phone keeps of the listener's choices beside every Wren's.
type PhonePrefs = {
  // The bitrate a track streams at on a mobile network; null streams the file itself.
  cellularKbps: AudioBitrate | null
  // How much the downloads may take, in gigabytes; null for no limit.
  storageLimitGb: StorageLimitGb
}

/**
 * A fresh install: the file itself on cellular as on Wi-Fi (only the listener's own choice
 * streams a transcode; nothing asks whether the device is at home) and no storage limit.
 */
const DEFAULT_PHONE_PREFS: PhonePrefs = { cellularKbps: null, storageLimitGb: null }

// Every pref of a fresh install, the phone's own and every Wren's.
export const DEFAULT_WREN_PREFS = { ...DEFAULT_PHONE_PREFS, ...DEFAULT_SHARED_PREFS } as const

// What was read back, each preference kept only where it is one, the default otherwise.
const phonePrefsOf = (saved: unknown): PhonePrefs => {
  const kept = isRecord(saved) ? saved : {}
  return {
    cellularKbps: isCellularKbps(kept.cellularKbps)
      ? kept.cellularKbps
      : DEFAULT_PHONE_PREFS.cellularKbps,
    storageLimitGb: isStorageLimitGb(kept.storageLimitGb)
      ? kept.storageLimitGb
      : DEFAULT_PHONE_PREFS.storageLimitGb,
  }
}

/**
 * Prefs read back from an older version, brought to this one. Version 0 defaulted the cellular
 * stream to a 256 kbps transcode, which the server makes whole before it answers, so away from
 * home every track waited on it; 1 moves those installs to the file itself.
 */
const CELLULAR_FILE_VERSION = 1

type MigratePhonePrefsProps = { extra: PhonePrefs; version: number }

const migratedPhonePrefsOf = ({ extra, version }: MigratePhonePrefsProps): PhonePrefs =>
  version < CELLULAR_FILE_VERSION
    ? { ...extra, cellularKbps: DEFAULT_PHONE_PREFS.cellularKbps }
    : extra

// Settings' themes, download and streaming choices, persisted to AsyncStorage and guarded when read.
export const { useWrenPrefs, useThemeChoice, configureWrenPrefs } = createWrenPrefsStore({
  defaults: DEFAULT_PHONE_PREFS,
  extraOf: phonePrefsOf,
  migrate: migratedPhonePrefsOf,
})
