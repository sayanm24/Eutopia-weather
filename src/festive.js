// Christmas look: website only, local dates 1 Dec to 6 Jan inclusive. Never in the Android app.
import { isNative } from './native.js'
import { inNewYear } from './newYear.js'

export const isFestive = (now = new Date()) =>
  !isNative && (now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6))

// New Year loading screen (fireworks), website only.
export const isNewYear = (now) => !isNative && inNewYear(now)
