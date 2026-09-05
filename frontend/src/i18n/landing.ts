import type { AreaDictionaries } from "./index";

// Landing page strings. Owner: package F2 (extend freely; keep existing keys).
// Native review: HI Kushal, GU teammate.
export const landing: AreaDictionaries = {
  en: {
    "landing.headline": "Say where you're going. We'll have it ready for {time}.",
    "landing.badge": "Tomorrow-only Tatkal",
    "landing.subheadline": "AI travel discovery and fair Tatkal planning, ready before the rush.",
    "landing.languageHint": "Type or speak in English, Hindi, or Gujarati",
    "landing.tryExample": "Try an example:",
    "landing.placeholder": "Delhi to Patna tomorrow, sleeper, 3 people",
    "landing.helper": "We'll search trains, check delays and Tatkal odds, and show you a plan. Sign in only when you want to save it.",
    "landing.tag.tatkalTomorrow": "Tatkal · for tomorrow, {date}",
    "landing.mic.start": "Speak your trip",
    "landing.mic.stop": "Stop",
    "landing.mic.listening": "Listening",
    "landing.mic.unavailable": "Voice is unavailable right now",
    "landing.submit": "Plan it",
    "landing.example.1": "Delhi to Patna, sleeper, tomorrow",
    "landing.example.2": "અમદાવાદથી મુંબઈ, AC 3 tier",
    "landing.example.3": "बेंगलुरु से चेन्नई, chair car, 2 लोग",
    "landing.facts.captcha": "0 CAPTCHAs at 10:00",
    "landing.facts.oneTap": "1 tap to book",
    "landing.facts.night": "Plan the night before",
    "landing.demand": "{count} plans ready for tomorrow's window",
    "landing.honesty.title": "What is real, what is simulated",
    "landing.how.title": "How it works",
    "landing.how.1.title": "Say your trip",
    "landing.how.1.desc": "Speak or type where you want to go. We capture stations, date, and passenger class.",
    "landing.how.2.title": "See honest options",
    "landing.how.2.desc": "Review realistic timing and confirmation estimates before deciding.",
    "landing.how.3.title": "Tap once at 10:00",
    "landing.how.3.desc": "When the Tatkal window opens, confirm your payment handoff with a single tap.",
    "landing.nav.how": "How it works",
    "landing.nav.plans": "Your plans",
    "landing.nav.ops": "Race ops",
    "landing.nav.cta": "Plan a journey",
    "landing.demand.label": "Live planner demand",
    "landing.language.eyebrow": "Three languages, one clear plan",
    "landing.language.title": "Ask in the language you use",
    "landing.how.eyebrow": "A quieter way to get ready",
    "landing.gallery.eyebrow": "Illustrative journeys",
    "landing.gallery.title": "Plans, before the rush",
    "landing.gallery.lead": "Four sample plans, laid out the way the assistant proposes them.",
    "landing.gallery.note": "Routes and classes come from the planner fixture; availability is not implied.",
    "landing.gallery.class": "Class {code}",
    "landing.gallery.voice": "Planned by voice · {language}",
    "landing.gallery.illustrative": "Illustrative plan",
    "landing.gallery.nextDay": "+1 day",
    "landing.honesty.eyebrow": "Straightforward by design",
    "landing.honesty.kicker": "What we can say plainly",
    "landing.honesty.real": "Real",
    "landing.honesty.simulated": "Simulated",
    "landing.honesty.real.1": "Ten real trains with real Tatkal quotas.",
    "landing.honesty.real.2": "The booking engine, wallet, and PNR issuance.",
    "landing.honesty.real.3": "The 10:00 window synchronization.",
    "landing.honesty.simulated.1": "Delay and on-time figures are synthetic estimates.",
    "landing.honesty.simulated.2": "Confirmation odds are model predictions.",
    "landing.honesty.simulated.3": "Demand counts are synthetic benchmarks.",
    "landing.honesty.simulated.4": "No direct connection to IRCTC servers.",
    "landing.footer.tagline": "A hackathon prototype for a calmer, fairer Tatkal experience. Tatkal opens at 10:00 IST one day before travel.",
    "landing.footer.plans": "Your plans",
    "landing.footer.ops": "Race ops",
    "landing.footer.github": "GitHub repository coming soon",
  },
  hi: {
    "landing.headline": "बताइए कहाँ जाना है। {time} बजे के लिए सब तैयार मिलेगा।", // review
    "landing.badge": "सिर्फ़ कल का तत्काल",
    "landing.subheadline": "यात्रा खोज और निष्पक्ष तत्काल योजना—भीड़ शुरू होने से पहले तैयार।",
    "landing.languageHint": "हिंदी, अंग्रेज़ी या गुजराती में लिखें या बोलें",
    "landing.tryExample": "एक उदाहरण चुनें:",
    "landing.placeholder": "कल दिल्ली से पटना, स्लीपर, 3 लोग",
    "landing.helper": "हम ट्रेनें खोजेंगे, देरी और तत्काल की संभावना जाँचेंगे, और आपको प्लान दिखाएँगे। साइन इन तभी जब आप सेव करना चाहें।",
    "landing.tag.tatkalTomorrow": "तत्काल · कल के लिए, {date}",
    "landing.mic.start": "अपनी यात्रा बोलिए",
    "landing.mic.stop": "रोकें",
    "landing.mic.listening": "सुन रहे हैं",
    "landing.mic.unavailable": "वॉइस सुविधा अभी उपलब्ध नहीं है", // applied from pre-review
    "landing.submit": "प्लान बनाएँ",
    "landing.example.1": "दिल्ली से पटना, स्लीपर, कल",
    "landing.example.2": "અમદાવાદથી મુંબઈ, AC 3 tier",
    "landing.example.3": "Bengaluru to Chennai, chair car, 2 people",
    "landing.facts.captcha": "10:00 बजे 0 कैप्चा",
    "landing.facts.oneTap": "1 टैप में बुकिंग",
    "landing.facts.night": "रात में ही प्लान",
    "landing.demand": "कल की विंडो के लिए {count} प्लान तैयार",
    "landing.honesty.title": "क्या असली है, क्या सिम्युलेटेड",
    "landing.how.title": "कैसे काम करता है", // review
    "landing.how.1.title": "अपनी यात्रा बोलिए", // review
    "landing.how.1.desc": "बोलकर या लिखकर बताएं कि कहाँ जाना है। हम स्टेशन, तारीख और क्लास दर्ज करेंगे।", // review
    "landing.how.2.title": "ईमानदार विकल्प देखें", // review
    "landing.how.2.desc": "निर्णय लेने से पहले वास्तविक समय और कन्फ़र्मेशन अनुमान देखें।", // review
    "landing.how.3.title": "10:00 बजे एक टैप करें", // review
    "landing.how.3.desc": "तत्काल विंडो खुलते ही, एक टैप में पेमेंट और बुकिंग कन्फ़र्म करें।", // review
    "landing.nav.how": "कैसे काम करता है", // review
    "landing.nav.plans": "आपकी योजनाएँ", // review
    "landing.nav.ops": "रेस ऑप्स", // review
    "landing.nav.cta": "यात्रा प्लान करें", // review
    "landing.demand.label": "लाइव प्लानर माँग", // review
    "landing.language.eyebrow": "तीन भाषाएँ, एक स्पष्ट योजना", // review
    "landing.language.title": "अपनी भाषा में पूछें", // review
    "landing.how.eyebrow": "तैयार होने का शांत तरीका", // review
    "landing.gallery.eyebrow": "उदाहरणात्मक यात्राएँ", // review
    "landing.gallery.title": "भीड़ से पहले, तैयार प्लान", // review
    "landing.gallery.lead": "चार नमूना योजनाएँ, उसी तरह जैसे सहायक उन्हें प्रस्तुत करता है।", // review
    "landing.gallery.note": "रूट और क्लास प्लानर फ़िक्सचर से आते हैं; उपलब्धता की गारंटी नहीं है।", // review
    "landing.gallery.class": "क्लास {code}", // review
    "landing.gallery.voice": "वॉइस से प्लान किया गया · {language}", // review
    "landing.gallery.illustrative": "उदाहरणात्मक प्लान", // review
    "landing.gallery.nextDay": "+1 दिन", // review
    "landing.honesty.eyebrow": "डिज़ाइन से ही सीधा और स्पष्ट", // review
    "landing.honesty.kicker": "जो हम स्पष्ट रूप से कह सकते हैं", // review
    "landing.honesty.real": "वास्तविक", // review
    "landing.honesty.simulated": "सिम्युलेटेड", // review
    "landing.honesty.real.1": "असली तत्काल कोटे वाली दस असली ट्रेनें।", // review
    "landing.honesty.real.2": "बुकिंग इंजन, वॉलेट और पीएनआर जारी करना।", // review
    "landing.honesty.real.3": "10:00 बजे की विंडो का समन्वय।", // review
    "landing.honesty.simulated.1": "देरी और समय पर चलने के आँकड़े अनुमानित हैं।", // review
    "landing.honesty.simulated.2": "कन्फ़र्मेशन की संभावना मॉडल के अनुमान हैं।", // review
    "landing.honesty.simulated.3": "माँग की संख्या सिंथेटिक बेंचमार्क है।", // review
    "landing.honesty.simulated.4": "आईआरसीटीसी सर्वर से कोई सीधा संबंध नहीं।", // review
    "landing.footer.tagline": "शांत और निष्पक्ष तत्काल अनुभव के लिए एक हैकथॉन प्रोटोटाइप। तत्काल यात्रा से एक दिन पहले सुबह 10:00 बजे IST पर खुलता है।", // review
    "landing.footer.plans": "आपकी योजनाएँ", // review
    "landing.footer.ops": "रेस ऑप्स", // review
    "landing.footer.github": "गिटहब रिपॉजिटरी जल्द आ रही है", // review
  },
  gu: {
    "landing.headline": "કહો ક્યાં જવું છે. {time} માટે બધું તૈયાર હશે.", // review
    "landing.badge": "ફક્ત આવતીકાલનું તત્કાલ",
    "landing.subheadline": "મુસાફરી શોધ અને ન્યાયી તત્કાલ આયોજન—ભીડ પહેલાં તૈયાર.",
    "landing.languageHint": "ગુજરાતી, હિન્દી અથવા અંગ્રેજીમાં લખો કે બોલો",
    "landing.tryExample": "ઉદાહરણ પસંદ કરો:",
    "landing.placeholder": "આવતીકાલે અમદાવાદથી મુંબઈ, સ્લીપર, 3 જણ",
    "landing.helper": "અમે ટ્રેનો શોધીશું, મોડું થવાની અને તત્કાલની શક્યતા તપાસીશું, અને તમને પ્લાન બતાવીશું. સેવ કરવું હોય ત્યારે જ સાઇન ઇન.",
    "landing.tag.tatkalTomorrow": "તત્કાલ · આવતીકાલ માટે, {date}",
    "landing.mic.start": "તમારી મુસાફરી બોલો",
    "landing.mic.stop": "રોકો",
    "landing.mic.listening": "સાંભળીએ છીએ",
    "landing.mic.unavailable": "વૉઇસ સર્ચ અત્યારે ઉપલબ્ધ નથી", // applied from pre-review
    "landing.submit": "પ્લાન બનાવો",
    "landing.example.1": "અમદાવાદથી મુંબઈ, સ્લીપર, આવતીકાલે",
    "landing.example.2": "दिल्ली से पटना, AC 3 tier",
    "landing.example.3": "Bengaluru to Chennai, chair car, 2 people",
    "landing.facts.captcha": "10:00 વાગ્યે 0 કેપ્ચા",
    "landing.facts.oneTap": "1 ટૅપમાં બુકિંગ",
    "landing.facts.night": "આગલી રાતે જ પ્લાન",
    "landing.demand": "આવતીકાલની વિન્ડો માટે {count} પ્લાન તૈયાર",
    "landing.honesty.title": "શું સાચું છે, શું સિમ્યુલેટેડ",
    "landing.how.title": "કેવી રીતે કામ કરે છે", // review
    "landing.how.1.title": "તમારી મુસાફરી બોલો", // review
    "landing.how.1.desc": "ક્યાં જવું છે તે બોલો અથવા લખો. અમે સ્ટેશનો, તારીખ અને ક્લાસ સમજી લઈશું.", // review
    "landing.how.2.title": "સાચા વિકલ્પો જુઓ", // review
    "landing.how.2.desc": "નિર્ણય લેતા પહેલાં સમય અને કન્ફર્મેશનના સાચા અંદાજ તપાસો.", // review
    "landing.how.3.title": "10:00 વાગ્યે એક ટૅપ કરો", // review
    "landing.how.3.desc": "તત્કાલ વિન્ડો ખૂલે ત્યારે, એક જ ટૅપમાં પેમેન્ટ અને બુકિંગ કન્ફર્મ કરો.", // review
    "landing.nav.how": "કેવી રીતે કામ કરે છે", // review
    "landing.nav.plans": "તમારા પ્લાન", // review
    "landing.nav.ops": "રેસ ઑપ્સ", // review
    "landing.nav.cta": "મુસાફરી પ્લાન કરો", // review
    "landing.demand.label": "લાઈવ પ્લાનર માંગ", // review
    "landing.language.eyebrow": "ત્રણ ભાષાઓ, એક સ્પષ્ટ પ્લાન", // review
    "landing.language.title": "તમારી ભાષામાં પૂછો", // review
    "landing.how.eyebrow": "તૈયાર થવાની શાંત રીત", // review
    "landing.gallery.eyebrow": "ઉદાહરણરૂપ મુસાફરી", // review
    "landing.gallery.title": "ભીડ પહેલાં, તૈયાર પ્લાન", // review
    "landing.gallery.lead": "ચાર નમૂનારૂપ પ્લાન, જે રીતે સહાયક રજૂ કરે છે.", // review
    "landing.gallery.note": "રૂટ અને ક્લાસ પ્લાનર ફિક્સ્ચર પરથી છે; ઉપલબ્ધતાની ખાતરી નથી.", // review
    "landing.gallery.class": "ક્લાસ {code}", // review
    "landing.gallery.voice": "વૉઇસ દ્વારા પ્લાન કરેલ · {language}", // review
    "landing.gallery.illustrative": "ઉદાહરણરૂપ પ્લાન", // review
    "landing.gallery.nextDay": "+1 દિવસ", // review
    "landing.honesty.eyebrow": "ડિઝાઇનથી જ સરળ અને સ્પષ્ટ", // review
    "landing.honesty.kicker": "જે અમે સ્પષ્ટપણે કહી શકીએ છીએ", // review
    "landing.honesty.real": "સાચું", // review
    "landing.honesty.simulated": "સિમ્યુલેટેડ", // review
    "landing.honesty.real.1": "વાસ્તવિક તત્કાલ ક્વોટા સાથે દસ સાચી ટ્રેનો.", // review
    "landing.honesty.real.2": "બુકિંગ એન્જિન, વૉલેટ અને પીએનઆર જારી કરવું.", // review
    "landing.honesty.real.3": "10:00 વાગ્યાની વિન્ડોનું સિંક્રોનાઇઝેશન.", // review
    "landing.honesty.simulated.1": "વિલંબ અને સમયસરતાના આંકડા અંદાજિત છે.", // review
    "landing.honesty.simulated.2": "કન્ફર્મેશનની શક્યતા મોડેલની આગાહીઓ છે.", // review
    "landing.honesty.simulated.3": "માંગની ગણતરી સિન્થેટિક બેન્ચમાર્ક છે.", // review
    "landing.honesty.simulated.4": "IRCTC સર્વર સાથે કોઈ સીધું જોડાણ નથી.", // review
    "landing.footer.tagline": "શાંત અને ન્યાયી તત્કાલ અનુભવ માટેનું હેકાથોન પ્રોટોટાઇપ. મુસાફરીના એક દિવસ પહેલાં 10:00 IST વાગ્યે તત્કાલ ખુલે છે.", // review
    "landing.footer.plans": "તમારા પ્લાન", // review
    "landing.footer.ops": "રેસ ઑપ્સ", // review
    "landing.footer.github": "GitHub રિપોઝિટરી ટૂંક સમયમાં આવી રહી છે", // review
  },
};
