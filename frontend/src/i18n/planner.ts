import type { AreaDictionaries } from "./index";

// Planner screen strings. Owner: package F1 (extend freely, keep the four gate keys).
// The four `ask.*` / `note.*` keys are used server-side by the slot gate (PRD D13/D12).
// Native review: HI Kushal, GU teammate.
export const planner: AreaDictionaries = {
  en: {
    "planner.subtitle": "Plan tomorrow's Tatkal",
    "planner.back": "Home",
    "planner.threadLabel": "Conversation",
    "planner.jumpToLatest": "Jump to latest",
    "planner.yourPlan": "Your plan",
    "planner.noPlanYet": "No train picked yet",
    "planner.closeSheet": "Close",
    "planner.saved": "Plan saved",
    "planner.openRace": "Open the race screen",
    "planner.seatsNeeded": "{count} seats needed",
    "ask.from": "Where are you starting from?",
    "ask.to": "Where are you going?",
    "ask.classCode": "Which class — Sleeper or AC?",
    "note.otherDay":
      "Tatkal opens only one day before travel, so I can plan tomorrow's trains. For {day}, use Quick mode for general booking.",
    "readback.prompt": "{from} → {to}, tomorrow {date}, {classLabel}, {passengers}. Search?",
    "chips.from": "From",
    "chips.to": "To",
    "chips.date": "Date",
    "chips.class": "Class",
    "chips.passengers": "Passengers",
    "chips.quota": "Quota",
    "chips.dateLocked": "Tomorrow · {date}",
    "chips.missing": "Not set",
    "tools.search_stations": "Matching stations",
    "tools.search_trains": "Searching trains",
    "tools.get_train_reliability": "Checking delays",
    "tools.get_confirmation_probability": "Checking confirmation odds",
    "tools.get_tatkal_window": "Checking the Tatkal window",
    "tools.propose_plan": "Preparing your plan",
    "tools.failed": "could not be checked",
    "card.usuallyLate": "usually {minutes} min late",
    "card.onTime": "{pct}% on time",
    "card.demand": "{planned} planned · {seats} seats",
    "card.availFrom": "{value} from {station}",
    "card.tatkalSeats": "{seats} Tatkal seats",
    "card.special": "Seasonal special — runs on select days and often late",
    "card.oversubscribed": "More plans than Tatkal seats",
    "card.usePlan": "Use this plan",
    "card.backup": "Backup",
    "card.why": "Why this train",
    "plan.title": "Your plan",
    "plan.saveArm": "Save & arm for 10:00",
    "plan.backups": "Backups",
    "plan.empty": "Pick a train to build your plan",
    "quick.backups": "Show backups",
    "quick.ac": "AC options",
    "quick.later": "Later departure",
    "quick.why": "Why this train?",
    "notFound.title": "Could not find a train for this",
    "notFound.body": "We searched {from} → {to} for tomorrow in {classLabel}. Try a nearby station, another class, or Quick mode.",
    "disclaimer": "Delay and confirmation figures are estimates from historical patterns, not guarantees.",
    "glossary.TQWL": "Tatkal waitlist. Clears only if someone cancels a Tatkal ticket; no refund once confirmed.",
    "glossary.RAC": "Reservation Against Cancellation: you can board and share a berth until one frees up.",
    "glossary.chart": "The final seat list, prepared a few hours before departure.",
    // Code-ranked candidate reasons (rank-plan.ts) and the narrated/templated summary (narration.ts).
    "reason.earliestArrival": "Earliest arrival, {time}",
    "reason.onTime": "{pct}% on time",
    "reason.avl": "{value} from {station}",
    "reason.dayTrain": "Day train, reaches {time}",
    "reason.cheapest": "Lowest fare, ₹{fare}",
    "summary.found": "Found {count} trains. {primary} ({number}) is the best choice.",
    "summary.notFound": "No trains found for tomorrow. Try a nearby station, another class, or Quick mode.",
    "summary.suggestNearby": "Try a nearby station",
    "summary.suggestClass": "Try another class",
    "summary.suggestQuick": "Open Quick mode",
    "assistant.name": "Platform 10 AI",
    "assistant.role": "AI travel assistant",
    "assistant.online": "Online",
    "thread.today": "Today",
    "thinking.label": "Thinking",
    "thinking.searching": "Searching trains from {from} to {to}",
    "thinking.wait": "This may take a few seconds…",
    "thinking.found": "Found {count} trains",
    "thinking.notFound": "No trains found",
    "thinking.asking": "Need one more detail",
    "thinking.details": "What I checked",
    "results.intro": "Here are the best Tatkal options",
    "card.topMatch": "Top Match",
    "card.tatkalAvailable": "Tatkal Available",
    "card.waitlist": "Waitlist {value}",
    "card.rac": "RAC {value}",
    "card.tomorrow": "Tomorrow, {date}",
    "card.route": "View route & stops",
    "card.book": "Book Tatkal",
    "card.pickClass": "Pick a class",
    "card.anyClass": "Any class",
    "card.showMore": "Show {count} more trains",
    "card.showLess": "Show fewer",
    "card.nextDay": "+1 day",
    "tools.plan_trains": "Understanding your trip",
    "reason.delay": "Usually {minutes} min late · {pct}% on time",
    "summary.constraintUnmet": "No train met that limit, so these are the closest.",
    "greeting.text":
      "Hi! 👋 I'm Platform 10 AI, your fair Tatkal train-planning assistant. Tell me where you're going tomorrow and I'll find the best trains.",
    "suggest.greet.1": "Trains from Delhi to Prayagraj",
    "suggest.greet.2": "Tatkal tips for tomorrow",
    "suggest.greet.3": "Best trains at 10:00 Tatkal",
    "suggest.results.1": "Show AC options",
    "suggest.results.2": "Which one is fastest?",
    "suggest.results.3": "Show more trains",
    "suggest.ask.1": "From New Delhi",
    "suggest.ask.2": "From Mumbai",
    "suggest.chat.1": "Find me a train",
    "suggest.chat.2": "How does Tatkal work?",
    "card.showMoreOne": "Show 1 more train",
    "summary.foundDelay":
      "Here are the best Tatkal options. {primaryName} ({number}) usually runs {minutes} min late ({pct}% on time), within your {limit}-minute limit.",
    "summary.backupDelay": "Backup: {backupName} ({backupNumber}), about {backupMinutes} min late.",
    "summary.foundDelayLatin":
      "Yeh kal ke best Tatkal vikalp hain. {primaryName} ({number}) aam taur par {minutes} min late chalti hai ({pct}% on time), aapki {limit}-minute limit ke andar.",
    "summary.backupDelayLatin": "Backup: {backupName} ({backupNumber}), lagbhag {backupMinutes} min late.",
    "summary.primaryDelay": "{primaryName} ({number}) usually runs {minutes} min late ({pct}% on time).",
    "summary.primaryDelayLatin": "{primaryName} ({number}) aam taur par {minutes} min late chalti hai ({pct}% on time).",
    "summary.constraintUnmetLatin": "Koyi train limit ke andar nahi mili, yeh sabse paas hain.",
    "ask.unknownStation": "I couldn't find a station called {query} in this demo. Try a nearby major station.",
    "errors.quickMode": "Open Quick mode",
    "traveller.title": "Traveller",
    "traveller.aadhaarLinked": "Aadhaar linked",
    "traveller.wallet": "RailwayCoins",
    "traveller.demoBalance": "demo balance",
    "traveller.held": "held",
    "traveller.age": "Age",
    "traveller.mobile": "Mobile",
    "traveller.email": "Email",
    "traveller.berthPref": "Berth preference",
    "traveller.with": "Travelling with",
  },
  hi: {
    "planner.subtitle": "कल की तत्काल प्लान करें", // review
    "planner.back": "होम", // review
    "planner.threadLabel": "बातचीत", // review
    "planner.jumpToLatest": "नवीनतम पर जाएँ", // review
    "planner.yourPlan": "आपका प्लान", // review
    "planner.noPlanYet": "अभी कोई ट्रेन नहीं चुनी", // review
    "planner.closeSheet": "बंद करें", // review
    "planner.saved": "प्लान सेव हुआ", // review
    "planner.openRace": "रेस स्क्रीन खोलें", // review
    "planner.seatsNeeded": "{count} सीटें चाहिए", // review
    "ask.from": "कहाँ से चलना है?",
    "ask.to": "कहाँ जाना है?",
    "ask.classCode": "कौन-सी क्लास — स्लीपर या एसी?",
    "note.otherDay":
      "तत्काल यात्रा से सिर्फ़ एक दिन पहले खुलता है, इसलिए हम कल की ट्रेनें ही दिखा सकते हैं। {day} के लिए क्विक मोड में जनरल बुकिंग देखें।", // applied from pre-review
    "readback.prompt": "{from} → {to}, कल {date}, {classLabel}, {passengers}, खोजें?", // applied from pre-review
    "chips.from": "कहाँ से",
    "chips.to": "कहाँ तक",
    "chips.date": "तारीख़",
    "chips.class": "क्लास",
    "chips.passengers": "यात्री",
    "chips.quota": "कोटा",
    "chips.dateLocked": "कल · {date}",
    "chips.missing": "तय नहीं",
    "tools.search_stations": "स्टेशन ढूँढ रहे हैं", // applied from pre-review
    "tools.search_trains": "ट्रेनें खोज रहे हैं",
    "tools.get_train_reliability": "देरी जाँच रहे हैं",
    "tools.get_confirmation_probability": "कन्फ़र्म होने की संभावना जाँच रहे हैं",
    "tools.get_tatkal_window": "तत्काल विंडो जाँच रहे हैं",
    "tools.propose_plan": "आपका प्लान बना रहे हैं",
    "tools.failed": "जाँच नहीं हो सकी",
    "card.usuallyLate": "आमतौर पर {minutes} मिनट लेट",
    "card.onTime": "{pct}% समय पर",
    "card.demand": "{planned} प्लान · {seats} सीटें",
    "card.availFrom": "{station} से {value}", // review
    "card.tatkalSeats": "{seats} तत्काल सीटें", // review
    "card.special": "स्पेशल ट्रेन — चुनिंदा दिनों में चलती है और अक्सर लेट होती है", // applied from pre-review
    "card.oversubscribed": "तत्काल सीटों से ज़्यादा प्लान",
    "card.usePlan": "यह प्लान चुनें",
    "card.backup": "बैकअप",
    "card.why": "यह ट्रेन क्यों",
    "plan.title": "आपका प्लान",
    "plan.saveArm": "सेव करें और 10:00 के लिए तैयार रखें",
    "plan.backups": "बैकअप",
    "plan.empty": "अपना प्लान बनाने के लिए कोई ट्रेन चुनें", // review
    "quick.backups": "बैकअप दिखाएँ",
    "quick.ac": "एसी विकल्प",
    "quick.later": "बाद की ट्रेन",
    "quick.why": "यह ट्रेन क्यों?",
    "notFound.title": "इसके लिए कोई ट्रेन नहीं मिली",
    "notFound.body": "हमने कल के लिए {from} → {to}, {classLabel} में खोजा। पास का स्टेशन, दूसरी क्लास, या क्विक मोड आज़माएँ।",
    "disclaimer": "देरी और कन्फ़र्मेशन के आँकड़े पुराने पैटर्न पर आधारित अनुमान हैं, गारंटी नहीं।",
    "glossary.TQWL": "तत्काल वेटलिस्ट। तभी क्लियर होती है जब कोई तत्काल टिकट रद्द करे; कन्फ़र्म होने पर रिफ़ंड नहीं।",
    "glossary.RAC": "रिज़र्वेशन अगेंस्ट कैंसिलेशन: आप चढ़ सकते हैं और बर्थ खाली होने तक साझा करते हैं।",
    "glossary.chart": "अंतिम सीट सूची, प्रस्थान से कुछ घंटे पहले बनती है।",
    "reason.earliestArrival": "सबसे पहले पहुँचती है, {time}", // review
    "reason.onTime": "{pct}% समय पर", // review
    "reason.avl": "{station} से {value}", // review
    "reason.dayTrain": "दिन की ट्रेन, {time} पर पहुँचती है", // review
    "reason.cheapest": "सबसे कम किराया, ₹{fare}", // review
    "summary.found": "{count} ट्रेनें मिलीं। {primary} ({number}) सबसे अच्छा विकल्प है।", // review
    "summary.notFound": "कल के लिए कोई ट्रेन नहीं मिली। पास का स्टेशन, दूसरी क्लास, या क्विक मोड आज़माएँ।", // review
    "summary.suggestNearby": "पास का स्टेशन आज़माएँ", // review
    "summary.suggestClass": "दूसरी क्लास आज़माएँ", // review
    "summary.suggestQuick": "क्विक मोड खोलें", // review
    "assistant.name": "प्लेटफ़ॉर्म 10 AI", // review
    "assistant.role": "AI यात्रा सहायक", // review
    "assistant.online": "ऑनलाइन", // review
    "thread.today": "आज", // review
    "thinking.label": "सोच रहे हैं", // review
    "thinking.searching": "{from} से {to} के लिए ट्रेनें खोज रहे हैं", // review
    "thinking.wait": "इसमें कुछ सेकंड लग सकते हैं…", // review
    "thinking.found": "{count} ट्रेनें मिलीं", // review
    "thinking.notFound": "कोई ट्रेन नहीं मिली", // review
    "thinking.asking": "एक और जानकारी चाहिए", // review
    "thinking.details": "हमने क्या जाँचा", // review
    "results.intro": "ये रहे सबसे अच्छे तत्काल विकल्प", // review
    "card.topMatch": "सबसे बेहतरीन विकल्प", // review
    "card.tatkalAvailable": "तत्काल उपलब्ध", // review
    "card.waitlist": "वेटलिस्ट {value}", // review
    "card.rac": "RAC {value}", // review
    "card.tomorrow": "कल, {date}", // review
    "card.route": "रूट और स्टॉप देखें", // review
    "card.book": "तत्काल बुक करें", // review
    "card.pickClass": "क्लास चुनें", // review
    "card.anyClass": "कोई भी क्लास", // review
    "card.showMore": "{count} और ट्रेनें दिखाएँ", // review
    "card.showLess": "कम दिखाएँ", // review
    "card.nextDay": "+1 दिन", // review
    "tools.plan_trains": "आपकी यात्रा समझ रहे हैं", // review
    "reason.delay": "आमतौर पर {minutes} मिनट लेट · {pct}% समय पर", // review
    "summary.constraintUnmet": "उस सीमा में कोई ट्रेन नहीं मिली, इसलिए ये सबसे करीबी विकल्प हैं।", // review
    "greeting.text":
      "नमस्ते! 👋 मैं प्लेटफ़ॉर्म 10 AI हूँ, आपका निष्पक्ष तत्काल ट्रेन-प्लानिंग सहायक। मुझे बताएं कि आप कल कहाँ जा रहे हैं और मैं सबसे अच्छी ट्रेनें खोजूँगा।", // review
    "suggest.greet.1": "दिल्ली से प्रयागराज की ट्रेनें", // review
    "suggest.greet.2": "कल के लिए तत्काल टिप्स", // review
    "suggest.greet.3": "10:00 तत्काल के लिए बेहतरीन ट्रेनें", // review
    "suggest.results.1": "एसी विकल्प दिखाएँ", // review
    "suggest.results.2": "सबसे तेज़ कौन सी है?", // review
    "suggest.results.3": "और ट्रेनें दिखाएँ", // review
    "suggest.ask.1": "नई दिल्ली से", // review
    "suggest.ask.2": "मुंबई से", // review
    "suggest.chat.1": "मेरे लिए एक ट्रेन खोजें", // review
    "suggest.chat.2": "तत्काल कैसे काम करता है?", // review
    "card.showMoreOne": "1 और ट्रेन दिखाएँ", // review
    "summary.foundDelay":
      "ये रहे सबसे अच्छे तत्काल विकल्प। {primaryName} ({number}) आमतौर पर {minutes} मिनट लेट चलती है ({pct}% समय पर), आपकी {limit}-मिनट की सीमा के अंदर।", // review
    "summary.backupDelay": "बैकअप: {backupName} ({backupNumber}), लगभग {backupMinutes} मिनट लेट।", // review
    "summary.foundDelayLatin":
      "Yeh kal ke best Tatkal vikalp hain. {primaryName} ({number}) aam taur par {minutes} min late chalti hai ({pct}% on time), aapki {limit}-minute limit ke andar.", // review
    "summary.backupDelayLatin": "Backup: {backupName} ({backupNumber}), lagbhag {backupMinutes} min late.", // review
    "summary.primaryDelay": "{primaryName} ({number}) आमतौर पर {minutes} मिनट लेट चलती है ({pct}% समय पर)।", // review
    "summary.primaryDelayLatin": "{primaryName} ({number}) aam taur par {minutes} min late chalti hai ({pct}% on time).", // review
    "summary.constraintUnmetLatin": "Koyi train limit ke andar nahi mili, yeh sabse paas hain.", // review
    "ask.from.latin": "Kahan se chalna hai?", // review
    "ask.to.latin": "Kahan jana hai?", // review
    "note.otherDay.latin":
      "Tatkal yatra se sirf ek din pehle khulta hai, isliye hum kal ki trainein hi dikha sakte hain. {day} ke liye Quick mode mein general booking dekhein.", // review
    "summary.notFound.latin": "Kal ke liye koi train nahi mili. Paas ka station, doosri class, ya Quick mode aazmaayein.", // review
    "summary.found.latin": "{count} trainein mili. {primary} ({number}) sabse acchha vikalp hai.", // review
    "chat.fallback.latin": "Bataiye kal kahan jana hai, main trainein dhoondhta hoon.", // review
    "greeting.text.latin":
      "Namaste! 👋 Main Platform 10 AI hoon, aapka tatkal train-planning sahayak. Mujhe batayein ki aap kal kahan ja rahe hain aur main sabse acchha train dhoondhunga.", // review
    "ask.unknownStation": "मुझे इस डेमो में {query} नाम का स्टेशन नहीं मिला। पास का कोई बड़ा स्टेशन आज़माएँ।", // review
    "errors.quickMode": "क्विक मोड खोलें", // review
    "ask.unknownStation.latin": "Mujhe is demo mein {query} naam ka station nahi mila. Paas ka koi bada station aazmaayein.", // review
    "traveller.title": "यात्री", // review
    "traveller.aadhaarLinked": "आधार लिंक्ड", // review
    "traveller.wallet": "रेलवे कॉइन्स", // review
    "traveller.demoBalance": "डेमो बैलेंस", // review
    "traveller.held": "होल्ड", // review
    "traveller.age": "उम्र", // review
    "traveller.mobile": "मोबाइल", // review
    "traveller.email": "ईमेल", // review
    "traveller.berthPref": "बर्थ प्राथमिकता", // review
    "traveller.with": "साथी यात्री", // review
  },
  gu: {
    "planner.subtitle": "આવતીકાલની તત્કાલ પ્લાન કરો", // review
    "planner.back": "હોમ", // review
    "planner.threadLabel": "વાતચીત", // review
    "planner.jumpToLatest": "નવીનતમ પર જાઓ", // review
    "planner.yourPlan": "તમારો પ્લાન", // review
    "planner.noPlanYet": "હજી કોઈ ટ્રેન પસંદ નથી", // review
    "planner.closeSheet": "બંધ કરો", // review
    "planner.saved": "પ્લાન સેવ થયો", // review
    "planner.openRace": "રેસ સ્ક્રીન ખોલો", // review
    "planner.seatsNeeded": "{count} સીટ જોઈએ", // review
    "ask.from": "ક્યાંથી નીકળવું છે?",
    "ask.to": "ક્યાં જવું છે?",
    "ask.classCode": "કયો ક્લાસ — સ્લીપર કે એસી?", // applied from pre-review
    "note.otherDay":
      "તત્કાલ મુસાફરીના એક દિવસ પહેલાં જ ખૂલે છે, એટલે અમે આવતીકાલની ટ્રેનો જ બતાવી શકીએ છીએ. {day} માટે ક્વિક મોડમાં જનરલ બુકિંગ જુઓ.", // applied from pre-review
    "readback.prompt": "{from} → {to}, આવતીકાલે {date}, {classLabel}, {passengers}. શોધું?",
    "chips.from": "ક્યાંથી",
    "chips.to": "ક્યાં સુધી",
    "chips.date": "તારીખ",
    "chips.class": "ક્લાસ",
    "chips.passengers": "મુસાફરો",
    "chips.quota": "ક્વોટા",
    "chips.dateLocked": "આવતીકાલ · {date}", // applied from pre-review
    "chips.missing": "નક્કી નથી",
    "tools.search_stations": "સ્ટેશન શોધી રહ્યા છીએ",
    "tools.search_trains": "ટ્રેનો શોધી રહ્યા છીએ",
    "tools.get_train_reliability": "ટ્રેન કેટલી મોડી પડે છે તે તપાસી રહ્યા છીએ", // applied from pre-review
    "tools.get_confirmation_probability": "કન્ફર્મ થવાની શક્યતા તપાસીએ છીએ",
    "tools.get_tatkal_window": "તત્કાલ વિન્ડો તપાસીએ છીએ",
    "tools.propose_plan": "તમારો પ્લાન બનાવીએ છીએ",
    "tools.failed": "તપાસી શકાયું નહીં",
    "card.usuallyLate": "સામાન્ય રીતે {minutes} મિનિટ મોડી",
    "card.onTime": "{pct}% સમયસર",
    "card.demand": "{planned} પ્લાન · {seats} સીટ",
    "card.availFrom": "{station}થી {value}", // review
    "card.tatkalSeats": "{seats} તત્કાલ સીટ", // review
    "card.special": "સ્પેશિયલ ટ્રેન — અઠવાડિયાના અમુક જ દિવસે ચાલે છે અને ઘણી વાર મોડી પડે છે", // applied from pre-review
    "card.oversubscribed": "તત્કાલ સીટ કરતાં વધુ પ્લાન",
    "card.usePlan": "આ પ્લાન પસંદ કરો",
    "card.backup": "બેકઅપ",
    "card.why": "આ ટ્રેન કેમ",
    "plan.title": "તમારો પ્લાન",
    "plan.saveArm": "સેવ કરો અને 10:00 માટે તૈયાર રાખો",
    "plan.backups": "બેકઅપ",
    "plan.empty": "તમારો પ્લાન બનાવવા માટે કોઈ ટ્રેન પસંદ કરો", // review
    "quick.backups": "બેકઅપ બતાવો",
    "quick.ac": "એસી વિકલ્પો",
    "quick.later": "પછીની ટ્રેન",
    "quick.why": "આ ટ્રેન કેમ?",
    "notFound.title": "આ માટે કોઈ ટ્રેન મળી નહીં",
    "notFound.body": "અમે આવતીકાલ માટે {from} → {to}, {classLabel}માં શોધ્યું. નજીકનું સ્ટેશન, બીજો ક્લાસ કે ક્વિક મોડ અજમાવો.", // applied from pre-review
    "disclaimer": "મોડું થવાના અને કન્ફર્મેશનના આંકડા પાછલા રેકોર્ડ પર આધારિત અંદાજ છે, ગેરંટી નહીં.", // applied from pre-review
    "glossary.TQWL": "તત્કાલ વેઇટલિસ્ટ. કોઈ તત્કાલ ટિકિટ રદ કરે ત્યારે જ ક્લિયર થાય; કન્ફર્મ થયા પછી રિફંડ નહીં.",
    "glossary.RAC": "રિઝર્વેશન અગેન્સ્ટ કેન્સલેશન: તમે ચડી શકો અને બર્થ ખાલી થાય ત્યાં સુધી વહેંચો.",
    "glossary.chart": "અંતિમ સીટ યાદી, ઉપડવાના થોડા કલાક પહેલાં બને છે.",
    "reason.earliestArrival": "સૌથી વહેલું પહોંચે છે, {time}", // review
    "reason.onTime": "{pct}% સમયસર", // review
    "reason.avl": "{station}થી {value}", // review
    "reason.dayTrain": "દિવસની ટ્રેન, {time} વાગ્યે પહોંચે છે", // review
    "reason.cheapest": "સૌથી ઓછું ભાડું, ₹{fare}", // review
    "summary.found": "{count} ટ્રેન મળી. {primary} ({number}) શ્રેષ્ઠ વિકલ્પ છે.", // review
    "summary.notFound": "આવતીકાલ માટે કોઈ ટ્રેન મળી નહીં. નજીકનું સ્ટેશન, બીજો ક્લાસ કે ક્વિક મોડ અજમાવો.", // review
    "summary.suggestNearby": "નજીકનું સ્ટેશન અજમાવો", // review
    "summary.suggestClass": "બીજો ક્લાસ અજમાવો", // review
    "summary.suggestQuick": "ક્વિક મોડ ખોલો", // review
    "assistant.name": "પ્લેટફોર્મ 10 AI", // review
    "assistant.role": "AI મુસાફરી સહાયક", // review
    "assistant.online": "ઑનલાઇન", // review
    "thread.today": "આજે", // review
    "thinking.label": "વિચારી રહ્યા છીએ", // review
    "thinking.searching": "{from}થી {to} માટે ટ્રેનો શોધી રહ્યા છીએ", // review
    "thinking.wait": "આમાં થોડી સેકન્ડ લાગી શકે છે…", // review
    "thinking.found": "{count} ટ્રેન મળી", // review
    "thinking.notFound": "કોઈ ટ્રેન મળી નહીં", // review
    "thinking.asking": "હજી એક વિગત જોઈએ છે", // review
    "thinking.details": "અમે શું તપાસ્યું", // review
    "results.intro": "આ રહ્યા શ્રેષ્ઠ તત્કાલ વિકલ્પો", // review
    "card.topMatch": "શ્રેષ્ઠ મેળ", // review
    "card.tatkalAvailable": "તત્કાલ ઉપલબ્ધ", // review
    "card.waitlist": "વેઇટલિસ્ટ {value}", // review
    "card.rac": "RAC {value}", // review
    "card.tomorrow": "આવતીકાલે, {date}", // review
    "card.route": "રૂટ અને સ્ટોપ જુઓ", // review
    "card.book": "તત્કાલ બુક કરો", // review
    "card.pickClass": "ક્લાસ પસંદ કરો", // review
    "card.anyClass": "કોઈપણ ક્લાસ", // review
    "card.showMore": "બીજી {count} ટ્રેન બતાવો", // review
    "card.showLess": "ઓછી બતાવો", // review
    "card.nextDay": "+1 દિવસ", // review
    "tools.plan_trains": "તમારી મુસાફરી સમજી રહ્યા છીએ", // review
    "reason.delay": "સામાન્ય રીતે {minutes} મિનિટ મોડી · {pct}% સમયસર", // review
    "summary.constraintUnmet": "તે મર્યાદામાં કોઈ ટ્રેન ન મળી, તેથી આ સૌથી નજીકના વિકલ્પો છે.", // review
    "greeting.text":
      "નમસ્તે! 👋 હું પ્લેટફોર્મ 10 AI છું, તમારો યોગ્ય તત્કાલ ટ્રેન પ્લાનિંગ સહાયક. મને કહો કે તમે આવતીકાલે ક્યાં જવાના છો અને હું શ્રેષ્ઠ ટ્રેનો શોધી આપીશ.", // review
    "suggest.greet.1": "દિલ્હીથી પ્રયાગરાજની ટ્રેનો", // review
    "suggest.greet.2": "આવતીકાલ માટે તત્કાલ ટિપ્સ", // review
    "suggest.greet.3": "10:00 તત્કાલ માટે શ્રેષ્ઠ ટ્રેનો", // review
    "suggest.results.1": "એસી વિકલ્પો બતાવો", // review
    "suggest.results.2": "સૌથી ઝડપી કઈ છે?", // review
    "suggest.results.3": "વધુ ટ્રેનો બતાવો", // review
    "suggest.ask.1": "નવી દિલ્હીથી", // review
    "suggest.ask.2": "મુંબઈથી", // review
    "suggest.chat.1": "મારા માટે ટ્રેન શોધો", // review
    "suggest.chat.2": "તત્કાલ કેવી રીતે કામ કરે છે?", // review
    "card.showMoreOne": "વધુ 1 ટ્રેન બતાવો", // review
    "summary.foundDelay":
      "આ રહ્યા શ્રેષ્ઠ તત્કાલ વિકલ્પો. {primaryName} ({number}) સામાન્ય રીતે {minutes} મિનિટ મોડી ચાલે છે ({pct}% સમયસર), તમારી {limit}-મિનિટની મર્યાદામાં.", // review
    "summary.backupDelay": "બેકઅપ: {backupName} ({backupNumber}), લગભગ {backupMinutes} મિનિટ મોડી.", // review
    "summary.foundDelayLatin":
      "Yeh kal ke best Tatkal vikalp hain. {primaryName} ({number}) aam taur par {minutes} min late chalti hai ({pct}% on time), aapki {limit}-minute limit ke andar.", // review
    "summary.backupDelayLatin": "Backup: {backupName} ({backupNumber}), lagbhag {backupMinutes} min late.", // review
    "summary.primaryDelay": "{primaryName} ({number}) સામાન્ય રીતે {minutes} મિનિટ મોડી ચાલે છે ({pct}% સમયસર).", // review
    "summary.primaryDelayLatin": "{primaryName} ({number}) aam taur par {minutes} min late chalti hai ({pct}% on time).", // review
    "summary.constraintUnmetLatin": "Koyi train limit ke andar nahi mili, yeh sabse paas hain.", // review
    "ask.from.latin": "Kyanthi nikalvu chhe?", // review
    "ask.to.latin": "Kyan javu chhe?", // review
    "note.otherDay.latin":
      "Tatkal musafari na ek divas pahela ja khule chhe, etle ame aavtikal ni traino ja batavi shakie chhiye. {day} mate Quick mode ma general booking juo.", // review
    "summary.notFound.latin": "Aavtikal mate koi train mali nathi. Najiknu station, bijo class ke Quick mode ajmavo.", // review
    "summary.found.latin": "{count} train mali. {primary} ({number}) shreshth vikalp chhe.", // review
    "chat.fallback.latin": "Janavo kale kyan javu chhe, hu train sodhi aapish.", // review
    "greeting.text.latin":
      "Namaste! 👋 Hu Platform 10 AI chhu, tamaro tatkal train planning sahayak. Mane kaho ke tame aavtikale kyan javana chho ane hu shreshth traino sodhi aapish.", // review
    "ask.unknownStation": "મને આ ડેમોમાં {query} નામનું સ્ટેશન મળ્યું નહીં. નજીકનું કોઈ મોટું સ્ટેશન અજમાવો.", // review
    "errors.quickMode": "ક્વિક મોડ ખોલો", // review
    "ask.unknownStation.latin": "Mane aa demo ma {query} naam nu station malyu nahi. Najiknu koi motu station ajmavo.", // review
    "traveller.title": "મુસાફર", // review
    "traveller.aadhaarLinked": "આધાર લિંક્ડ", // review
    "traveller.wallet": "રેલવે કોઈન્સ", // review
    "traveller.demoBalance": "ડેમો બેલેન્સ", // review
    "traveller.held": "હોલ્ડ", // review
    "traveller.age": "ઉંમર", // review
    "traveller.mobile": "મોબાઇલ", // review
    "traveller.email": "ઈમેલ", // review
    "traveller.berthPref": "બર્થ પસંદગી", // review
    "traveller.with": "સાથી મુસાફર", // review
  },
};
