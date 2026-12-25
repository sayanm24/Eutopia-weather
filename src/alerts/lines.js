// What alerts say. {f} is the weather fact ("Rain likely around 5 PM") and every line must hold it: src/alerts/facts.js
// writes it from the forecast, so a joke can never go out without the useful part.
// House rules: a witty friend, never a translated advert. Nothing about bodies, gender, religion or relationships,
// no guilt, no pressure. Storms, extreme heat and dangerous air have one clear, serious wording each.
export const LANGS = [{ id: 'hinglish', label: 'Hinglish' }, { id: 'english', label: 'English' }, { id: 'hindi', label: 'हिन्दी' }]
export const TONES = [{ id: 'funny', label: 'Funny' }, { id: 'flirty', label: 'Flirty' }, { id: 'simple', label: 'Simple' }]

export const LINES = {
  hinglish: {
    funny: {
      rain: [
        '{f}. Umbrella le lo, hero. Slow-motion entry baad mein.',
        '{f}. Kapde chhat pe hain? Unhe bhi bata do.',
        '{f}. Safed joote? Plan B ready rakho.',
        'Badal meeting kar rahe hain. Agenda: {f}.',
        '{f}. Pakode ka scene aaj legally allowed hai.',
      ],
      heat: [
        '{f}. Sooraj aaj overtime pe hai. Paani saath rakho.',
        '{f}. Aaj shaded parking ki value property jaisi hai.',
        '{f}. Fan ne bhi haath khade kar diye. Nimbu paani time.',
      ],
      cold: [
        '{f}. Razai se bahar aana aaj ka sabse bada project hai.',
        '{f}. Jacket pack karo, attitude se thand nahi rukti.',
        '{f}. Chai ka doosra cup aaj shauk nahi, planning hai.',
      ],
      night: [
        '{f}. Taare full attendance mein hain. Upar dekho.',
        '{f}. Chhat pe free show, ticket zero.',
        '{f}. Phone neeche, nazar upar. Bas do minute.',
      ],
      morning: [
        'Good morning. {f}. Alarm jeet gaya, ab din tumhara.',
        'Neend khul gayi? Badhai ho. {f}.',
        '{f}. Chai pehle, duniya baad mein.',
        'Aaj ka trailer: {f}. Poori picture bahar.',
        'Snooze ka quota khatam. {f}.',
      ],
    },
    flirty: {
      rain: [
        '{f}. Yeh baarish bhi na, timing tumse hi seekhi hai.',
        '{f}. Playlist ready hai, tum bas khidki kholo.',
        '{f}. Ek chhata, do chai, baaki mausam sambhal lega.',
        'Badal ne tumhara naam poocha hai. {f}.',
        '{f}. Bheegne ka mann ho toh mausam ne haan bol di hai.',
      ],
      heat: [
        '{f}. Itni garmi, aur phir bhi cool sirf tum.',
        '{f}. Sooraj ghoor raha hai. Sunglasses pehno, use jalne do.',
        '{f}. Aaj ice cream ka pehla scoop tumhare naam.',
      ],
      cold: [
        '{f}. Mausam ne kaha hai: chai, shawl aur tumhari favourite playlist.',
        '{f}. Thandi hawa aayi hai, tumhara haal poochne.',
        '{f}. Aaj ki shaam garam coffee ke naam. Tum bhi aa jao.',
      ],
      night: [
        '{f}. Chaand time pe aa gaya. Ab tumhari baari.',
        '{f}. Taare chamak rahe hain, lagta hai kisi ko impress karna hai.',
        '{f}. Chhat bula rahi hai. Mausam ne seat rakhi hai.',
      ],
      morning: [
        'Good morning. {f}. Subah ne tumhare liye dress up kiya hai.',
        '{f}. Sooraj nikla, par entry tumhari baaki hai.',
        'Suno, {f}. Mausam aaj mood mein hai.',
        '{f}. Aaj ka din tumse milne ke liye ready baitha hai.',
        'Subah ki pehli khabar: {f}. Doosri: din tumhare saath achcha lagega.',
      ],
    },
  },
  english: {
    funny: {
      rain: [
        '{f}. Take the umbrella. The bold entrance can wait.',
        '{f}. If your laundry is outside, it’s about to be washed again.',
        '{f}. White shoes, this is your official warning.',
        'The clouds have called a meeting. On the agenda: {f}.',
        '{f}. Snacks by the window are now a sensible plan.',
      ],
      heat: [
        '{f}. The sun has taken on extra shifts. Keep water close.',
        '{f}. A shady parking spot is worth more than the car today.',
        '{f}. Even the fan has asked for a break.',
      ],
      cold: [
        '{f}. Leaving the blanket counts as an achievement today.',
        '{f}. Confidence isn’t a jacket. Bring the jacket.',
        '{f}. A second cup of tea is simply good planning.',
      ],
      night: [
        '{f}. The stars have full attendance. Look up.',
        '{f}. Free show on the roof. No ticket, no queue.',
        '{f}. Phone down, chin up. Two minutes is enough.',
      ],
      morning: [
        'Good morning. {f}. The alarm won, the rest of the day is yours.',
        'You’re up. Impressive. {f}.',
        '{f}. Tea first, world second.',
        'Today’s trailer: {f}. The full film is outside.',
        'Your snooze budget is spent. {f}.',
      ],
    },
    flirty: {
      rain: [
        '{f}. The rain clearly learned its timing from you.',
        '{f}. You open the window, the playlist will handle the rest.',
        '{f}. One umbrella, two teas, and the weather does the talking.',
        'A cloud was asking about you. {f}.',
        '{f}. If you were waiting for a sign to dance in it, hello.',
      ],
      heat: [
        '{f}. This hot out, and you’re still the coolest thing around.',
        '{f}. The sun is staring. Put on sunglasses and let it.',
        '{f}. The first scoop of ice cream has your name on it.',
      ],
      cold: [
        '{f}. The weather suggests tea, a shawl and your favourite song.',
        '{f}. A cool breeze came by, just to ask how you are.',
        '{f}. This evening belongs to hot coffee. You’re invited.',
      ],
      night: [
        '{f}. The moon showed up on time. Your turn.',
        '{f}. The stars are trying hard tonight. Someone must be watching.',
        '{f}. The roof is calling, and it saved you a seat.',
      ],
      morning: [
        'Good morning. {f}. The day dressed up for you.',
        '{f}. The sun has made its entrance. Now for yours.',
        'Hello, you. {f}. The sky is in a good mood.',
        '{f}. Today has been waiting to meet you.',
        'First news of the day: {f}. Second: the day looks good with you in it.',
      ],
    },
  },
  hindi: {
    funny: {
      rain: [
        '{f}। छाता ले लो, हीरो। स्लो-मोशन एंट्री बाद में।',
        '{f}। छत पर कपड़े हैं? उन्हें भी ख़बर कर दो।',
        '{f}। सफ़ेद जूतों के लिए आज छुट्टी का दिन है।',
        'बादलों की बैठक चल रही है। फ़ैसला: {f}।',
        '{f}। पकौड़ों की फ़ाइल पास हो गई है।',
      ],
      heat: [
        '{f}। सूरज आज ओवरटाइम पर है। पानी साथ रखना।',
        '{f}। आज छाँव वाली पार्किंग गाड़ी से महँगी है।',
        '{f}। पंखे ने भी इस्तीफ़ा सोच लिया है। नींबू पानी पियो।',
      ],
      cold: [
        '{f}। रज़ाई से बाहर निकलना आज का सबसे बड़ा काम है।',
        '{f}। हौसले से ठंड नहीं रुकती, जैकेट से रुकती है।',
        '{f}। चाय का दूसरा कप आज शौक़ नहीं, समझदारी है।',
      ],
      night: [
        '{f}। तारों की पूरी हाज़िरी है। ज़रा ऊपर देखो।',
        '{f}। छत पर मुफ़्त का शो है, टिकट की ज़रूरत नहीं।',
        '{f}। फ़ोन नीचे, नज़र ऊपर। बस दो मिनट।',
      ],
      morning: [
        'सुप्रभात। {f}। अलार्म जीत गया, बाक़ी दिन तुम्हारा।',
        'नींद खुल गई? बधाई हो। {f}।',
        '{f}। पहले चाय, फिर दुनिया।',
        'आज का ट्रेलर: {f}। पूरी फ़िल्म बाहर चल रही है।',
        'पाँच मिनट और वाला कोटा ख़त्म। {f}।',
      ],
    },
    flirty: {
      rain: [
        '{f}। बारिश ने टाइमिंग तुमसे ही सीखी है।',
        '{f}। तुम बस खिड़की खोलो, गाने तैयार हैं।',
        '{f}। एक छाता, दो चाय, बाक़ी बातें मौसम कर लेगा।',
        'एक बादल तुम्हारा हाल पूछ रहा था। {f}।',
        '{f}। भीगने का मन हो तो मौसम की हाँ है।',
      ],
      heat: [
        '{f}। इतनी गर्मी में भी सबसे कूल तुम।',
        '{f}। सूरज घूर रहा है। चश्मा लगाओ और घूरने दो।',
        '{f}। आइसक्रीम का पहला स्कूप आज तुम्हारे नाम।',
      ],
      cold: [
        '{f}। मौसम की सलाह: चाय, शॉल और तुम्हारा पसंदीदा गाना।',
        '{f}। ठंडी हवा आई है, बस तुम्हारा हाल पूछने।',
        '{f}। आज की शाम गरम कॉफ़ी के नाम। तुम भी आओ।',
      ],
      night: [
        '{f}। चाँद वक़्त पर आ गया। अब तुम्हारी बारी।',
        '{f}। तारे आज कुछ ज़्यादा चमक रहे हैं। किसी को मनाना होगा।',
        '{f}। छत बुला रही है, जगह भी रखी है।',
      ],
      morning: [
        'सुप्रभात। {f}। सुबह तुम्हारे लिए सज कर आई है।',
        '{f}। सूरज की एंट्री हो गई, अब तुम्हारी बाक़ी है।',
        'सुनो, {f}। आसमान आज अच्छे मूड में है।',
        '{f}। आज का दिन तुमसे मिलने को तैयार बैठा है।',
        'पहली ख़बर: {f}। दूसरी: आज का दिन तुम्हारे साथ अच्छा लगेगा।',
      ],
    },
  },
}

/** Plain wording for every alert, and the only wording for the serious ones. */
export const SIMPLE = {
  hinglish: { rain: '{f}. Chhata saath rakhein.', heat: '{f}. Paani peete rahein.', cold: '{f}. Garam kapde rakhein.', night: '{f}.', morning: 'Good morning. {f}.',
    storm: '{f}. Andar rahein. Pedon aur khule maidan se door rahein.', extreme: '{f}. Dopahar mein bahar na jaayein. Paani peete rahein, chakkar aaye toh turant thandi jagah jaayein.', air: '{f}. Bahar kam rahein aur N95 mask pehnein. Saans ki takleef ho toh andar hi rahein.' },
  english: { rain: '{f}. Keep an umbrella with you.', heat: '{f}. Drink water regularly.', cold: '{f}. Keep something warm with you.', night: '{f}.', morning: 'Good morning. {f}.',
    storm: '{f}. Go indoors. Stay away from trees and open ground.', extreme: '{f}. Avoid going out in the afternoon. Drink water often, and get somewhere cool if you feel dizzy.', air: '{f}. Limit time outside and wear an N95 mask. If you have trouble breathing, stay indoors.' },
  hindi: { rain: '{f}। छाता साथ रखें।', heat: '{f}। पानी पीते रहें।', cold: '{f}। गरम कपड़े साथ रखें।', night: '{f}।', morning: 'सुप्रभात। {f}।',
    storm: '{f}। अंदर रहें। पेड़ों और खुले मैदान से दूर रहें।', extreme: '{f}। दोपहर में बाहर न जाएँ। पानी पीते रहें, चक्कर आए तो तुरंत ठंडी जगह जाएँ।', air: '{f}। बाहर कम रहें और N95 मास्क पहनें। साँस की तकलीफ़ हो तो अंदर ही रहें।' },
}
