// Christmas look: website only, local dates 1 Dec to 6 Jan inclusive. Never in the Android app.
import { isNative } from './native.js'

export const isFestive = (now = new Date()) =>
  !isNative && (now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6))
