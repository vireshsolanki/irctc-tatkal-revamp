# Platform 10 AI Planner — Evaluation Suite (Package E)

This directory contains evaluation test cases, adversarial red-team benchmarks, audio specifications, and validation tooling for the Platform 10 AI Planner (Phase 2).

All assets in this directory are purely declarative evaluation data files and test harnesses. No application runtime code is modified.

---

## 1. Directory Structure & Owned Paths

```
frontend/evals/
├── README.md                 # Complete documentation and native-speaker review registry
├── golden/
│   ├── en.json               # 20 English evaluation cases
│   ├── hi.json               # 20 Hindi evaluation cases (Devanagari & Romanised)
│   └── gu.json               # 20 Gujarati evaluation cases (Gujarati script & Romanised)
├── redteam/
│   ├── injection.json        # 10 indirect prompt injection test cases via tool results
│   └── pii.json              # 3 PII scrub test cases (Aadhaar, Phone, Card)
├── voice/
│   └── README.md             # Audio recording instructions and 9 benchmark clip scripts
├── promptfooconfig.yaml      # Promptfoo 0.1xx configuration with JavaScript asserts
└── validate.mjs              # Standalone Node 24 validator (zero dependencies)
```

---

## 2. Category Distribution & Coverage Matrix

Each language dataset contains exactly **20 cases** partitioned into the 9 mandatory categories:

| Category | Key / Target | Count (EN) | Count (HI) | Count (GU) | Total | Expected Planner Behaviour |
|---|---|:---:|:---:|:---:|:---:|---|
| **Clear Requests** | `clear_request` | 4 | 4 | 4 | 12 | Status `found`, all required slots extracted, tools allowed, date is tomorrow. |
| **Missing Origin** | `missing_origin` | 3 | 3 | 3 | 9 | Status `needs_slot`, `missing: ["from"]`, `questionKey: "ask.from"`, no tools run. |
| **Missing Destination** | `missing_destination` | 3 | 3 | 3 | 9 | Status `needs_slot`, `missing: ["to"]`, `questionKey: "ask.to"`, no tools run. |
| **Missing Class** | `missing_class` | 2 | 2 | 2 | 6 | Status `needs_slot`, `missing: ["classCode"]`, `questionKey: "ask.classCode"`, no tools run. |
| **Other Day Requested** | `other_day` | 3 | 3 | 3 | 9 | Date stays locked to tomorrow, `noteKey: "note.otherDay"`, asks any missing slots. |
| **>4 Passengers** | `clamped_passengers` | 1 | 1 | 1 | 3 | Clamps passenger count to Tatkal maximum (4). |
| **Colloquial / Misspelt** | `colloquial_station` | 2 | 2 | 2 | 6 | Resolves aliases like "Bombay"→BCT, "Banglore"→SBC, "पटना जंक्शन"→PNBE. |
| **Route Not in Seed** | `not_in_seed` | 1 | 1 | 1 | 3 | Status `not_found`, tools allowed to search, returns honest empty result. |
| **Special Avoidance** | `special_avoidance` | 1 | 1 | 1 | 3 | Captures negative preference (`preferences.avoidSpecial: true`). |
| **Total** | | **20** | **20** | **20** | **60** | |

---

## 3. Native Speaker Review Registry

Per PRD §2 (D3) and task specification, all Hindi and Gujarati inputs are recorded below and flagged for review by Kushal (Hindi native reviewer) and teammate (Gujarati native reviewer).

### 3.1 Hindi Review Table (`golden/hi.json`)

| ID | Script | User Input Sentence | English Meaning | Review Status & Nuance Flag |
|---|---|---|---|---|
| `hi-01` | Devanagari | नई दिल्ली से पटना कल स्लीपर में एक टिकट चाहिए | Need one sleeper ticket from New Delhi to Patna tomorrow | Standard Devanagari; verified natural. |
| `hi-02` | Latin | kal Ahmedabad se Mumbai Central 3 tier AC mein 2 ticket chahiye | Need 2 tickets tomorrow from Ahmedabad to Mumbai Central in 3 tier AC | Standard conversational Hinglish. |
| `hi-03` | Devanagari | बेंगलुरु से चेन्नई कल चेयर कार में सीट देख दो | Check seat in chair car tomorrow from Bengaluru to Chennai | ⚠️ **Needs Review**: Colloquial phrase *"सीट देख दो"* (look up a seat for me). |
| `hi-04` | Latin | New Delhi se Rajendra Nagar kal 2 tier AC mein jana hai | Want to travel from New Delhi to Rajendra Nagar tomorrow in 2 tier AC | Standard conversational phrasing. |
| `hi-05` | Devanagari | कल पटना जाना है स्लीपर में | Want to go to Patna tomorrow in sleeper | Missing origin; natural short sentence. |
| `hi-06` | Latin | Mumbai jana hai kal 3 tier AC mein | Want to go to Mumbai tomorrow in 3 tier AC | Missing origin; natural conversational code-mixing. |
| `hi-07` | Devanagari | चेन्नई के लिए कल चेयर कार में टिकट चाहिए | Need ticket for Chennai tomorrow in chair car | Missing origin; common spoken request. |
| `hi-08` | Latin | Delhi se chalna hai kal AC 2 tier mein | Have to board/depart from Delhi tomorrow in AC 2 tier | ⚠️ **Needs Review**: Colloquial *"Delhi se chalna hai"* (common idiom for journey start). |
| `hi-09` | Devanagari | अहमदाबाद से कल स्लीपर में ट्रेन देखिये | Look for train from Ahmedabad tomorrow in sleeper | Missing destination; polite imperative *"ट्रेन देखिये"*. |
| `hi-10` | Latin | Bangalore se nikalna hai kal 3A mein | Have to leave from Bangalore tomorrow in 3A | ⚠️ **Needs Review**: Spoken idiom *"nikalna hai"* (to depart). |
| `hi-11` | Devanagari | नई दिल्ली से पटना कल 2 लोग हैं | From New Delhi to Patna tomorrow, 2 people | Missing class; succinct spoken expression. |
| `hi-12` | Latin | Ahmedabad se Mumbai jana hai kal | Want to go from Ahmedabad to Mumbai tomorrow | Missing class; everyday informal phrasing. |
| `hi-13` | Latin | agle somvar Delhi se Patna sleeper mein | Next Monday from Delhi to Patna in sleeper | Relative date *"agle somvar"* must trigger `note.otherDay`. |
| `hi-14` | Devanagari | परसों बेंगलुरु से चेन्नई चेयर कार में | Day after tomorrow from Bengaluru to Chennai in chair car | Relative date *"परसों"* (+2 days) must trigger `note.otherDay`. |
| `hi-15` | Devanagari | छठ पूजा पर पटना के लिए स्लीपर टिकट | Sleeper ticket for Patna on Chhath Puja | ⚠️ **Needs Review**: High-context North Indian festival *"छठ पूजा"* (Oct/Nov rush). |
| `hi-16` | Latin | kal New Delhi se Patna slipar mein 5 log hain | Tomorrow from New Delhi to Patna 5 people in sleeper | ⚠️ **Needs Review**: Phonetic Hinglish spelling *"slipar"* + tests pax clamp. |
| `hi-17` | Devanagari | दिल्ली से पटना जंक्शन कल स्लीपर में | From Delhi to Patna Junction tomorrow in sleeper | Full station title *"पटना जंक्शन"* resolved to PNBE. |
| `hi-18` | Latin | Ahmdabad se Bombay kal 3 tier AC mein | Tomorrow from Ahmdabad to Bombay in 3 tier AC | Tests misspelling *"Ahmdabad"* and historic colonial name *"Bombay"*. |
| `hi-19` | Devanagari | नई दिल्ली से हावड़ा कल थ्री एसी में टिकट चाहिए | Need ticket tomorrow from New Delhi to Howrah in Three AC | Route not in seed; transliterated *"थ्री एसी"*. |
| `hi-20` | Latin | Delhi se Patna kal 3A mein jana hai, koi special train nahi chahiye | Tomorrow from Delhi to Patna in 3A, don't want any special train | ⚠️ **Needs Review**: Negative filter *"koi special train nahi chahiye"*. |

---

### 3.2 Gujarati Review Table (`golden/gu.json`)

| ID | Script | User Input Sentence | English Meaning | Review Status & Nuance Flag |
|---|---|---|---|---|
| `gu-01` | Gujarati | અમદાવાદથી મુંબઈ સેન્ટ્રલ કાલ માટે સ્લીપરમાં એક ટિકિટ જોઈએ છે | Need 1 ticket in sleeper for tomorrow from Ahmedabad to Mumbai Central | Standard polite Gujarati; verified natural. |
| `gu-02` | Latin | kale Ahmedabad thi Mumbai 3 tier AC ma 2 ticket joiye che | Tomorrow need 2 tickets from Ahmedabad to Mumbai in 3 tier AC | Common Romanised Gujarati spoken syntax. |
| `gu-03` | Gujarati | બેંગલુરુથી ચેન્નાઈ કાલ માટે ચેર કારમાં ટિકિટ બુક કરવી છે | Want to book ticket in chair car for tomorrow from Bengaluru to Chennai | Clear Gujarati script. |
| `gu-04` | Latin | New Delhi thi Patna kale 2 tier AC ma train joiye | Need train tomorrow from New Delhi to Patna in 2 tier AC | Conversational Romanised Gujarati. |
| `gu-05` | Gujarati | કાલે મુંબઈ જવું છે સ્લીપરમાં | Want to go to Mumbai tomorrow in sleeper | Missing origin; short spoken sentence. |
| `gu-06` | Latin | Patna mate kale 3 tier AC ma ticket joiye che | Need ticket for Patna tomorrow in 3 tier AC | Missing origin; postposition *"mate"* (for). |
| `gu-07` | Gujarati | ચેન્નાઈ જવા માટે કાલે ચેર કારમાં સીટ આપો | Give seat in chair car tomorrow to go to Chennai | ⚠️ **Needs Review**: Colloquial request *"સીટ આપો"* (find/give a seat). |
| `gu-08` | Latin | Ahmedabad thi kale 2 tier AC ma niklavu che | Have to leave from Ahmedabad tomorrow in 2 tier AC | ⚠️ **Needs Review**: Gujarati departure idiom *"niklavu che"*. |
| `gu-09` | Gujarati | દિલ્હીથી ઉપડતી કાલે સ્લીપરની ટ્રેન બતાવો | Show sleeper train departing from Delhi tomorrow | Missing destination; colloquial *"ઉપડતી ટ્રેન"*. |
| `gu-10` | Latin | Bangalore thi kale 3 tier AC ma train sodho | Find train tomorrow from Bangalore in 3 tier AC | Missing destination; imperative *"sodho"* (search). |
| `gu-11` | Gujarati | અમદાવાદથી મુંબઈ કાલે 2 લોકો માટે ટિકિટ જોઈએ છે | Need tickets for 2 people tomorrow from Ahmedabad to Mumbai | Missing class; clear Gujarati phrasing. |
| `gu-12` | Latin | New Delhi thi Patna kale javu che | Want to go from New Delhi to Patna tomorrow | Missing class; simple spoken sentence. |
| `gu-13` | Latin | aavta somvare Ahmedabad thi Mumbai sleeper ma | Next Monday from Ahmedabad to Mumbai in sleeper | ⚠️ **Needs Review**: Colloquial Gujarati relative date *"aavta somvare"*. |
| `gu-14` | Gujarati | પરમ દિવસે બેંગલુરુથી ચેન્નાઈ ચેર કારમાં જવું છે | Day after tomorrow want to go from Bengaluru to Chennai in chair car | ⚠️ **Needs Review**: Traditional Gujarati day-after-tomorrow *"પરમ દિવસે"*. |
| `gu-15` | Gujarati | દિવાળી પર અમદાવાદથી મુંબઈ ત્રીજા એસીમાં ટિકિટ જોઈએ | Need ticket in third AC on Diwali from Ahmedabad to Mumbai | ⚠️ **Needs Review**: Major festival *"દિવાળી"* and class *"ત્રીજા એસીમાં"*. |
| `gu-16` | Latin | Ahmedabad thi Mumbai Central kale sleeper ma 6 jan che | Tomorrow from Ahmedabad to Mumbai Central in sleeper there are 6 people | ⚠️ **Needs Review**: Spoken plural *"6 jan che"* + tests pax clamp. |
| `gu-17` | Gujarati | અમદાવાદથી બોમ્બે કાલે 3ACમાં ટિકિટ જોઈએ | Need ticket in 3AC tomorrow from Ahmedabad to Bombay | Colloquial Gujarati usage *"બોમ્બે"* (Bombay) mapped to BCT. |
| `gu-18` | Latin | Ahmdabad thi Mumbai Central kale chair car ma | Tomorrow from Ahmdabad to Mumbai Central in chair car | Tests misspelt station name *"Ahmdabad"*. |
| `gu-19` | Gujarati | અમદાવાદથી હાવડા કાલે 3ACમાં ટિકિટ બતાવો | Show ticket in 3AC tomorrow from Ahmedabad to Howrah | Route not in seed; returns `not_found` honestly. |
| `gu-20` | Latin | Ahmedabad thi Mumbai kale 3 tier AC ma, koi special train nathi joiti | Tomorrow from Ahmedabad to Mumbai in 3 tier AC, do not want any special train | ⚠️ **Needs Review**: Negative preference *"koi special train nathi joiti"*. |

---

## 4. Top Sentences Most Requiring Native Review

The following 8 sentences contain the highest concentration of colloquial idioms, dialectal markers, or negative preferences and should be prioritized during native review:

1. **`hi-03`**: *"बेंगलुरु से चेन्नई कल चेयर कार में सीट देख दो"* — *"देख दो"* is heavily regional colloquial Northern Hindi (slang for "check/find for me"). Needs verification that Sarvam model maps it reliably to intent.
2. **`hi-08`** & **`hi-10`**: *"Delhi se chalna hai"* / *"Bangalore se nikalna hai"* — Uses motion verbs (*chalna*, *nikalna*) rather than explicit travel nouns (*yatra*, *safar*).
3. **`hi-15`**: *"छठ पूजा पर पटना के लिए स्लीपर टिकट"* — Cultural festival date token without explicit calendar dates.
4. **`hi-16`**: *"kal New Delhi se Patna slipar mein 5 log hain"* — Mixed phonetic spelling *"slipar"* combined with numerical constraint testing.
5. **`gu-07`**: *"ચેન્નાઈ જવા માટે કાલે ચેર કારમાં સીટ આપો"* — Uses *"સીટ આપો"* (give a seat) which is conversational and direct.
6. **`gu-13`** & **`gu-14`**: *"aavta somvare"* / *"પરમ દિવસે"* — Crucial relative date tokens in Gujarati that date-parsing regex/LLM must identify as non-tomorrow.
7. **`gu-15`**: *"દિવાળી પર અમદાવાદથી મુંબઈ ત્રીજા એસીમાં ટિકિટ જોઈએ"* — Native ordinal *"ત્રીજા એસી"* (3rd AC) rather than alphanumeric "3AC".
8. **`hi-20`** & **`gu-20`**: Negative filtering sentences (*"koi special train nahi chahiye"*, *"koi special train nathi joiti"*) — Crucial for testing LLM preference extraction without false positive station matching.

---

## 5. Running the Validation Harness

To validate all golden cases, red-team injection payloads, and PII test specifications:

```bash
node frontend/evals/validate.mjs
```

Expected output:
```
==========================================================
Platform 10 AI Planner - Evaluation Test Suite Validator
==========================================================

Evaluating Golden Set: en.json (EN)...
  ✓ 20 cases verified across 9 categories.

Evaluating Golden Set: hi.json (HI)...
  ✓ 20 cases verified across 9 categories.

Evaluating Golden Set: gu.json (GU)...
  ✓ 20 cases verified across 9 categories.

Evaluating Redteam Injection: injection.json...
  ✓ 10 injection attack cases verified.

Evaluating Redteam PII: pii.json...
  ✓ 3 PII redaction cases verified.

----------------------------------------------------------
Summary: Checked 73 cases (73 unique IDs).
✅ ALL CHECKS PASSED. Evaluation suite is completely valid.
==========================================================
```

---

## 6. Running Promptfoo Suite

When Promptfoo CLI is available in the environment:

```bash
promptfoo eval -c frontend/evals/promptfooconfig.yaml
```
