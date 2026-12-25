// The weather fact inside an alert, in the listener's language.
// Times are "around 5 PM": short-term rain data for India isn't accurate to the minute, so we never pretend it is.
const h12 = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
const hiPart = (h) => (h < 4 ? 'रात' : h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 20 ? 'शाम' : 'रात')

export function fact(lang, a) {
  const at = a.hour != null ? (lang === 'hindi' ? `${hiPart(a.hour)} ${a.hour % 12 || 12} बजे के आसपास` : `around ${h12(a.hour)}`) : ''
  const sure = a.agree
  const L = {
    english: {
      rain: () => `${sure ? 'Rain likely' : 'Chance of rain'} ${at}`,
      storm: () => `${sure ? 'Thunderstorm likely' : 'Chance of a thunderstorm'} ${at}`,
      heat: () => `It will feel like ${a.temp} today`,
      extreme: () => `Extreme heat: it will feel like ${a.temp} ${at}`,
      cold: () => `Down to ${a.temp} tonight`,
      air: () => `Air quality is ${a.word} now (US AQI ${a.aqi})`,
      night: () => `Clear sky tonight, ${a.temp}`,
      morning: () => `${a.now} now, up to ${a.max} today, ${a.rain == null ? 'no rain expected' : `${sure ? 'rain likely' : 'chance of rain'} ${at}`}`,
    },
    hinglish: {
      rain: () => `Baarish ${sure ? 'likely' : 'ka chance'} ${at}`,
      storm: () => `Toofan aur bijli ${sure ? 'likely' : 'ka chance'} ${at}`,
      heat: () => `Aaj ${a.temp} jaisa lagega`,
      extreme: () => `Bahut zyada garmi: ${at} ${a.temp} jaisa lagega`,
      cold: () => `Aaj raat ${a.temp} tak girega`,
      air: () => `Hawa abhi ${a.word} hai (US AQI ${a.aqi})`,
      night: () => `Aaj raat aasmaan saaf, ${a.temp}`,
      morning: () => `Abhi ${a.now}, aaj ${a.max} tak, ${a.rain == null ? 'baarish nahi dikh rahi' : `baarish ${sure ? 'likely' : 'ka chance'} ${at}`}`,
    },
    hindi: {
      rain: () => `${at} ${sure ? 'बारिश के पूरे आसार' : 'बारिश हो सकती है'}`,
      storm: () => `${at} ${sure ? 'आँधी और बिजली के पूरे आसार' : 'आँधी और बिजली की आशंका'}`,
      heat: () => `आज ${a.temp} जैसा लगेगा`,
      extreme: () => `भीषण गर्मी: ${at} ${a.temp} जैसा लगेगा`,
      cold: () => `आज रात पारा ${a.temp} तक गिरेगा`,
      air: () => `हवा अभी ${a.word} है (US AQI ${a.aqi})`,
      night: () => `आज रात आसमान साफ़, ${a.temp}`,
      morning: () => `अभी ${a.now}, आज ${a.max} तक, ${a.rain == null ? 'बारिश के आसार नहीं' : `${at} ${sure ? 'बारिश के पूरे आसार' : 'बारिश हो सकती है'}`}`,
    },
  }
  return L[lang][a.kind]()
}
export const AIR_WORD = {
  english: ['unhealthy', 'very unhealthy', 'dangerous'], hinglish: ['kharab', 'bahut kharab', 'khatarnak'], hindi: ['ख़राब', 'बहुत ख़राब', 'ख़तरनाक'],
}
const TITLE = {
  english: { rain: 'Rain ahead', storm: 'Thunderstorm warning', heat: 'Hot day', extreme: 'Extreme heat warning', cold: 'Cold night', air: 'Poor air warning', night: 'Clear night', morning: 'Your morning' },
  hinglish: { rain: 'Baarish aane wali hai', storm: 'Toofan ki chetavni', heat: 'Garam din', extreme: 'Bhayankar garmi ki chetavni', cold: 'Thandi raat', air: 'Kharab hawa ki chetavni', night: 'Saaf raat', morning: 'Aaj ka mausam' },
  hindi: { rain: 'बारिश की ख़बर', storm: 'आँधी की चेतावनी', heat: 'गर्म दिन', extreme: 'भीषण गर्मी की चेतावनी', cold: 'ठंडी रात', air: 'ख़राब हवा की चेतावनी', night: 'साफ़ रात', morning: 'आज का मौसम' },
}
export const title = (lang, kind) => TITLE[lang][kind]
