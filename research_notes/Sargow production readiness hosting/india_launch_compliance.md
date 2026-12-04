# India launch compliance and business risks for an edtech super-app (Sargow), as of Dec 2026

Scope note: about 16 tool calls; mostly secondary sources. Anything not cited is listed under Gaps or marked "unverified background" in Inferences. Not legal advice; the founder needs a lawyer and CA sign-off on items flagged below.

## 1. DPDP Act 2023 and DPDP Rules 2025 (children, consent, breach, retention, grievance, transfers)

### Takeaway
The DPDP Rules were notified on 13 Nov 2025. The core obligations (consent notices, children's data, retention/erasure, security, breach, grievance) start 18 months later, around 12-13 May 2027, so a Dec 2026 launch lands about 5 months before enforcement. Build to the final standard now: verifiable parental consent for under-18s, and no tracking, behavioural monitoring or targeted ads for children. Sources disagree on details, so verify against the Gazette text.

### Cited Findings
- Rules notified in the Gazette on 13 Nov 2025; draft was published 3 Jan 2025 — [Bar & Bench](https://www.barandbench.com/news/centre-notifies-digital-personal-data-protection-rules-2025-how-different-are-they-from-the-draft-rules)
- Phase-in: Rules 1, 2, 17-21 in force on publication; Rule 4 (consent managers) on a date to be notified; Rules 3, 5-16, 22, 23 in force 18 months after publication — [SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)
- 18-month deadline quoted as 12 May 2027 or 13 May 2027 depending on the source; consent-manager rules at 12 months in some summaries — conflicting secondary sources noted by the search summary of [Legal500](https://www.legal500.com/intelligence/india/privacy/dpdp-act-compliance-mandate) and [India Briefing](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html)
- Verifiable parental consent is needed for anyone under 18, using reliable identity details or DigiLocker-verified credentials; exemptions exist for certain classes (healthcare, safety, education-related processing) and are narrow — [India Briefing](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html); [SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/) (Rule 12 and the Fourth Schedule hold the exemptions; the page does not list their detail)
- Section 9(3) bars tracking, behavioural monitoring and targeted advertising directed at children, regardless of consent; commentators say purely contextual (non-tracking) ads may be permissible but this is unsettled — [CyberPeace](https://cyberpeace.org/resources/blogs/prohibition-of-behavioral-tracking-and-targeted-advertising-for-children-under-the-dpdp-act-2023); [CUTS](https://cuts-ccier.org/?p=28929)
- Penalty ceiling for breach of children's obligations is Rs 200 crore; general ceiling up to Rs 250 crore for failing security safeguards — [Chambers/search summary](https://chambers.com/articles/schools-coaching-centres-platforms-processing-children-s-data-are-you-compliant); [India Briefing](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html)
- Breach: initial intimation to the Data Protection Board without delay, detailed report within 72 hours (extendable if permitted); affected users notified without delay — [India Briefing](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html)
- Retention: erase data when purpose is served unless law requires retention; 48 hours' notice before erasure; logs retained at least one year — [SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)
- India Briefing says data cannot be kept beyond one year of inactivity; this conflicts in scope with the SCC summary and likely refers to a narrower class of large fiduciaries — [India Briefing](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html)
- Cross-border transfers are allowed subject to conditions the Central Government may prescribe (Rule 15); Significant Data Fiduciaries (Rule 13) face DPIAs, annual audits, algorithm checks and possible localisation of specified data — [SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)
- Grievance redressal: Rule 14 requires resolution "within a reasonable period"; no specific day count found — [SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)
- Data Protection Board is established immediately — [India Briefing](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html)
- Practical privacy-review scope for child-facing apps includes SDKs, cookies, pixels, ad tech and crash reporting — [Chambers](https://chambers.com/articles/schools-coaching-centres-platforms-processing-children-s-data-are-you-compliant)

### Inferences
- Treat all learners under 18 as children for consent, leaderboards (nickname only), and analytics: no behavioural ad SDKs, no ad IDs, no third-party trackers (Firebase Analytics/Crashlytics need a legal read).
- Pre-launch checklist: age gate, parental-consent flow with verifiable proof (DigiLocker/OTP-to-parent plus ID or token), consent notices in English and Malayalam, deletion/inactivity erasure job with 48-hour notice, 1-year log retention, breach runbook with a 72-hour detailed report, named grievance contact in the app and website.
- The education exemption probably covers an "educational institution", not necessarily a commercial app; do not assume Sargow falls inside it.
- Retention policy needs a conflict check: erasure on purpose-end versus the 1-year log floor, and financial records kept for tax law.

### Gaps
- Exact text of Rule 10, Rule 12 and the Fourth Schedule (which classes are exempt, and from what). Fetch the Gazette PDF on meity.gov.in.
- Whether MeitY has compressed or changed the 18-month phase-in since Nov 2025. Not verified as of Dec 2026.
- Data localisation: no categories specified yet in the sources found.
- Grievance Officer: the DPDP Rules require published contact details of a person who answers questions (DPO for SDFs); not confirmed in sources found.

## 2. IT Act intermediary rules, content moderation and live classes/marketplace

### Takeaway
Not researched with sources in this pass.

### Cited Findings
- None.

### Inferences
- Unverified background: user-generated content (comments, tutor profiles, live-class chat) would make Sargow an "intermediary" under the IT Act 2000 and IT (Intermediary Guidelines and Digital Media Ethics Code) Rules 2021, needing published terms, a grievance officer with contact details, takedown process, and a monthly complaint report only for significant social media intermediaries. Confirm with counsel.

### Gaps
- Needs a source: current IT Rules text and any 2025-2026 amendments, plus the Kerala-specific rules on tutor background checks for minors (none found).

## 3. Google Play requirements

### Takeaway
New personal accounts must run a closed test with 12 testers for 14 days before production. Target API 36 is required for new apps and updates from 31 Aug 2026, and the Families policy applies if children are a target audience.

### Cited Findings
- Personal accounts created after 13 Nov 2023 need a closed test with at least 12 testers opted in continuously for 14 days; production access review usually takes 7 days or less; internal testing has no requirement — [Google Play Console Help](https://support.google.com/googleplay/android-developer/answer/14151465)
- Organization accounts are widely reported as exempt; this is from secondary sources, not Google's page — [Choicely](https://www.choicely.com/blog/google-play-12-tester-rule); [DEV](https://dev.to/tizoc_araujo_3cd9fb67191f/google-play-personal-account-vs-organization-account-does-the-12-tester-rule-apply-to-you-242n)
- Community reports say a tester leaving resets the 14-day clock and "insufficient engagement" rejections exist; treat as unconfirmed — [DEV](https://dev.to/tizoc_araujo_3cd9fb67191f/google-play-closed-testing-rejected-for-insufficient-engagement-what-that-actually-means-in-2026-ion)
- From 31 Aug 2026 new apps and updates must target Android 16 (API 36); existing apps need API 35 to stay visible to new users on newer devices; extension available until 1 Nov 2026 (now passed) — [Google Play Console Help](https://support.google.com/googleplay/android-developer/answer/11926878); [Android Developers](https://developer.android.com/google/play/requirements/target-sdk)
- Families policy applies if children are among target audiences; child-only apps may use only Families self-certified ads SDKs; mixed-audience apps need a neutral age screen; SDKs must be approved for child-directed use; target audience, Data safety and IARC answers must be accurate; Families badge set in Data safety "Security practices" — [Google Families policy](https://support.google.com/googleplay/android-developer/answer/9893335)
- Self-certified ads SDK program may not be accepting new applicants; child-directed treatment must disable personalized ads and remarketing — [Families Self-Certified Ads SDK Policy](https://support.google.com/googleplay/android-developer/answer/12918983)

### Inferences
- The cheapest path for a company: register an Organization account (needs a D-U-N-S number, which takes time) to avoid the 12-tester rule. If using a personal account, start the closed test 3-4 weeks before the target launch.
- Ship with no ad SDK at all. That removes the largest Families risk. Audit every SDK (FCM, Razorpay, Firebase Analytics, Crashlytics, video player) against Families rules.
- Flutter target SDK must be set to 36 in `android/app/build.gradle`.

### Gaps
- Account/identity verification and "Android developer verification" requirements (Google lists these as separate help pages; contents not fetched).
- Whether Sargow should declare children as a target audience (changes Families scope). Needs a decision plus legal read.

## 4. Apple App Store

### Takeaway
Not researched. Flutter app, Android-first in Kerala; iOS is optional at launch.

### Cited Findings
- None.

### Inferences
- Unverified background: Apple's Kids Category rules and 5.1.4 on children's data would apply; paid digital content needs in-app purchase unless an exemption applies; developer program costs about USD 99 per year.

### Gaps
- Entire Apple section needs sources if iOS is in scope.

## 5. Razorpay onboarding, KYC and edtech restrictions; marketplace payouts

### Takeaway
No Razorpay page found that lists edtech as prohibited. KYC varies by business type, and education businesses may need an affiliation or regulatory document. Confirm category approval with Razorpay support before building around Route.

### Cited Findings
- Razorpay's KYC document list has an education category asking for a regulator/board affiliation certificate (UGC, CBSE, ICSE, AICTE) for universities and schools; societies and trusts appear as separate types — [Razorpay KYC docs](https://razorpay.com/docs/payments/business-types-kyc-documents?preferred-country=IN)
- Activation: Digilocker plus Video KYC, or faster with an existing CKYC record; newer rules need 2 business documents and a UBO declaration; no fixed review time — [Razorpay activation support](https://razorpay.com/docs/payments/account-activation-support?preferred-country=IN)
- A Razorpay activation page mentions an OSP/ITES certificate requirement for categories like tele-education; applicability to Sargow is unclear — [Razorpay activation support](https://razorpay.com/docs/payments/account-activation-support?preferred-country=IN)
- Section 194-O: the e-commerce operator deducts TDS on payments to resident participants; a pure payment gateway is generally not the deductor, but whether your platform is the operator needs a tax adviser. Rate shown as 0.1% in recent sources and 1% in older ones (rate was cut to 0.1% from 1 Oct 2024 per background knowledge, unverified here) — [Razorpay 194-O guide](https://razorpay.com/learn/business-banking/section-194o-tds-for-e-commerce-businesses/); [Income Tax Dept](https://www.incometaxindia.gov.in/w/section-194-o); [Deloitte CBDT guidance](https://www2.deloitte.com/content/dam/Deloitte/in/Documents/tax/in-tax-gbt-guidelines-issued-for-TDS-on-payment-noexp.pdf)
- Platform/network fees form part of the "gross amount" for 194-O under CBDT guidance — [Deloitte](https://www2.deloitte.com/content/dam/Deloitte/in/Documents/tax/in-tax-gbt-guidelines-issued-for-TDS-on-payment-noexp.pdf)
- GST TCS on e-commerce operators is a separate collection under GST — [Razorpay 194-O guide](https://razorpay.com/learn/business-banking/section-194o-tds-for-e-commerce-businesses/)

### Inferences
- Tutors on the marketplace make Sargow an "e-commerce operator" for 194-O purposes. Expect to deduct TDS on tutor payouts, collect PAN, and file quarterly TDS returns (needs TAN). Unverified: individual and small-seller thresholds under 194-O (Rs 5 lakh gross per year for individual/HUF with PAN) need CA confirmation.
- Whether GST TCS applies to a services marketplace depends on whether the operator "supplies" the service (Section 9(5) CGST). Needs a CA.
- Route needs a separate approval from Razorpay and linked-account KYC for each tutor; ask early.

### Gaps
- Razorpay's own prohibited/restricted business list page (not found); Route onboarding docs; Route fees; refund and settlement-hold behavior.
- Current 194-O rate and thresholds from the primary source.

## 6. GST on subscriptions and app-store refunds / in-app purchase rules

### Takeaway
Private coaching and edtech subscriptions are generally taxed at 18% GST; the education exemption covers recognised institutions only. Register for GST as soon as you collect fees (turnover threshold for services is Rs 20 lakh, Rs 10 lakh in some states; Kerala is not a special-category state; unverified).

### Cited Findings
- Commercial coaching and edtech subscriptions taxable at 18%; exemption limited to educational institutions (pre-school to higher secondary) — [GST Council flyer](https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/GST_Education_Services.pdf); [Masters India](https://www.mastersindia.co/blog/gst-online-courses/)
- Pre-recorded courses and automated learning platforms may count as OIDAR; one AAR ruling (Rajasthan) held teacher-led online coaching is not OIDAR; not binding nationally and unverified — [Masters India](https://www.mastersindia.co/gst/gst-online-courses); [Disytax](https://disytax.com/?p=24958)
- Foreign OIDAR suppliers lost the GST exemption from 1 Oct 2023 — [Business Standard](https://www.business-standard.com/companies/news/google-facebook-x-edtech-cos-likely-to-pay-up-to-18-igst-from-october-1-123092800308_1.html)
- India user-choice billing: if a user pays through alternative billing, the Google service fee is reduced by 4 percentage points; Google Play billing fee unchanged; India-specific 2026 changes not found — [Google Play help](https://support.google.com/googleplay/android-developer/answer/13306652); [Google India blog](https://blog.google/intl/en-in/products/platforms/sustaining-google-play-as-a-valuable-partner-to-indias-app-ecosystem/)
- Google's 2026 expanded billing fee changes list only US, EEA and UK — [Android Developers Blog](https://android-developers.googleblog.com/2026/06/play-expanded-billing.html)

### Inferences
- Unverified background: Google Play policy requires Play Billing for digital goods and subscriptions sold in the app unless an exemption or user-choice program applies. Using Razorpay inside the Android app for course subscriptions could breach policy and risk app removal. The India user-choice billing program lets you offer Razorpay alongside Play Billing. Needs a policy check before launch; a web-only checkout is the safer route.
- Refund policy must be shown in-app and on the website; Play refunds for Play Billing purchases follow Google's rules, Razorpay refunds are yours to handle.
- Live one-to-one classes and tutor marketplace may have different GST treatment from content subscriptions; ask the CA.

### Gaps
- Primary-source GST rate notification text; GST registration threshold; SAC codes for coaching and OIDAR.
- Consumer Protection (E-Commerce) Rules 2020 and the CCPA coaching guidelines (2024) obligations on refunds and misleading claims. Not researched.

## 7. SMS OTP: TRAI DLT and cheaper alternatives

### Takeaway
DLT registration (entity, header, templates) is mandatory for any SMS OTP in India, takes days to weeks, and costs about Rs 5,900 on the first platform per one source. Firebase phone auth is billed per SMS on Blaze at about USD 0.06-0.07 in India after 10 free per day.

### Cited Findings
- DLT needs entity registration, header (sender ID) registration and template registration; typical approvals 3-7 days for the entity and 1-3 days for headers and templates — [Exotel DLT guide](https://developer.exotel.com/docs/sms-support/dlt-registration); [Plivo](https://www.plivo.com/docs/sms/concepts/dlt-registration-process)
- Fee: Infobip says one-time Rs 5,900 on the first platform, free on others; other sources say free on some portals or Rs 5,000 + GST; conflicting — [Infobip](https://www.infobip.com/docs/essentials/asia-registration/dlt-registration); [SMSGatewayHub](https://smsgatewayhub.freshdesk.com/support/solutions/articles/3000100336-entity-registration-under-new-regulation-of-trai-dlt-in-india)
- Domestic providers including MSG91 about Rs 0.17-0.25 per OTP (secondary, vendor-influenced) — [ProductGrowth.in](https://productgrowth.in/insights/consumer/sms-dlt-registration-india/)
- Firebase/Identity Platform phone auth: India about USD 0.06-0.07 per SMS, first 10 SMS per day unbilled, requires Blaze plan; snapshots disagree — [Google Cloud Identity Platform pricing](https://cloud.google.com/identity-platform/pricing); [Firebase pricing](https://firebase.google.com/pricing)
- Firebase Phone Number Verification is a separate product in private preview, free during preview — [Firebase docs](https://firebase.google.com/docs/phone-number-verification/pricing)

### Inferences
- Firebase at about USD 0.07 (roughly Rs 6) per OTP is far more expensive than DLT SMS at about Rs 0.2, so use MSG91 or similar once DLT is done, with Firebase only as a fallback.
- Start DLT registration now; the principal-entity registration needs company documents and can slip.
- Add per-number and per-IP throttles (SMS pumping/toll fraud). The API already throttles; also cap OTP resends.

### Gaps
- WhatsApp OTP cost and approval (Meta authentication templates) not researched; email OTP/magic links as free fallback not researched.
- Email deliverability (SPF, DKIM, DMARC, Gmail/Yahoo bulk sender rules): not researched. Unverified background: required for Gmail bulk senders; use SES/Postmark/Resend with a dedicated subdomain.

## 8. Content copyright: PYQs, Kerala PSC, SSLC syllabus

### Takeaway
Copyright can subsist in question papers and ownership is contested; republishing past papers with answers for money has been treated as infringement in some cases. No Kerala-specific policy found, so get written permission or use papers the issuing body publishes with reuse terms.

### Cited Findings
- Courts have addressed whether board question papers are original literary works and who owns them (setter versus board); printing "copyright reserved" alone was held insufficient — [SpicyIP](https://spicyip.com/2016/11/copyrightability-and-fair-use-of-examination-question-papers.html); [Casemine](https://www.casemine.com/in/column/copyright-in-examination-question-papers-in-india/view)
- A dispute concerned an exclusive licensee of CBSE for past papers; publishing answer books using papers with copyright was said to be infringement — [Indian Kanoon](https://future.indiankanoon.org/doc/97547022)
- Informal legal Q&A: selling past papers commercially without permission risks civil action and is not clearly fair use — [LawRato](https://lawrato.com/copyright-patent-trademark-legal-advice/is-it-legal-to-sell-previous-year-question-papers-online-78029)
- Information-commission orders have pushed some bodies to publish papers online — [Legally India](https://www.legallyindia.com/grads-bar-exam/cic-orders-bci-to-publish-all-past-all-india-bar-exam-aibe-question-papers-online-20150323-5730)

### Inferences
- Unverified background: Kerala State textbooks (SCERT) are government-copyrighted; syllabus itself (facts/topic lists) is generally not protectable, but verbatim textbook text and images are. Write original notes and original questions "in the style of" PYQs; if PYQs are reused, link to the official source or seek a written licence from KPSC/Pareeksha Bhavan/SCERT.
- Keep a takedown process and an original-content policy; tag the provenance of every question in the question bank.

### Gaps
- Kerala PSC, SCERT and Kerala Pareeksha Bhavan reuse policies; no source found. Ask each body in writing (also an RTI option).
- Fair-dealing for education under Section 52 Copyright Act applies to teaching and not to commercial republication; not sourced.

## 9. Trademark check for "Sargow"

### Takeaway
No registration status for "Sargow" could be established from search; this requires a direct search on IP India's portal and a phonetic check.

### Cited Findings
- IP India public search (tmrsearch.ipindia.gov.in) allows wordmark, phonetic, Vienna code and application number searches — [IP India public search](https://tmrsearch.ipindia.gov.in/tmrpublicsearch/); [Intepat](https://www.intepat.com/blog/trademark/conduct-trademark-public-search-india/)
- No hit about "Sargow" found in web search (absence of web results is weak evidence).

### Inferences
- Run wordmark plus phonetic searches in classes 41 (education), 9 (apps) and 42 (SaaS), 35 and 38; also search "Sargam", "Sargo", "Saragow" variants. File an application in classes 9, 41 and 42 (government fee for startups/individuals about Rs 4,500 per class; unverified).
- Check the .in/.com domain, Play Store and App Store names, and Instagram/YouTube handles for conflicts.

### Gaps
- Actual search result for Sargow in the registry; I could not run it (portal needs interactive CAPTCHA).

## 10. Go-to-market and unit-economics benchmarks (India edtech)

### Takeaway
No single authoritative benchmark exists; consultancy blogs give wide ranges. Use them only as sanity bands: free-to-paid about 2-8%, test-prep ARPU higher than K-12, CAC highly variable.

### Cited Findings
- Free-to-paid conversion: 2-5% (upGrowth); 3-8% within 30 days for K-12 supplementary and 5-12% for test prep (vmobify); KuKu FM (not edtech) reports 11% — [upGrowth](https://upgrowth.in/edtech-gtm-economics-pricing-reset-2026/); [vmobify](https://vmobify.com/blog/edtech-app-marketing); [GrowthX](https://growthx.club/blog/kukufm-business-model)
- CAC: about Rs 1,500 for referral/community-led to Rs 4,000 for paid performance (upGrowth); CPI Rs 80-200 for test prep (vmobify) — same sources
- ARPU: Rs 1,500-8,000 per month for test prep (vmobify); Rs 800-1,200 per year for Testbook (secondary analysis); USD 164 average revenue per paid learner in 2025 (Ken Research) — [vmobify](https://vmobify.com/blog/edtech-app-marketing); [Testbook analysis](https://deepaksood619.github.io/education/competitors/testbook-analysis); [Ken Research](https://www.kenresearch.com/india-ai-powered-learning-platforms-market)
- RedSeer (older, 2018): 6-8 months typical lag for free users to convert — [YourStory](https://yourstory.com/2018/02/redseer-edtech-report)
- Vmobify argues segment variance of 5-10x in CPI, ARPU and conversion — [vmobify](https://vmobify.com/blog/edtech-app-marketing)

### Inferences
- Sanity check: at 3% conversion and Rs 1,000 per year ARPU for a Kerala-priced plan, a payer is worth Rs 1,000 per year; to keep CAC per payer under Rs 1,000-2,000, cost per install needs to be about Rs 30-60 at 3% conversion. That is below paid CPI ranges quoted, so organic, school/teacher-led and referral channels in Kerala matter more than paid ads.
- Ads cannot be used for children's data, which limits remarketing; lean on parents, teachers, WhatsApp communities.
- These figures are all low-confidence and vendor blog-based; treat as ranges only.

### Gaps
- No credible Kerala-specific or Malayalam-medium benchmark; no recent audited public-company data (e.g., PhysicsWallah, Testbook) retrieved.

## Open items for founder (ordered by lead time)
1. Razorpay category approval and Route eligibility (confirm in writing).
2. DLT entity, header and templates (days to weeks).
3. Google Play account type and closed-test or D-U-N-S timeline.
4. Trademark search and filing.
5. CA input on GST registration, 194-O/TCS, and Play Billing versus Razorpay.
6. Written permission or an original-content policy for PYQs and Kerala textbooks.
7. Verify DPDP phase-in dates and Rule 10/12 text against the Gazette; confirm no change since Nov 2025.
