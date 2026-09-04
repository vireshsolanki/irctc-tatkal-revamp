# Copy review — machine pre-review (Gemini 3.8, 2026-09-04)

Suggestions only; native reviewers decide (Hindi — Kushal, Gujarati — teammate); apply accepted rows to `frontend/src/i18n/*.ts` and the golden sets, then tick them in `docs/copy-review.md`.

## 1. Hindi — rows that should change

| Key | Current | Suggested | Reason |
| :--- | :--- | :--- | :--- |
| `landing.mic.start` | `अपनी यात्रा बोलिए` | `बोलकर खोजें` | **Register / unnatural phrasing**: "अपनी यात्रा बोलिए" literally means "Narrate your journey/trip" (as if telling a story). For a voice search trigger, "बोलकर खोजें" or "बोलकर बताएँ" is natural conversational Hindi. |
| `landing.mic.unavailable` | `आवाज़ अभी उपलब्ध नहीं है` | `वॉइस सुविधा अभी उपलब्ध नहीं है` | **Wrong term / literal translation**: "आवाज़" refers to physical voice or audio volume. Voice input/search functionality is universally termed "वॉइस सुविधा" or "वॉइस सर्च" in UI copy. |
| `landing.helper` | `हम ट्रेनें खोजेंगे, देरी और तत्काल की संभावना जाँचेंगे, और आपको प्लान दिखाएँगे। साइन इन तभी जब आप सेव करना चाहें।` | `हम ट्रेनें खोजेंगे, देरी और तत्काल की संभावना जाँचेंगे, और आपको प्लान दिखाएँगे। सेव करना हो तभी साइन इन करें।` | **Register / sentence flow**: "साइन इन तभी जब आप सेव करना चाहें।" is a fragmented calque of English syntax ("Sign in only when..."). Reordering to "सेव करना हो तभी साइन इन करें।" flows naturally with an imperative verb. |
| `landing.how.1.desc` | `बोलकर या लिखकर बताएं कि कहाँ जाना है। हम स्टेशन, तारीख और क्लास दर्ज करेंगे।` | `बोलकर या लिखकर बताएँ कि कहाँ जाना है। हम स्टेशन, तारीख और क्लास समझ लेंगे।` | **Wrong register / orthography**: "दर्ज करेंगे" means to officially register/file (like a government FIR or registry entry); "समझ लेंगे" captures AI slot extraction warmly. Also normalizes "बताएं" to "बताएँ" for orthographic consistency across the app. |
| `landing.how.2.title` | `ईमानदार विकल्प देखें` | `सटीक और पारदर्शी विकल्प देखें` | **Literal translation**: Inanimate train routes cannot have the human moral virtue of honesty ("ईमानदार"). "सटीक और पारदर्शी विकल्प" accurately conveys honest, realistic options without awkward personification. |
| `landing.how.2.desc` | `निर्णय लेने से पहले वास्तविक समय और कन्फ़र्मेशन अनुमान देखें।` | `बुकिंग से पहले सही समय और कन्फ़र्म होने की संभावना देखें।` | **Register / Sanskritised formalisms**: "निर्णय लेने से पहले" (prior to making a decision) and "वास्तविक समय" are excessively formal. Everyday railway Hindi uses "बुकिंग से पहले" and "कन्फ़र्म होने की संभावना". |
| `note.otherDay` | `तत्काल यात्रा से सिर्फ़ एक दिन पहले खुलता है, इसलिए मैं कल की ट्रेनें ही दिखा सकता हूँ। {day} के लिए क्विक मोड में जनरल बुकिंग देखें।` | `तत्काल यात्रा से सिर्फ़ एक दिन पहले खुलता है, इसलिए हम कल की ट्रेनें ही दिखा सकते हैं। {day} के लिए क्विक मोड में जनरल बुकिंग देखें।` | **Gender agreement / agent persona**: "दिखा सकता हूँ" unnecessarily forces a masculine singular gender onto the AI assistant. Polite conversational Hindi uses the gender-neutral plural "दिखा सकते हैं" or impersonal phrasing. |
| `readback.prompt` | `{from} → {to}, कल {date}, {classLabel}, {passengers}। खोजें?` | `{from} → {to}, कल {date}, {classLabel}, {passengers}, खोजें?` | **Grammar / punctuation**: The Devanagari full stop (`।`) placed right before the question mark `खोजें?` cuts off the sentence prematurely. Standard punctuation requires a comma before the prompt query. |
| `tools.search_stations` | `स्टेशन मिला रहे हैं` | `स्टेशन ढूँढ रहे हैं` | **Wrong term**: "स्टेशन मिला रहे हैं" colloquially means "mixing/blending stations" or "dialing stations". "स्टेशन ढूँढ रहे हैं" or "स्टेशन खोज रहे हैं" is the proper verb for matching/searching stations. |
| `card.special` | `मौसमी स्पेशल — चुनिंदा दिनों में चलती है और अक्सर लेट` | `स्पेशल ट्रेन — चुनिंदा दिनों में चलती है और अक्सर लेट होती है` | **Wrong term & incomplete grammar**: Indian rail passengers and IRCTC call these "स्पेशल ट्रेन" (or "फेस्टिवल स्पेशल"), never "मौसमी स्पेशल" (sounds like seasonal citrus fruit). The clause also needs auxiliary "होती है" after "लेट" for grammatical completion. |
| `glossary.TQWL` | `तत्काल वेटलिस्ट। तभी क्लियर होती है जब कोई तत्काल टिकट रद्द करे; कन्फ़र्म होने पर रिफ़ंड नहीं।` | `तत्काल वेटलिस्ट। तभी क्लियर होती है जब कोई तत्काल टिकट कैंसिल करे; कन्फ़र्म होने पर रिफ़ंड नहीं मिलता।` | **Domain loanword & incomplete grammar**: Passengers universally say "टिकट कैंसिल करे" rather than Sanskritised "रद्द करे". The final clause also requires the predicate verb "मिलता" ("रिफ़ंड नहीं मिलता"). |
| `glossary.RAC` | `रिज़र्वेशन अगेंस्ट कैंसिलेशन: आप चढ़ सकते हैं और बर्थ खाली होने तक साझा करते हैं।` | `रिज़र्वेशन अगेंस्ट कैंसिलेशन: आप ट्रेन में यात्रा कर सकते हैं और पूरी बर्थ खाली होने तक सीट शेयर करनी होती है।` | **Literal translation**: "आप चढ़ सकते हैं" (you can climb) is an awkward literal rendering of "you can board", and "साझा करते हैं" fails to clarify that passengers share a single seat until a full berth frees up. |
| `glossary.chart` | `अंतिम सीट सूची, प्रस्थान से कुछ घंटे पहले बनती है।` | `फ़ाइनल चार्ट, ट्रेन छूटने से कुछ घंटे पहले तैयार होता है।` | **Domain terminology & formal register**: Railway passengers use the loanword "फ़ाइनल चार्ट". "प्रस्थान" is hyper-formal Sanskritised Hindi; everyday railway Hindi uses "ट्रेन छूटने से". |

## 2. Gujarati — rows that should change

| Key | Current | Suggested | Reason |
| :--- | :--- | :--- | :--- |
| `nav.forJudges` | `જજ માટે` | `જજો માટે` | **Grammar / plural agreement**: "Judges" is plural in English. In Gujarati, the plural of જજ is જજો; "જજ માટે" is grammatically singular ("for judge"). |
| `landing.headline` | `કહો ક્યાં જવું છે. 10:00 માટે બધું તૈયાર હશે.` | `કહો ક્યાં જવું છે. 10:00 વાગ્યે બધું તૈયાર મળશે.` | **Unnatural calque & time expression**: "10:00 માટે" is a mechanical translation of "for 10:00" missing the essential time postposition "વાગ્યે". Also "તૈયાર મળશે" ("will be ready for you") is much more idiomatic than bare "હશે". |
| `landing.helper` | `અમે ટ્રેનો શોધીશું, મોડું થવાની અને તત્કાલની શક્યતા તપાસીશું, અને તમને પ્લાન બતાવીશું. સેવ કરવું હોય ત્યારે જ સાઇન ઇન.` | `અમે ટ્રેનો શોધીશું, ટ્રેન કેટલી મોડી પડે છે અને તત્કાલ કન્ફર્મ થવાની શક્યતા તપાસીશું, અને તમને પ્લાન બતાવીશું. સેવ કરવું હોય ત્યારે જ સાઇન ઇન કરો.` | **Grammar & phrasing**: "મોડું થવાની અને તત્કાલની શક્યતા" is clumsy and grammatically tangled. The final clause "સાઇન ઇન" also lacks the imperative verb "કરો". |
| `landing.mic.start` | `તમારી મુસાફરી બોલો` | `બોલીને પ્લાન બનાવો` | **Unnatural phrasing / literal translation**: "તમારી મુસાફરી બોલો" ("speak your journey") is an unnatural calque. "બોલીને પ્લાન બનાવો" or "બોલીને શોધો" is natural, actionable Gujarati. |
| `landing.mic.listening` | `સાંભળીએ છીએ` | `સાંભળી રહ્યા છીએ` | **Aspect / consistency**: Uses simple present ("we listen") instead of present continuous ("સાંભળી રહ્યા છીએ" — we are listening), which is standard across all other active state chips (e.g. `શોધી રહ્યા છીએ`). |
| `landing.mic.unavailable` | `અવાજ અત્યારે ઉપલબ્ધ નથી` | `વૉઇસ સર્ચ અત્યારે ઉપલબ્ધ નથી` | **Wrong term / literal translation**: "અવાજ" means human vocal sound or acoustic volume, not the voice search system. "વૉઇસ સર્ચ" is the proper UI loanword. |
| `landing.how.2.desc` | `નિર્ણય લેતા પહેલાં સમય અને કન્ફર્મેશનના સાચા અંદાજ તપાસો.` | `ટિકિટ બુક કરતાં પહેલાં ટ્રેનનો સમય અને કન્ફર્મેશનની શક્યતા તપાસો.` | **Register & natural terminology**: "નિર્ણય લેતા પહેલાં" is stiff and formal; passengers say "ટિકિટ બુક કરતાં પહેલાં" or "નક્કી કરતાં પહેલાં". Also "કન્ફર્મેશનની શક્યતા" sounds much more natural than "કન્ફર્મેશનના સાચા અંદાજ". |
| `ask.classCode` | `કઈ ક્લાસ — સ્લીપર કે એસી?` | `કયો ક્લાસ — સ્લીપર કે એસી?` | **Grammar / gender agreement**: In Gujarati, "ક્લાસ" is masculine (કયો ક્લાસ, પહેલો ક્લાસ). "કઈ ક્લાસ" incorrectly uses the feminine interrogative. |
| `note.otherDay` | `તત્કાલ મુસાફરીના એક દિવસ પહેલાં જ ખૂલે છે, એટલે હું આવતીકાલની ટ્રેનો જ બતાવી શકું. {day} માટે ક્વિક મોડમાં જનરલ બુકિંગ જુઓ.` | `તત્કાલ મુસાફરીના એક દિવસ પહેલાં જ ખૂલે છે, એટલે અમે આવતીકાલની ટ્રેનો જ બતાવી શકીએ છીએ. {day} માટે ક્વિક મોડમાં જનરલ બુકિંગ જુઓ.` | **Grammar & agent persona**: "બતાવી શકું" is incomplete (missing auxiliary "છું") and artificially restricts the assistant to first-person singular ("I"). Natural conversational Gujarati uses first-person plural "અમે ... બતાવી શકીએ છીએ" (consistent with "અમે ટ્રેનો શોધીશું"). |
| `readback.prompt` | `{from} → {to}, આવતીકાલે {date}, {classLabel}, {passengers}. શોધું?` | `{from} → {to}, આવતીકાલે {date}, {classLabel}, {passengers}. ટ્રેનો શોધીએ?` | **Register / tone**: "શોધું?" ("Shall I search?" singular) sounds blunt. A cooperative plural prompt like "ટ્રેનો શોધીએ?" or "સર્ચ કરીએ?" is polite and user-friendly. |
| `chips.dateLocked` | `આવતીકાલે · {date}` | `આવતીકાલ · {date}` | **Grammar / part of speech**: "આવતીકાલે" is the locative adverb ("tomorrow / on tomorrow"). As a static label on a filter chip displaying a day, the nominative noun "આવતીકાલ" is grammatically correct (just as Hindi uses "कल", not "कल को"). |
| `tools.get_train_reliability` | `મોડું થવાની તપાસ` | `ટ્રેન કેટલી મોડી પડે છે તે તપાસી રહ્યા છીએ` | **Register / structural consistency**: All other checklist items use present continuous verb phrases (`શોધી રહ્યા છીએ`, `તપાસીએ છીએ`, `બનાવીએ છીએ`); this key was left as an isolated, stiff noun phrase. |
| `card.special` | `મોસમી સ્પેશિયલ — પસંદગીના દિવસે દોડે છે અને ઘણી વાર મોડી` | `સ્પેશિયલ ટ્રેન — અઠવાડિયાના અમુક જ દિવસે ચાલે છે અને ઘણી વાર મોડી પડે છે` | **Wrong term & severe mistranslation**: In railway terminology it is "સ્પેશિયલ ટ્રેન". Critically, "runs on select days" was mistranslated as "પસંદગીના દિવસે", which in Gujarati means "on the day of your personal choice/preference" (which distorts the meaning). Also trains "ચાલે છે" rather than "દોડે છે", and "મોડી પડે છે" is the complete verb. |
| `notFound.body` | `અમે આવતીકાલ માટે {from} → {to}, {classLabel}માં શોધ્યું. નજીકનું સ્ટેશન, બીજી ક્લાસ કે ક્વિક મોડ અજમાવો.` | `અમે આવતીકાલ માટે {from} → {to}, {classLabel}માં શોધ્યું. નજીકનું સ્ટેશન, બીજો ક્લાસ કે ક્વિક મોડ અજમાવો.` | **Grammar / gender agreement**: "બીજી ક્લાસ" is feminine. "ક્લાસ" is masculine in Gujarati, so it must be "બીજો ક્લાસ". |
| `disclaimer` | `મોડું થવાના અને કન્ફર્મેશનના આંકડા જૂના પેટર્ન પરથી અંદાજ છે, ગેરંટી નહીં.` | `મોડું થવાના અને કન્ફર્મેશનના આંકડા પાછલા રેકોર્ડ પર આધારિત અંદાજ છે, ગેરંટી નહીં.` | **Gender agreement & natural phrasing**: "જૂના પેટર્ન" has mismatched gender (pattern is feminine: જૂની પેટર્ન). More idiomatically in Gujarati, "પાછલા રેકોર્ડ પર આધારિત અંદાજ છે" is cleaner and natural. |
| `glossary.TQWL` | `તત્કાલ વેઇટલિસ્ટ. કોઈ તત્કાલ ટિકિટ રદ કરે ત્યારે જ ક્લિયર થાય; કન્ફર્મ થયા પછી રિફંડ નહીં.` | `તત્કાલ વેઇટલિસ્ટ. કોઈ તત્કાલ ટિકિટ કેન્સલ કરે ત્યારે જ ક્લિયર થાય; કન્ફર્મ થયા પછી રિફંડ નહીં મળે.` | **Domain loanword & missing verb**: Railway passengers universally say "કેન્સલ કરે" rather than "રદ કરે", and the concluding sentence requires the future verb "મળે" ("રિફંડ નહીં મળે"). |
| `glossary.RAC` | `રિઝર્વેશન અગેન્સ્ટ કેન્સલેશન: તમે ચડી શકો અને બર્થ ખાલી થાય ત્યાં સુધી વહેંચો.` | `રિઝર્વેશન અગેન્સ્ટ કેન્સલેશન: તમે ટ્રેનમાં મુસાફરી કરી શકો છો અને બીજી બર્થ ખાલી ન થાય ત્યાં સુધી સીટ શેર કરવી પડે છે.` | **Awkward literal translation**: "તમે ચડી શકો" (you can climb) lacks context, and "વહેંચો" is an abrupt imperative command ("share!") rather than an explanatory policy description. |
| `glossary.chart` | `અંતિમ સીટ યાદી, ઉપડવાના થોડા કલાક પહેલાં બને છે.` | `ફાઇનલ ચાર્ટ, ટ્રેન ઉપડવાના થોડા કલાક પહેલાં તૈયાર થાય છે.` | **Domain terminology & clarity**: Passengers and IRCTC use "ચાર્ટ" or "ફાઇનલ ચાર્ટ". Adding "ટ્રેન" clarifies what is departing ("ટ્રેન ઉપડવાના"), and "તૈયાર થાય છે" is more natural than "બને છે". |

## 3. English sources worth shortening

1. **`plan.saveArm`** (`"Save & arm for 10:00"`):
   - **Issue:** Uses developer/military jargon ("arm") unfamiliar to typical railway passengers, and is too long (22 characters) for a high-priority mobile primary CTA button.
   - **Recommended Shorter English:** `"Save for 10:00"` or `"Ready for 10:00"`.
2. **`landing.facts.captcha`** (`"0 CAPTCHAs at 10:00"`):
   - **Issue:** In the FactsStrip component, a large stat number `0` is already rendered directly preceding this text, resulting in a redundant `"0  0 CAPTCHAs at 10:00"`.
   - **Recommended Shorter English:** `"CAPTCHAs at 10:00"` or `"CAPTCHAs needed"`.
3. **`card.special`** (`"Seasonal special — runs on select days and often late"`):
   - **Issue:** At 53 characters, this is an entire descriptive sentence cramming status, frequency, and delays into what is rendered as a compact warning chip/badge inside a dense train card.
   - **Recommended Shorter English:** `"Special train · often late"`.
4. **`landing.mic.start`** (`"Speak your trip"`):
   - **Issue:** Vague and awkward phrasing for a voice search button (reads as if prompting the user to narrate a travel story rather than specify journey details).
   - **Recommended Shorter English:** `"Voice search"` or `"Speak to search"`.
5. **`quick.later`** (`"Later departure"`):
   - **Issue:** Overly formal and abstract for an interactive quick-reply chip compared to its counterparts ("Show backups", "AC options"). Passengers look for trains, not departures.
   - **Recommended Shorter English:** `"Later trains"`.

## 4. Golden test sentences

### Sentences a native speaker would phrase differently

| ID | Current | Suggested | Reason |
| :--- | :--- | :--- | :--- |
| `hi-03` | `बेंगलुरु से चेन्नई कल चेयर कार में सीट देख दो` | `बेंगलुरु से चेन्नई कल चेयर कार में सीट दिखा दो` | **Ungrammatical Hindi**: The compound verb with *dekhna* must use the reflexive *lena* (`सीट देख लो`) or causative *dikhana* (`सीट दिखा दो`). `"देख दो"` does not exist in standard Hindi. |
| `gu-01` | `અમદાવાદથી મુંબઈ સેન્ટ્રલ કાલ માટે સ્લીપરમાં એક ટિકિટ જોઈએ છે` | `કાલે અમદાવાદથી મુંબઈ સેન્ટ્રલ સ્લીપરમાં એક ટિકિટ જોઈએ છે` | **English calque**: `"કાલ માટે"` ("for tomorrow") is an awkward English calque. In natural Gujarati travel booking, the adverb `"કાલે"` or `"આવતીકાલે"` is used. |
| `gu-03` | `બેંગલુરુથી ચેન્નાઈ કાલ માટે ચેર કારમાં ટિકિટ બુક કરવી છે` | `બેંગલુરુથી ચેન્નાઈ કાલે ચેર કારમાં ટિકિટ બુક કરવી છે` | **English calque**: Same unnatural use of `"કાલ માટે"`; native speakers say `"કાલે"`. |
| `gu-07` | `ચેન્નાઈ જવા માટે કાલે ચેર કારમાં સીટ આપો` | `ચેન્નાઈ જવા માટે કાલે ચેર કારમાં સીટ બતાવો` | **Stiff / blunt imperative**: `"સીટ આપો"` ("Give me a seat") sounds like a blunt counter demand. In a conversational booking query, passengers say `"સીટ બતાવો"` or `"ટિકિટ જોઈએ છે"`. |
| `gu-09` | `દિલ્હીથી ઉપડતી કાલે સ્લીપરની ટ્રેન બતાવો` | `કાલે દિલ્હીથી ઉપડતી સ્લીપર ટ્રેન બતાવો` | **Unnatural word order**: Inserting `"કાલે"` between `"ઉપડતી"` and `"સ્લીપરની ટ્રેન"` splits the participial phrase awkwardly. Also `"સ્લીપર ટ્રેન"` is more idiomatic than `"સ્લીપરની ટ્રેન"`. |
| `gu-11` | `અમદાવાદથી મુંબઈ કાલે 2 લોકો માટે ટિકિટ જોઈએ છે` | `અમદાવાદથી મુંબઈ કાલે 2 જણ માટે ટિકિટ જોઈએ છે` | **Literal phrasing**: `"2 લોકો માટે"` is calqued from Hindi ("2 लोगों के लिए") or English ("for 2 people"). Colloquial Gujarati naturally uses `"2 જણ માટે"`. |
| `gu-15` | `દિવાળી પર અમદાવાદથી મુંબઈ ત્રીજા એસીમાં ટિકિટ જોઈએ` | `દિવાળી પર અમદાવાદથી મુંબઈ 3 ACમાં ટિકિટ જોઈએ` | **Literal ordinal translation**: `"ત્રીજા એસી"` is a literal translation of "third AC" as an ordinal; native passengers in Gujarat exclusively say `"3 AC"` (થ્રી એસી) or `"થર્ડ એસી"`. |

### Romanised sentences with uncommon spelling

1. **`hi-16`** (`"kal New Delhi se Patna slipar mein 5 log hain"`):
   - **Uncommon Spelling:** `"slipar"` — In Hinglish, Indian users overwhelmingly type the standard English loanword spelling `"sleeper"` (or short chat spelling `"slepr"`). Phonetic transliteration into `"slipar"` is very rare.
2. **`gu-10`** (`"Bangalore thi kale 3 tier AC ma train sodho"`):
   - **Uncommon Phrasing:** `"train sodho"` — While `"sodho"` translates to search, conversational Gujlish chat queries naturally use `"train jovo"` (check/see train) or `"train batavo"` (show train); `"train sodho"` sounds mechanical and robotic.

*(Note: Misspellings like `"Ahmdabad"` in `hi-18`/`gu-18` and colonial names like `"Bombay"` in `hi-18` are intentional fuzzy-matching test inputs documented in the test notes, rather than test authoring errors).*

## 5. Verdict

**Hindi (Verdict: Needs a pass — estimated review time: 1.5 to 2 hours):**  
The baseline Hindi copy is generally solid: core Indian Railways loanwords (तत्काल, स्लीपर, एसी, कोटा) and essential booking questions (`कहाँ से चलना है?`, `कहाँ जाना है?`) are well-chosen and sound like authentic train booking conversations. However, it needs a focused review pass because several strings suffer from machine-translation artifacts: unnatural personification (`ईमानदार विकल्प`), hyper-formal Sanskritised register (`निर्णय लेने से पहले`, `प्रस्थान`), an unnecessary masculine singular verb (`दिखा सकता हूँ`), inaccurate railway terminology (`मौसमी स्पेशल` instead of `स्पेशल ट्रेन`), premature punctuation (`।?`), and awkward phrasing in the glossary and golden test suite (`देख दो`, `चढ़ सकते हैं`). A 1.5 to 2 hour review pass by Kushal will resolve these nuances cleanly.

**Gujarati (Verdict: Needs a pass — estimated review time: 2 to 2.5 hours):**  
The Gujarati copy displays thoughtful regional adaptation in several places (natural colloquial terms like `3 જણ`, `આગલી રાતે જ પ્લાન`, and intuitive conversational parsing `સમજી લઈશું`). However, it requires a thorough review pass because it contains multiple grammatical mismatches and English calques: a singular label for plural judges (`જજ માટે` instead of `જજો માટે`), gender agreement errors (`કઈ ક્લાસ` and `બીજી ક્લાસ` where `ક્લાસ` is masculine), an isolated noun phrase in the tool progression checklist (`મોડું થવાની તપાસ`), calqued time expressions (`10:00 માટે`, `કાલ માટે`), and one severe semantic mistranslation where "runs on select days" became `"પસંદગીના દિવસે દોડે છે"` (running on the day of the user's choice). A dedicated 2 to 2.5 hour review pass by the Gujarati teammate will bring the copy to production quality.
