// The one festival date table, shared by Music, wallpapers and the countdown card.
// Lunar festivals move every year: only published dates belong here, never a calculated guess. Extend it each year.
// `days` is the window around the date, in days. `q` is the YouTube mood; `byLang` overrides it.
// `music: false` marks days that only change wallpapers and the countdown, so song picks stay as they were.
const DAY = 86400e3
export const FESTIVALS = [
  { id: 'holi', name: 'Holi', india: true, dates: ['2025-03-14', '2026-03-04', '2027-03-22'], days: [-3, 1], q: 'holi songs' },
  { id: 'eid', name: 'Eid', india: true, dates: ['2025-03-31', '2026-03-20', '2027-03-10'], days: [-2, 2], q: 'eid mubarak songs', byLang: { en: 'eid nasheed' }, moon: true },
  { id: 'ganesh', name: 'Ganesh Chaturthi', india: true, dates: ['2025-08-27', '2026-09-14', '2027-09-04'], days: [-1, 9], q: 'ganpati songs' },
  { id: 'navratri', name: 'Navratri', india: true, dates: ['2025-09-22', '2026-10-11', '2027-09-30'], days: [0, 8], q: 'navratri garba songs' },
  // Durga Puja: Shashthi to Vijaya Dashami (dates below are Dashami).
  { id: 'durga', name: 'Durga Puja', india: true, dates: ['2025-10-02', '2026-10-20', '2027-10-09'], days: [-4, 0], q: 'durga puja songs', prefer: ['bn'] },
  { id: 'diwali', name: 'Diwali', india: true, dates: ['2025-10-20', '2026-11-08', '2027-10-29'], days: [-3, 2], q: 'diwali songs' },
  { id: 'lohri', name: 'Lohri & Sankranti', india: true, md: '01-13', days: [-1, 2], q: 'lohri songs',
    byLang: { bn: 'poush sankranti songs' } },
  { id: 'christmas', name: 'Christmas', india: false, md: '12-25', days: [-4, 1], q: 'christmas songs' },
  { id: 'newyear', name: 'New Year', india: false, md: '12-31', days: [-1, 1], q: 'new year party songs' },
  // Panchami tithi 11 Feb 2027, 03:04 to 12 Feb 03:18 IST (Drik Panchang; Prokerala agrees).
  { id: 'saraswati', name: 'Saraswati Puja', india: true, dates: ['2027-02-11'], days: [-2, 0], music: false },
  // 15 April in West Bengal for 2027 (Drik Panchang, publicholidays.in); Bangladesh keeps 14 April, inside the window.
  { id: 'boishakh', name: 'Pohela Boishakh', india: true, dates: ['2027-04-15'], days: [-2, 0], music: false, prefer: ['bn'] },
  { id: 'independence', name: 'Independence Day', india: true, md: '08-15', days: [-2, 0], music: false },
]

const dayOf = (local) => Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
const datesOf = (f, y) => (f.md ? [y - 1, y, y + 1].map((n) => `${n}-${f.md}`) : f.dates).map((d) => Date.parse(`${d}T00:00:00Z`))

/** Festivals whose window contains this local day. `local` holds the city's clock in its UTC fields. */
export function festivalsOn(local, { india = true, languages = [] } = {}) {
  const today = dayOf(local)
  const on = FESTIVALS.filter((f) => (india || !f.india) && datesOf(f, local.getUTCFullYear()).some((d) => {
    const diff = Math.round((today - d) / DAY)
    return diff >= f.days[0] && diff <= f.days[1]
  }))
  // Navratri and Durga Puja overlap: a Bengali listener gets Durga Puja first.
  const pref = (f) => (f.prefer?.some((l) => languages.includes(l)) ? 1 : 0)
  return on.sort((a, b) => pref(b) - pref(a))
}
export const musicFestivals = (local, india, languages) => festivalsOn(local, { india: india || languages.some((l) => l === 'hi' || l === 'bn'), languages }).filter((f) => f.music !== false)

/** The next festivals after today with whole days to go: [{ id, name, date (UTC ms), days, moon }]. */
export function upcomingFestivals(local, { india = true, limit = 3 } = {}) {
  const today = dayOf(local)
  return FESTIVALS.filter((f) => india || !f.india)
    .map((f) => { const date = datesOf(f, local.getUTCFullYear()).filter((d) => d >= today).sort((a, b) => a - b)[0]; return date ? { id: f.id, name: f.name, date, days: Math.round((date - today) / DAY), moon: Boolean(f.moon) } : null })
    .filter(Boolean).sort((a, b) => a.date - b.date).slice(0, limit)
}
