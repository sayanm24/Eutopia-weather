// What a song feels like, decided by the song itself and never by the weather. Clues, strongest first: songs we know, words in
// the title, the video's own tags and genre, the artist, and last the open database's listening models (often wrong alone).
// h: four hues (0..1) · s, l: their saturation and lightness · dots: what drifts in the light (MusicScene) · bpm: a typical tempo
import { DESI_LETTERS, DESI_SINGERS, desiSong } from './desi.js'

export const MODES = {
  chill: { label: 'Chill', energy: 0.3, bpm: 84, h: [0.55, 0.49, 0.6, 0.45], s: [0.62, 0.6, 0.6, 0.5], l: [0.42, 0.4, 0.34, 0.26], dots: 'frost', tint: [0.72, 0.95, 1] },
  sad: { label: 'Sad', energy: 0.25, bpm: 76, h: [0.62, 0.59, 0.66, 0.57], s: [0.42, 0.3, 0.45, 0.35], l: [0.32, 0.36, 0.22, 0.14], dots: 'rain', tint: [0.68, 0.8, 1] },
  romantic: { label: 'Romantic', energy: 0.42, bpm: 88, h: [0.94, 0.98, 0.88, 0.8], s: [0.62, 0.66, 0.5, 0.45], l: [0.46, 0.54, 0.36, 0.26], dots: 'petals', tint: [1, 0.62, 0.74] },
  happy: { label: 'Warm', energy: 0.62, bpm: 108, h: [0.075, 0.1, 0.03, 0.98], s: [0.82, 0.85, 0.74, 0.6], l: [0.48, 0.52, 0.46, 0.36], dots: 'gold', tint: [1, 0.88, 0.5] },
  party: { label: 'Party', energy: 0.9, bpm: 124, h: [0.86, 0.52, 0.74, 0.94], s: [0.85, 0.85, 0.8, 0.85], l: [0.46, 0.44, 0.42, 0.5], dots: 'confetti', tint: [1, 1, 1] },
  rage: { label: 'Rage', energy: 1, bpm: 140, h: [0.995, 0.01, 0.985, 0], s: [0.9, 0.92, 0.85, 0.6], l: [0.13, 0.27, 0.04, 0.01], dots: 'fire', tint: [1, 0.45, 0.1] },
  epic: { label: 'Epic', energy: 0.8, bpm: 112, h: [0.075, 0.02, 0.62, 0.095], s: [0.75, 0.7, 0.5, 0.85], l: [0.4, 0.24, 0.16, 0.5], dots: 'sparks', tint: [1, 0.8, 0.42] },
  devotional: { label: 'Devotional', energy: 0.45, bpm: 92, h: [0.07, 0.095, 0.045, 0.95], s: [0.9, 0.85, 0.8, 0.5], l: [0.4, 0.44, 0.28, 0.18], dots: 'marigold', tint: [1, 0.74, 0.2] },
  dreamy: { label: 'Dreamy', energy: 0.35, bpm: 80, h: [0.74, 0.68, 0.82, 0.63], s: [0.52, 0.5, 0.48, 0.55], l: [0.4, 0.32, 0.38, 0.18], dots: 'stars', tint: [0.88, 0.82, 1] },
}
export const MODE_IDS = Object.keys(MODES)

// Songs whose feeling their names don't tell.
const KNOWN = {
  rage: 'killing in the name|break stuff|psychosocial|duality|enter sandman|master of puppets|chop suey|toxicity|bulls on parade|headstrong|bodies|down with the sickness|apna time aayega|sher aaya sher|zinda banda|arjan vailly|saanu kehndi|animal|sultan|toofan|rap god|till i collapse|humble|dna|sicko mode|goosebumps|industry baby|fe!n|murder in my mind|rave|metamorphosis|close eyes|jamal kudu|bezubaan|monster|kar har maidaan fateh|malhari|khalbali',
  party: 'kala chashma|badtameez dil|london thumakda|ghungroo|jhoome jo pathaan|levels|titanium|uptown funk|gangnam style|naatu naatu|lungi dance|the breakup song|kar gayi chull|abhi toh party|saturday saturday|aankh marey|dilbar|garmi|nashe si chadh gayi|balam pichkari|don t start now|blinding lights|one kiss|animals|wake me up|tauba tauba|aaj ki raat|chaiyya chaiyya|dhoom|shape of you|desi girl|tareefan|kajra re|besharam rang',
  sad: 'channa mereya|agar tum saath ho|someone like you|hurt|tujhe bhula diya|kabira|phir le aya dil|bekhayali|tadap tadap|let her go|fix you|the night we met|someone you loved|when i was your man|main dhoondne ko|hamari adhuri kahani|judaai|luka chuppi|tujhe kitna chahne lage|khairiyat|when the party s over|all i want|lovely|muskurane|mareez e ishq|roi na|filhall|tune jo na kaha',
  romantic: 'tum hi ho|raabta|perfect|all of me|kesariya|tum se hi|pehla nasha|tujh mein rab dikhta hai|apna bana le|tere vaaste|hawayein|gerua|janam janam|thinking out loud|until i found you|a thousand years|raatan lambiyan|ranjha|tera ban jaunga|pal pal dil ke paas|heeriye|chaleya|o maahi|satranga|mangal rang|pee loon|just the way you are|jeene laga hoon|sajni|ve kamleya|subhanallah|enna sona|zaalima',
  happy: 'happy|here comes the sun|ilahi|three little birds|on top of the world|good life|love you zindagi|yeh ishq haaye|matargashti|galliyan|sunflower|watermelon sugar|walking on sunshine|good time|phir se ud chala|sooraj dooba|kheech meri photo|gallan goodiyan|shake it off|counting stars|best day of my life|dynamite|senorita',
  chill: 'sunset lover|weightless|iktara|teardrop|khaabon ke parinday|kun faya kun|phir se ud chala|breathe|say you won t let go|banana pancakes|better together|tera hone laga hoon|riptide|location|coffee|sweater weather|cold little heart|kho gaye hum kahan|patakha guddi|tu jaane na|baarishein|cold mess',
  epic: 'viva la vida|time|radioactive|believer|zinda|lakshya|chak de india|bahubali|baahubali|saahore|thunder|centuries|hall of fame|eye of the tiger|we will rock you|warriors|kgf|dheevara|jai ho|vande mataram|maa tujhe salaam|lehra do|teri mitti|ae watan|sadda haq|brothers anthem|legends never die|demons|interstellar|experience|bhaag milkha bhaag',
  devotional: 'hanuman chalisa|shiv tandav|achyutam keshavam|deva deva|namo namo|bam lahiri|har har shambhu|jai shri ram|ram siya ram|mere ghar ram aaye hain|krishna flute|gayatri mantra|om jai jagdish|deva shree ganesha|khwaja mere khwaja|arziyan|maula mere maula|raghupati raghav|o palanhaare',
  dreamy: 'heat waves|after dark|space song|resonance|midnight city|dreams|snowfall|apocalypse|cigarettes after sex|summertime sadness|video games|lovers rock|husn|kasoor|cold cold cold|tum ho|the less i know the better|starboy|die for you|save your tears|chaand baaliyan|sweet dreams',
}
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}!]+/gu, ' ').trim()
const songs = new Map(Object.entries(KNOWN).flatMap(([m, l]) => l.split('|').map((n) => [n, m])).reverse())

// Words in a title or in the tags of its video.
const WORDS = {
  rage: /\b(rage|angry|anger|metal(core)?|hardcore|phonk|drill|diss|trap|gym|workout|beast|savage|villain|khoon|badla|dushman|gunda|gangsta|sher|hard ?rock|punk|thrash|nu metal|aggressive|war|khatarnak|baaghi|toofani)\b/,
  party: /\b(party|dance|dj|club|edm|house|disco|garba|dandiya|bhangra|nach|naach|thumka|item song|remix|mashup|electro\w*|techno|trance|daaru|desi beat|jhoom\w*|dance pop|funk)\b/,
  sad: /\b(sad|broken|heartbreak|breakup|judaa?i|alone|lonely|tanha\w*|dard|bewafa\w*|aansu|tears?|cry|crying|rula\w*|alvida|bichh?a?d\w*|udaas|miss(ing)? you|gham|adhur\w*|emotional|blues)\b/,
  romantic: /\b(love|romantic|romance|ishq|pyaa?r|mohabbat|dil|sanam|jaana?|janam|saajan|sajna|sajni|valentine|wedding|shaadi|mehndi|dulha\w*|bhalobasha|prem|kiss|heart|mahi|maahi|humsafar)\b/,
  happy: /\b(happy|sunshine|summer|smile|khushi|zindagi|masti|holiday|feel ?good|good vibes|fun|reggae|cheerful|celebration|birthday|spring|sunny)\b/,
  chill: /\b(chill\w*|relax\w*|calm|sleep|lo ?fi|acoustic|unplugged|ambient|study|peaceful|soothing|sufi|jazz|bossa|meditation|spa|soft|coffee|rain|baarish|slow)\b/,
  epic: /\b(epic|anthem|theme|cinematic|orchestra\w*|soundtrack score|motivation\w*|patriotic|desh|bharat|india|warrior|victory|jeet|power|trailer|rise|legend|hero|classical|symphon\w*)\b/,
  devotional: /\b(bhajan|aarti|kirtan|mantra|chalisa|devotional|bhakti|nasheed|naat|qawwali|gospel|worship|ram|shri|shree|krishna|kanha|shiv|shiva|tandav|mahadev|bholenath|ganesh\w*|ganpati|durga|hanuman|radha|govind|maa kali|allah|maula|waheguru|shabad|mangal|jesus|hymn|christmas)\b/,
  dreamy: /\b(dream\w*|night|midnight|raat|chaa?nd|moon|stars?|sitar[ae]|slowed|reverb|synthwave|shoegaze|vaporwave|space|galaxy|neon|indie pop|psychedelic|r b|alternative r b)\b/,
}
const ARTISTS = {
  rage: /slipknot|metallica|rage against|limp bizkit|system of a down|korn|disturbed|slayer|megadeth|bloodywood|emiway|raftaar|divine|seedhe maut|kr\$na|krsna|travis scott|playboi carti|kordhell|dvrst|eminem|linkin park|skillet|three days grace|papa roach|xxxtentacion|dmx/,
  party: /badshah|honey singh|benny dayal|david guetta|avicii|calvin harris|martin garrix|marshmello|tiesto|dj |diljit|mika singh|neha kakkar|major lazer|pitbull|black eyed peas|dua lipa|bruno mars|daft punk|skrillex|alan walker|guru randhawa|daler mehndi|chainsmokers|nora fatehi|bts|blackpink/,
  sad: /adele|lewis capaldi|b praak|james arthur|passenger|joji|jubin nautiyal|rahat fateh/,
  romantic: /arijit singh|ed sheeran|john legend|armaan malik|atif aslam|shreya ghoshal|darshan raval|kumar sanu|udit narayan|alka yagnik|stephen sanchez|sam smith|mithoon|sid sriram|\bkk\b/,
  happy: /pharrell|bob marley|jason mraz|one direction|taylor swift|meghan trainor|amit trivedi|benny blanco|harry styles|jack johnson/,
  chill: /petit biscuit|marconi union|massive attack|bonobo|tycho|odesza|prateek kuhad|the local train|khalid|norah jones|lucky ali|papon|kavita seth|nucleya chill|lauv|jeremy zucker/,
  epic: /hans zimmer|two steps from hell|imagine dragons|coldplay|m m keeravani|keeravani|ravi basrur|audiomachine|fall out boy|onerepublic|queen|siddharth mahadevan|thirty seconds/,
  devotional: /anup jalota|jaya kishori|hansraj raghuwanshi|krishna das|swasti mehul|nusrat fateh|sami yusuf|hariharan|anuradha paudwal|maher zain/,
  dreamy: /lana del rey|cigarettes after sex|the weeknd|beach house|m83|tame impala|glass animals|billie eilish|anuv jain|frank ocean|arctic monkeys|sza|mitski/,
}

/**
 * The mode of a song. clues: { tags: [words of its video or artist], ears: listening models 0..1 }.
 * Returns { id, sure }: sure = false means nothing was found, and the look is picked by the song's own name.
 */
export function modeOf({ title = '', artist = '' }, clues = {}) {
  const name = plain(title); const by = ` ${plain(artist)} `
  const base = plain(String(title).split(/\s*[([|–—]|\s+-\s+/)[0])
  const score = Object.fromEntries(MODE_IDS.map((m) => [m, 0]))
  const known = songs.get(base)
  if (known) score[known] += 9
  const desi = desiSong(title); if (desi && !known) score[desi.mode] += 9
  for (const m in DESI_LETTERS) if (DESI_LETTERS[m].test(title)) score[m] += 4
  for (const m in DESI_SINGERS) if (DESI_SINGERS[m].test(by)) score[m] += 1.6 // less than any word in the title
  // "remix", "slowed" and the like change what a known song feels like
  const version = /\b(slowed|reverb)\b/.test(name) ? 'dreamy' : /\blo ?fi\b/.test(name) ? 'chill' : /\bphonk\b/.test(name) ? 'rage' : /\b(remix|mashup|dj|dance mix)\b/.test(name) ? 'party' : null
  if (version) score[version] += 11
  for (const m of MODE_IDS) {
    if (WORDS[m].test(name)) score[m] += 4
    if (ARTISTS[m].test(by)) score[m] += 2.5
  }
  // A video's tags are often stuffed with every mood, so each mode is worth only its share of them.
  const hits = Object.fromEntries(MODE_IDS.map((m) => [m, (clues.tags || []).filter((t) => WORDS[m].test(plain(t))).length]))
  const all = Object.values(hits).reduce((a, b) => a + b, 0)
  if (all) for (const m of MODE_IDS) score[m] += (hits[m] / all) * Math.min(5, 2 + all * 0.5)
  const e = clues.ears
  if (e) {
    if (e.aggressive > 0.75) score.rage += 2.2
    if (e.party > 0.65 && e.relaxed < 0.6) score.party += 1.8
    if (e.sad > 0.55 && e.party < 0.3) score.sad += 1.4
    if (e.happy > 0.65) score.happy += 1.4
    if (e.relaxed > 0.9 && e.party < 0.15 && e.aggressive < 0.2) score.chill += 1.2
  }
  const [id, top] = Object.entries(score).sort((a, b) => b[1] - a[1])[0]
  if (top >= 1) return { id, sure: true }
  let s = 7; for (const ch of name + by) s = (s * 31 + ch.charCodeAt(0)) % 9973
  return { id: ['happy', 'dreamy', 'romantic', 'chill'][s % 4], sure: false }
}
