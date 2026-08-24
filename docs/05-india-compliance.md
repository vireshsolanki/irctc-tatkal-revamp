# Will Foreign Techniques Pass Indian Compliance?

**Companion to:** `04-international-comparison.md` (what other countries do) · `03-hld.md` (our design)
Confidence tags: `[A]` primary/statutory · `[B]` corroborated secondary · `[C]` inferred

> **Not legal advice.** This maps published Indian regulation onto each proposed technique so we know which ideas need a lawyer and which do not. Every 🟡 and 🔴 below needs qualified review before implementation.

---

## 0. Scope — we are borrowing ideas, not importing systems

**We are not integrating any foreign technology.** No Chinese cloud, no Korean platform, no Ticketmaster licence. We are studying how other countries solved the same problem and building our own implementation of the *principles* that work.

That distinction decides what this document is actually for:

| | Relevant? |
|---|---|
| **Which vendor or country a mechanism came from** | ❌ Irrelevant. We are contracting with nobody. |
| **Whether the mechanism itself is lawful when *we* build it in India** | ✅ **This is the whole question.** |

A borrowed idea does not become compliant just because we wrote the code ourselves. If auto-debiting a customer 20 minutes before departure is unlawful in India, it is unlawful whether Beijing built it or we did. Conversely, foreign origin is not a taint — randomising queue order is just an idea, and ideas do not need clearance.

So: **compliance attaches to the mechanism, never to its passport.**

The good news, established below: **the single highest-value technique (randomised queue position) touches no regulated surface at all, and random allocation of scarce resources is already standard, legal, audited practice in India** — SEBI mandates exactly this for oversubscribed IPOs.

The bad news: **one mechanism is unbuildable here regardless of who builds it.** China's auto-debit-on-match collides with RBI's e-mandate rules. Details in §4 — and the fix is to adopt Korea's mechanism instead, which we had already chosen for engineering reasons.

---

## 1. The Indian regulatory surface

| Regime | Applies to | Key constraint |
|---|---|---|
| **Aadhaar Act 2016** + Authentication & Offline Verification Regulations 2021 | Identity | Lawful purpose, informed consent, requesting-entity obligations, offline verification available `[A]` |
| **DPDP Act 2023** + DPDP Rules 2025 | All personal data | Consent notice, purpose limitation, SDF obligations, children's data `[B]` |
| **CERT-In Directions 2022** (28 Apr 2022) | All ICT systems | 6-hour incident reporting; **180-day logs stored in India**; **clock sync to NIC/NPL NTP** `[B]` |
| **RBI Storage of Payment System Data** (6 Apr 2018) | Payments | Payment data stored **only in India** `[B]` |
| **RBI e-mandate framework** | Recurring/auto debit | **24-hour pre-debit notification**; AFA on first transaction `[B]` |
| **MeitY cloud empanelment** | Government hosting | Only empanelled CSPs; **hosted in India**; STQC audited `[B]` |
| **Public Procurement Order (23 Jul 2020)** | Vendors | Bidders from land-border countries need **DPIIT registration + MEA/MHA clearance** `[B]` |
| **Railways Act 1989** s.143 | Touting | Unauthorised ticket procurement/supply is an offence |
| **RPwD Act 2016 / GIGW** | Accessibility | Government-facing services must be accessible |

---

## 2. Verdict table — the main deliverable

| # | Technique | From | Verdict | Why |
|---|---|---|---|---|
| 1 | **Randomised queue position** | Ticketmaster | 🟢 **Clear** | Pure server-side ordering. Touches no regulated surface. |
| 2 | **Pay after allocation** | Korea | 🟢 **Clear** | *Reduces* regulatory surface vs. today — no funds held pre-service |
| 3 | **Group/bulk booking cap** | Indonesia | 🟢 **Clear** | India already caps passengers per ticket |
| 4 | **Staggered release by departure date** | Indonesia | 🟢 **Clear** | Scheduling policy only |
| 5 | **Real-name ticketing** | China | 🟢 **Already law** | Aadhaar mandatory for Tatkal since Jul 2025 |
| 6 | **Unreserved guaranteed tier** | Japan | 🟢 **Exists** | General coaches. Railway Board policy, not tech |
| 7 | **Lottery / apply-then-draw** | Korea | 🟡 **Precedent strong, needs approval** | **SEBI mandates exactly this for IPOs** — see §3 |
| 8 | **Unpaid-booking penalty** | Taiwan | 🟡 **Needs due process** | Transparent rules + appeal path; consumer-protection exposure |
| 9 | **Identity-gated pre-registration** | Ticketmaster | 🟡 **Aadhaar rules apply** | Must not store Aadhaar number; use offline verification / VID / token |
| 10 | **Behavioural biometrics for bot detection** | Ticketmaster | 🟡 **DPDP applies** | Personal data → notice, consent, purpose limitation. **Prohibited for children** |
| 11 | **Device-bound rotating barcodes** | Ticketmaster | 🟡 **Minor** | Device identifiers are personal data under DPDP |
| 12 | **Prepayment on candidate order** | China | 🔴 **Blocked as designed** | Holding customer funds pre-service → RBI nodal/escrow + refund rules |
| 13 | **Auto-debit on candidate fulfilment** | China | 🔴 **Hard incompatibility** | **RBI 24-hour pre-debit notice vs. 20-minutes-before-departure fulfilment.** §4 |
| 14 | **Yield-management pricing** | Europe | 🔴 **Out of scope** | Government decision. Explicitly excluded from this project |
| 15 | *(Chinese cloud / vendor stack)* | China | ⚪ **N/A — not proposed** | We import nothing. Noted only because judges ask. §5 |

**Read the pattern:** every technique we ranked highest in `04-international-comparison.md` §11 lands 🟢 or 🟡. The only genuine 🔴s are China's prepay/auto-debit pair (rows 12–13) and pricing (row 14) — all already deprioritised. **Compliance does not break the plan.**

Note that rows 12 and 13 are red *on their own merits*, not because they are foreign. We could write that code ourselves tomorrow and it would still be unlawful.

---

## 3. The lottery is already legal in India — and audited

The obvious objection to a draw is *"you can't allocate a public service by chance."* That objection is wrong, and the counter-example is one every Indian retail investor has lived through.

### SEBI's IPO allotment `[B]`

When a mainboard IPO's retail portion is oversubscribed, **SEBI mandates a computerised lottery — a draw of lots — run by the registrar and audited by the stock exchange.**

The design principles are strikingly close to ours:

| SEBI IPO allotment | Our Tatkal design |
|---|---|
| Oversubscribed → computerised draw of lots | Oversubscribed → randomised queue / draw |
| **Every valid application gets an equal chance**, regardless of size | Every verified identity gets an equal chance, regardless of speed |
| Goal: **maximise the number of unique investors** getting at least one lot | Goal: max-min fairness — maximise unique passengers served |
| **Secure randomised algorithm, audited by the exchange** | Published commitment + verifiable seed |
| Outside the applicant's control once submitted | Outside the user's control once applied |

> **The argument to make:** India already allocates a scarce, high-demand, financially valuable public resource by audited computerised lottery, deliberately so that *applying more aggressively does not improve your odds.* We are proposing the identical principle for railway berths. Other Indian precedents run the same way — DDA housing draws, RTE school admission lotteries.

This reframes the fairness proposal from "novel foreign idea" to "the mechanism India already uses when it wants allocation to be demonstrably fair." That is a much stronger position with a government-adjacent audience.

**Still needs Railway Board approval** — it is a policy change. But it is no longer a legal question, and that distinction matters.

---

## 4. The hard incompatibility — why China's candidate model can't be copied

This is the most concrete finding in the document.

**China's 候补 (candidate) system** `[B]`: you prepay, and the system auto-fulfils from cancellations **up to 20 minutes before departure**.

**RBI's e-mandate framework** `[B]`: recurring/auto-debit transactions require a **pre-debit notification at least 24 hours before the actual debit**, plus AFA on the first transaction.

```
   China:   match found  ──►  auto-debit  ──►  ticket
            (as late as 20 minutes before departure)

   India:   match found  ──►  24-HOUR NOTICE REQUIRED  ──►  debit
            ✗ the train has already left
```

**The two are mathematically irreconcilable.** You cannot auto-debit within 20 minutes when the law requires 24 hours' notice. This is not a difficulty to engineer around; it is an arithmetic contradiction.

### The workaround — and it points back at Korea

| Option | Viability |
|---|---|
| Auto-debit on match (China) | 🔴 Blocked by 24-hour rule |
| **Pre-authorisation / funds block, capture on match** | 🟡 Plausible — needs RBI and acquirer review, plus auth-validity limits |
| **Pre-funded internal wallet deduction on confirmed booking** | 🟡 Plausible for the prototype — customer funds are loaded before the window, a signed spend token authorises one booking, and the Tatkal path captures the hold only after PNR creation. Still needs closed-wallet / PPI review before production |
| **Match → notify → user pays within a deadline (Korea)** | 🟢 **Clean.** No mandate, no auto-debit, no pre-debit notice |

> **Korea's model is materially more India-compatible than China's.** Notify the winner, give them a payment window, release the seat if they miss it. It also happens to be the design already in `03-hld.md` §9 — arrived at for engineering reasons, and it turns out to be the compliant one too.
>
> A further note on prepayment (row 12): holding customer money before service delivery pulls in RBI nodal/escrow account requirements and refund-timeline obligations. The current **RailwayCoins** prototype keeps that complexity in the account plane and out of the Tatkal hot path, but it does **not** remove the need for RBI review if this became a real stored-value instrument.

---

## 5. The origin question — brief, because we import nothing

Since we build everything ourselves, this reduces to two short answers a judge might want.

**Are you buying Chinese technology?** No. And even if someone proposed it, the Public Procurement Order of 23 July 2020 requires bidders from land-border countries to register with a DPIIT Registration Committee, with political clearance from MEA and security clearance from MHA `[B]`. It explicitly covers autonomous bodies and CPSEs, so CRIS and IRCTC would be in scope. Moot for us — we are contracting with nobody.

**Are you using Chinese open source?** No, and we do not need to. The procurement order restricts **bidders and vendors**, not software licences — and Apache RocketMQ and ShardingSphere are ASF-governed projects in any case. But our design calls for **no Kafka, no Redis, no ShardingSphere, no service mesh**. An in-memory core with a write-ahead log removes the question entirely.

> Useful line for the demo: *"there is no supply-chain origin question, because there is no supply chain."*

**Hosting** — 🟢. MeitY empanelment requires India-hosted, STQC-audited providers, and government departments may procure only from empanelled CSPs on GeM `[B]`. AWS, Azure, GCP and IBM all hold empanelment for Indian regions. Our single-region in-memory design aligns naturally.

## 6. Where our own design needs compliance work

Being honest about our side, not just the imported ideas.

### 6.1 Aadhaar — the booking token (HLD §6)

🟡 Requires care, and the constraint improves the design.

- **Never store the Aadhaar number.** Store a salted identity hash or a UIDAI-issued reference. Regulations explicitly support verification **without collecting or storing the Aadhaar number** `[A]`.
- **Offline verification** (Aadhaar Paperless Offline e-KYC / QR) performs no real-time UIDAI call — which is *exactly* the property our pre-issued-token design wants. Entities must register with UIDAI as an **Offline Verification Seeking Entity (OVSE)** `[A]`.
- **Informed consent** is mandatory; use for a lawful purpose only `[A]`.
- **Virtual ID (VID)** avoids handling the number entirely.

> The compliance-preferred path and the performance-preferred path are the same path. Offline verification keeps UIDAI out of the 10:00:00 hot path *and* keeps us out of the storage-prohibition problem.

### 6.2 DPDP Act

🟡 Substantial but routine.

- IRCTC would almost certainly be designated a **Significant Data Fiduciary** on volume → **India-based DPO, independent data auditor, DPIA** `[B]`.
- Consent notice, purpose limitation, data-principal rights, breach notification.
- **Children's data:** booking for a child passenger requires **verifiable parental consent**, and **behavioural tracking of children is prohibited** `[B]`. This directly constrains technique 10 — bot-detection biometrics must not profile a child.

### 6.3 CERT-In — two requirements that suit us well

- **180-day logs stored in India** `[B]`. Our append-only WAL and draw audit log satisfy this by construction.
- **Clock synchronisation to NIC or NPL NTP servers** `[B]`. In a system where fairness depends on *when* a window opens and closes, a government-traceable clock is not a burden — **it is the authoritative reference that makes "the window closed at 10:10:00" defensible.**

### 6.4 Payments

🟢 Improved by our design. Payment data must be **stored only in India** `[B]`. Decoupling inventory commit from settlement means the allocation core holds **no payment data at all** — the regulated surface shrinks to the settlement service alone.

---

## 7. Compliance-native design summary

Worth saying explicitly in the demo, because it reads as maturity rather than as a checklist:

| Design choice | Made for | Also satisfies |
|---|---|---|
| In-memory core + WAL, single region | Speed, simplicity | MeitY India hosting; CERT-In 180-day logs |
| Pre-issued booking tokens | Keep UIDAI out of the peak | Aadhaar offline verification; no number stored |
| Commit inventory, settle payment async | Kill debited-no-PNR | Avoids RBI e-mandate; shrinks payment-data surface |
| Published commitment + verifiable seed | User trust | Mirrors SEBI's exchange-audited IPO lottery |
| No Kafka / Redis / service mesh | Fewer moving parts | No vendor-origin or supply-chain question |
| Randomised queue position | Kill the bot advantage | Touches no regulated surface at all |

---

## 8. What to say when a judge asks

**"Is a lottery even legal for a public service in India?"**
> Yes, and there is direct precedent. SEBI *mandates* a computerised, exchange-audited draw of lots for oversubscribed retail IPOs, explicitly so that applying harder doesn't improve your odds. DDA housing and RTE school admissions work the same way. Adopting it for Tatkal needs Railway Board policy approval, but it is not a novel legal question.

**"What about Aadhaar privacy?"**
> We never store the Aadhaar number. Offline verification lets us confirm identity without a real-time UIDAI call, which is both the privacy-preferred and the performance-preferred path — it also keeps UIDAI out of the 10:00 stampede.

**"Could you just copy China's system?"**
> No, and there's a precise reason. Their candidate system auto-debits up to 20 minutes before departure. RBI requires 24 hours' pre-debit notification. The two are arithmetically irreconcilable. Korea's pay-after-you-win model achieves the same outcome and is compliant — which is the one we built.

**"Doesn't this need a huge cloud stack?"**
> The whole national inventory is about 3 GB. It runs in memory on empanelled Indian infrastructure with a write-ahead log. No Kafka, no Redis, no foreign vendor stack — so there's no supply-chain origin question to answer.

---

## 9. Sources

| Source | URL |
|---|---|
| **Aadhaar (Authentication and Offline Verification) Regulations 2021** — UIDAI `[A]` | https://uidai.gov.in/images/The_Aadhaar_Authentication_and_Offline_Verifications_Regulations_2021.pdf |
| Aadhaar Regulations 2021 — IndiaCode `[A]` | https://upload.indiacode.nic.in/showfile?actid=AC_CEN_37_85_00001_201618_1517807328460&filename=av_eng.pdf&type=regulation |
| UIDAI FAQ — Paperless Offline e-KYC `[A]` | https://uidai.gov.in/en/307-faqs/aadhaar-online-services/aadhaar-paperless-offline-e-kyc/10724-can-this-xml-file-be-shared-to-other-entities-by-the-service-provider.html |
| Aadhaar Amendment Regulations 2025 | https://www.mondaq.com/india/compliance/1721358/ |
| **PIB — Restrictions on Public Procurement from certain countries** `[A]` | https://www.pib.gov.in/PressReleasePage.aspx?PRID=1640778 |
| Ministry of Finance OM — GFR amendment | https://www.dcmsme.gov.in/OM_GFRs_10022021.pdf |
| CERT-In Directions 2022 — Trilegal analysis | https://trilegal.com/wp-content/uploads/2022/05/2022-CERT-In-Directions-on-Reporting-Cyber-Incidents-1.pdf |
| CERT-In 6-hour rule explained | https://www.upguard.com/blog/indias-6-hour-data-breach-reporting-rule |
| RBI Storage of Payment System Data — clarifications | https://www.azbpartners.com/bank/rbi-clarification-on-the-circular-on-storage-of-payment-system-data/ |
| RBI data localisation overview | https://doverunner.com/blogs/everything-to-know-about-rbi-data-localization-guidelines/ |
| RBI e-mandate framework 2026 | https://conventuslaw.com/report/rbis-digital-payments-e-mandate-framework-2026-consolidated-directions-for-recurring-digital-transactions/ |
| RBI 24-hour pre-debit alert | https://www.aninews.in/news/business/rbi-tightens-auto-debit-rules-24-hour-prior-alert-now-mandatory-for-recurring-payments20260421202816/ |
| DPDP Act 2023 + Rules 2025 — EY guide | https://www.ey.com/en_in/insights/cybersecurity/decoding-the-digital-personal-data-protection-act-2023 |
| DPDP — children's data / parental consent | https://ksandk.com/data-protection-and-data-privacy/child-data-protection-under-dpdp-act-parental-consent-rules/ |
| MeitY cloud empanelment — AWS | https://aws.amazon.com/compliance/MeitY/ |
| Guidelines for Procurement of Cloud Services | https://mcrhrdi.gov.in/cio2022/presentations/law/Guidelines_Procurement_Cloud%20Services_v2.2.pdf |
| **SEBI IPO allotment — computerised lottery** | https://anandrathi.com/ar-finshala/ipo/sebi-ipo-application-guidelines |
| IPO oversubscription — draw of lots | https://www.chittorgarh.com/faq_pg/in-an-oversubscribed-ipo-how-does-a-retail-investor-get-shares-allotted/6072/ |
