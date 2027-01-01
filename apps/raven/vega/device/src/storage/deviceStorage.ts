import AsyncStorage from '@amazon-devices/react-native-async-storage__async-storage'
import { secretStateStorage } from '@raven/native/account'

/**
 * The app's own storage on this TV, which no other app on it can read, for what outlives a
 * launch. One that fails answers nothing and keeps nothing, so the app still works without it.
 */
export const deviceStorage = secretStateStorage({
  store: {
    getItemAsync: (key) => AsyncStorage.getItem(key),
    setItemAsync: (key, value) => AsyncStorage.setItem(key, value),
    deleteItemAsync: (key) => AsyncStorage.removeItem(key),
  },
})
