// Christmas look: website only, local dates 1 Dec to 6 Jan inclusive. Never in the Android app.
import { isNative } from './native.js'
import { inNewYear } from '../src/newYear.js'

export const isFestive = (now = new Date()) =>
  !isNative && (now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6))

// New Year loading screen (1 to 31 January), shared with the new site.
export const isNewYear = (now) => !isNative && inNewYear(now)
