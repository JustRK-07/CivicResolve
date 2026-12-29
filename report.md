# CivicResolve | Competitor research and HackFusion 4.0 strategy

**29 December 2026 · Nanded, Maharashtra · Product and engineering review at commit `4c6edaa`**

**Recommendation.** Let a judge report a water supply problem in Marathi, follow the same incident from another device, and challenge a proposed resolution. On the officer screen, show exactly which rule permitted the next action, which evidence supported it and what happened when the receiving system failed. Then let the judge change the facts and see the decision change.

The most compelling question for the team to answer is **“Can the district show what happened to every complaint, even when reports overlap, a device goes offline or someone disputes a repair?”**

[Judging priorities](#1-what-the-judges-are-scoring) · [26 comparators](#2-competitor-directory) · [Current gaps](#3-what-civicresolve-can-prove-today) · [New capabilities](#4-what-to-build-next) · [Integrations](#5-how-web-mobile-desktop-and-departments-connect) · [Build plan](#6-build-order-and-release-tests) · [Demo script](#7-a-four-minute-demonstration) · [Evidence](#8-evidence-and-limits)

## 1. What the judges are scoring

The [official HackFusion problem statement](https://www.hackfusion.in/problem-statement) publishes the scoring weights, six required capabilities, safety rules and submission checklist. The weights below come from its **Rubric** section. The suggested evidence and priorities are our recommendations. No rank or point uplift can be predicted from them.

| Official weight | Evaluation area | What to put on screen |
|---:|---|---|
| 20% | Understanding the local problem | A resident cannot tell whether “water clog” means a blocked drain, standing rainwater or interrupted water supply. Ask one clear question before choosing a department. |
| 20% | Technical quality and working agents | Follow one operation from a confirmed draft through retrieval, policy, assignment and an acknowledged mock work order. Retry it. Count the work orders. |
| 15% | Innovation and appropriate AI | Compare two near-identical reports with different outcomes. Show the decisive fact, uncertainty and officer override. |
| 15% | Feasibility and integration | Open a phone link, use an officer browser, disconnect a mock receiver and recover without duplicate work. |
| 10% | Security, privacy and responsible AI | A protected report reaches a scoped reviewer. Public lookup and unrelated staff access fail. |
| 10% | Accessibility and inclusion | Take live Marathi speech, allow a correction in Hindi and read the final draft aloud. Keep typing available. |
| 10% | Observability, traceability and demo | Open a sanitized trace for the run, including evidence IDs, rule version, timing, action receipt and failure path. |

**First investment.** The two 20% categories reward local understanding and working decisions. Spend the first build cycle making one difficult case understandable and reproducible. Add another messaging provider once the end-to-end path survives failures.

**Submission gates from the [official brief](https://www.hackfusion.in/problem-statement).** Prepare a documented GitHub repository, publicly accessible trace evidence and a **2–5 minute** video showing an eligible routine resolution, a sensitive case held for a person, and duplicate handling or escalation. Expect unseen scenarios. Use synthetic destinations only. The brief permits simulated notifications and mock workflows. It also expects a citizen dispute to reopen the case. Never let AI reject a grievance, assign legal fault or close a sensitive case. Record each AI action under the required `AI_SYSTEM` actor with model, confidence, timestamp and a concise policy rationale. Show observable decisions and supporting evidence while keeping private reasoning and personal data out of shared logs.

## 2. Competitor directory

This review covers **18 Indian and 8 international systems**, including portals, mobile applications, government programs and enterprise alternatives. Some compete at intake, others in back-office operations. Related deployments can share technology. The count describes examples, not independent vendors or market share. Each product name links to evidence. The last column is a design recommendation for CivicResolve.

### Nanded and Maharashtra

| # | Service and channel | Documented capability | Opportunity for CivicResolve |
|---|---|---|---|
| 1 | [Nanded Waghala Municipal Corporation](https://www.nwcmc.gov.in/web/citizen/grievance/login.php) · web | Municipal complaint registration and a mobile-number login. | Explain whether the issue belongs to the municipal corporation, district or a utility before collecting details. |
| 2 | [Aaple Sarkar](https://grievances.maharashtra.gov.in/en/) · state portal, [Nanded district entry](https://nanded.gov.in/en/service/aaple-sarkar-grievance-redressal/) | District and state-level routes, [tracking and feedback](https://grievances.maharashtra.gov.in/en/faqs). | Give residents a Marathi handoff note with the selected route, reason and editable facts. Keep the official reference separate. |
| 3 | [PMC CARE](https://play.google.com/store/apps/details?id=in.gov.pmc.pmccare) · Pune app | Combines municipal engagement and grievances. | Let people move from an area notice straight to “I am affected” or “This is a different problem.” |
| 4 | [PMC Road Mitra](https://play.google.com/store/apps/details?id=com.nyatitechnologies.pmcroadmitra) · Pune app | Dedicated pothole submission and tracking. | Offer a short guided form for each asset type, with an optional landmark and a safe alternative to taking a photo. |
| 5 | [MyBMC](https://health.mcgm.gov.in/en/mybmc) · Mumbai web, assistant and helpline | The portal points residents to complaint registration, the AssistBot and a central helpline. | Give a call-centre operator a consented way to continue an existing draft without asking the resident to repeat it. |
| 6 | [Mahavitaran](https://www.mahadiscom.in/msedcl_mobile_app/) · utility app | Power-failure and billing complaint tracking, service ratings and call-centre access. | Distinguish streetlights from household supply. Send only the necessary details to the appropriate service channel. |

### Indian grievance platforms and adjacent services

| # | Service and channel | Documented capability | Opportunity for CivicResolve |
|---|---|---|---|
| 7 | [CPGRAMS](https://pgportal.gov.in/Home/) · national portal and voice | Feedback and appeals, [Samadhan Didi voice interface](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2266985&lang=1&reg=3) and [semantic analysis of repeat grievances](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2298140&lang=1&reg=1). | Demonstrate that correcting a misunderstood phrase changes the route and leaves a visible record of the change. |
| 8 | [Swachhata](https://play.google.com/store/apps/details?id=com.ichangemycity.swachhbharat) · citizen and engineer apps | Photo-based sanitation reporting, resolution images and reopening by the citizen. | Ask whether the service actually returned. Link a failed repair to the next inspection and measure recurrence. |
| 9 | [DIGIT PGR](https://docs.digit.org/local-governance/v2.8/products/modules/public-grievances-and-redressal/pgr-functional-specifications) · municipal software | Staff workflows, status notifications and timed escalation for unresolved grievances. | Demonstrate an adapter and a warning that arrives early enough for a named officer to act. |
| 10 | [I Change My City](https://www.janaagraha.org/i-change-my-city/) · civic participation website | A community channel for complaint resolution and collective action. | Give neighbours a way to corroborate a problem while keeping private case conversations separate. |
| 11 | [Prajavani](https://www.cgg.gov.in/it_project/prajavani-praja-bhavan-effective-grievance-redressal-system-2/) · Telangana assisted intake | Operators capture manually received grievances and route them to district or department leadership. | Provide a kiosk with staff attribution, citizen read-back and a printed receipt. |
| 12 | [SHIGRA](https://ddnews.gov.in/en/andhra-cm-launches-ai-powered-platform-for-faster-accountable-governance/) · Andhra Pradesh, reported launch | DD News describes voice, text and document inputs converted into officer tasks with deadlines and dashboards. | Track dependencies across departments and give residents a way to challenge a task marked complete. |
| 13 | [Punjab e-Nigam](https://e-nigam.punjab.gov.in/) · web and help desk | Lists WhatsApp complaint intake, helpline, email and grievance links. | Make retries across channels safe. Show pending, accepted and failed delivery separately. |
| 14 | [Madhya Pradesh CM Helpline](https://www.cmhelpline.mp.gov.in/cmhlwhatsapp.aspx) · WhatsApp | QR access to a chatbot and satisfaction or dissatisfaction feedback. | Allow basic status by chat while requiring a verified session for a binding dispute. |
| 15 | [Jansunwai–Samadhan](https://samadhan.gov.in/SendReminder) · Uttar Pradesh web | A reminder form linked to the complaint number and mobile number. | Offer a dated escalation record with the promised next update, so citizens can see whether a reminder helped. |
| 16 | [SUJOG](https://sujog.odisha.gov.in/Deshboard/images/SUJOG_FAQ%20Document.pdf#page=10) · Odisha municipal portal | Describes urban services in scope and matters outside the platform’s remit. | Explain uncertain jurisdiction and route to staff for review. Preserve the draft during transfer. |
| 17 | [Namma Bengaluru / Sahaaya 2.0](https://play.google.com/store/apps/details?id=com.nammabengaluruNew.org) · app | Registration and tracking across multiple departments. | Show the current owner, previous owner, reason for transfer and elapsed time on a single timeline. |
| 18 | [RailMadad](https://railmadad.indianrailways.gov.in/madad/final/home.jsp) · rail-specific portal | Complaint tracking and [journey-specific intake](https://railmadad.indianrailways.gov.in/madad/final/ComplaintOnTrain.jsp). | Use context such as a bus stop code or water point to reduce typing and avoid ambiguous locations. |

### International platforms and operational alternatives

| # | Service and channel | Documented capability | Opportunity for CivicResolve |
|---|---|---|---|
| 19 | [OneService](https://www.oneservice.gov.sg/oneservice/oneservice-app-and-chatbot/) · Singapore | App, [WhatsApp and Telegram](https://www.oneservice.gov.sg/oschatbot-faqs/), photo plus description and a multilingual voice trial. | Let a resident continue in another language or on another device with the confirmed facts intact. |
| 20 | [FixMyStreet](https://code.fixmystreet.com/The-FixMyStreet-Platform-DIY-Guide-v1.1.pdf#page=21) · web and municipal integrations | Location-based routing to the responsible authority, public updates and Open311 compatibility. | Show a service boundary and uncertainty before routing. Provide private reporting for protected issues. |
| 21 | [SeeClickFix 311 CRM](https://albanyny.gov/2443/See-Click-Fix) · municipal platform | [Location-based duplicate alerts](https://dublin.ca.gov/2314/Fix-It---Dublin) and following report progress. | Demonstrate a false match, staff correction and two preserved histories. Keep priority robust to popularity. |
| 22 | [NYC311](https://portal.311.nyc.gov/check-status/) · web | Request lookup plus recent requests by location, time or topic. | Provide coarse, time-limited area summaries with visible freshness and suppression rules. |
| 23 | [Boston 311](https://www.boston.gov/cv/departments/boston-311) · phone, app and web | Residents can call, submit online or use the app for photo reports. | Give the same read-back, tracking and escalation options to residents without smartphones. |
| 24 | [Love Clean Streets in Lancashire](https://lovecleanstreets.lancashire.gov.uk/help) · app | Residents submit and review local issues and receive council updates. | Let an inspector record an offline revisit and sync once without duplicating the work order. |
| 25 | [SF311](https://media.api.sf.gov/documents/121124_Communications.pdf#page=7) · San Francisco app | Service selection, description, location and photo capture. | Offer a short structured path beside chat. Test which path needs fewer corrections for each issue. |
| 26 | [ServiceNow Public Sector Digital Services](https://www.servicenow.com/docs/r/government-industry/psds-integration-fsm.html) · enterprise | A government case can link to field work orders and appointments. | Let the municipality retain its work system. Reconcile its work-order status against citizen confirmation. |

**What the comparison changes.** Voice already exists in CPGRAMS and OneService. SeeClickFix documents duplicate suggestions. Swachhata documents reopening, and DIGIT documents escalation. SHIGRA is a close comparison for turning unstructured instructions into assigned work. A defensible CivicResolve pitch combines **separate citizen rights, explainable decisions, recoverable delivery and evidence of restored service** in one reproducible district workflow. The public sources establish precedent for individual features. They do not establish that a competitor lacks the combined workflow.

## 3. What CivicResolve can prove today

This is a repository assessment. “Present” means supported by code or recorded project evidence. It does not certify a production deployment.

| Area | Present in this project | Gap to close before judging |
|---|---|---|
| Intake | [Chat and smart drafts](README.md#walkthrough) support Marathi, Hindi, English, configurable speech, suggested answers, masking and confirmation. | Test ambiguous colloquial speech. OCR reads text. It does not establish what a photographed road defect is. |
| Policy | [The policy function](services/api/app/domain.py) routes sensitive, hidden or risky cases to restricted handling and checks confidence, urgency and impact. [The graph](services/api/app/graph.py) can hold a case when a required check fails. | Show the exact rule, active policy version and missing input on screen. Demonstrate safe handling when a model is unavailable. |
| Retrieval | [Local E5 and lexical evaluation](docs/benchmarks.md) and a [retrieval implementation](services/api/app/retrieval.py) exist. | Make the active retrieval mode, top matches and limitations visible. A fresh clone lacks private artifacts. Rehearse with the actual judging build. |
| Grouping | [Public participation](services/api/app/participation.py) supports following an existing issue. [The recorded staff flow](docs/monitoring.md) preserves two filed references when an officer approves a link. | Label the actions **Follow existing issue** and **File my own report**. Following creates a support relationship and returns the existing reference. Demonstrate the second path for the unique-reference requirement. |
| Deadline risk | [The scheduler](services/api/app/actions.py) records approaching and missed deadlines. The [area radar](README.md#walkthrough) ranks pressure. | A four-hour rule is a warning. [The graph](services/api/app/graph.py) leaves the probability empty. Add history-based evidence and a supervisor intervention log. |
| Officer workspace | [The queue](services/api/app/api.py) combines analysis, priority, evidence, actions and duplicate status. | [Current sentiment logic](services/api/app/graph.py) uses an exclamation mark as a distress cue. Replace it with reviewable evidence or display “unknown”. Do not let punctuation determine priority. |
| Delivery | Browser and Electron use [SSE and replay](packages/contracts/index.ts). Mobile polls. [The recorded regression test](docs/test-results.md) clocked one live reply at 1.31 seconds. | In-app delivery works. [External messaging is simulated](services/api/app/thread.py). A local event alone does not prove receipt by another system. |
| Verification | [Public timeline, proof and community signals](services/api/app/participation.py), [disputes](services/api/app/actions.py), [audit traces and checkpoints](docs/monitoring.md) are present. | A photo or intact audit log cannot establish that water returned. Demonstrate a repair contradicted by the citizen and the subsequent action. |
| Devices | [Web, Electron, Expo, deep links and QR](docs/website.md) share one backend. [Offline storage](docs/offline.md) differs by client. | The default loopback address points to the scanning phone itself. Browser drafts are memory-only. Native exports passed, while physical-device sharing and installed-app links still need verification. |

### Three high-priority rehearsal findings

1. **Check the active dataset before the first demo.** [The starter Nanded generator](services/api/app/nanded_demo.py) sets automatic eligibility to false and builds empty history. [The policy](services/api/app/domain.py) permits only narrowly defined eligible operations such as `receipt` or `C028`, with additional conditions. A generic water complaint cannot demonstrate autonomous resolution. Use the [documented full-pack routing correction](docs/demo.md) or the [isolated routine receipt fixture](docs/monitoring.md). Keep separate environments. Never loosen the protected-case gate for a demo.
2. **Treat the existing public video as backup.** The [monitoring page](https://civicresolve-hackfusion.paddedbarracuda128.chatgpt.site/) and [2m 26s video](https://civicresolve-hackfusion.paddedbarracuda128.chatgpt.site/demo.mp4) responded to HTTP checks. [The recording notes](docs/monitoring.md) describe a captured replay. Bring a fresh sanitized trace from a new run and check it in a signed-out browser. Provide reviewers with structured decisions, inputs, evidence and outcomes. Keep raw prompts, audio, private reasoning and credentials out of the public view.
3. **Separate model metrics from operating rules.** The [project benchmark](docs/benchmarks.md) reports macro-F1 of 0.8217 on an 80-row holdout and 0.9166 on a 66-prompt multilingual diagnostic. These describe different tests. The experimental 0.84 acceptance threshold differs from the policy’s 0.90 confidence check. Never advertise either figure as the percentage of complaints correctly resolved.

### Original analysis of the supplied synthetic history

I counted rows in the local `Datasets/mock_grievance_history.csv`. Of 800 rows, 673 had both protection flags false. Of those, 435 had a nonempty resolution date. Grouping these 435 rows gives the following counts. Empty groups are excluded from the medians.

| Grouping | Groups observed | Median completed examples | Largest group | Groups with at least 20 |
|---|---:|---:|---:|---:|
| Category and taluka together | 260 | 1 | 5 | 0 |
| Category only | 25 | 18 | 23 | 9 |
| Department only | 16 | 22 | 60 | 12 |

**Product implication.** A taluka-specific percentage would rest on at most five completed examples per category. Show the number of observations and broaden the comparison when evidence is sparse. Even a category-wide estimate will often be too small. Never use future records for a historical replay. Completed-only counts omit 238 open cases and can understate long delays. [The existing diagnostic](ml/sla.py) acknowledges this bias. These data describe a synthetic exercise and cannot establish service quality in Nanded.

## 4. What to build next

The following features are proposals. The first four make a coherent demonstration together. The remainder are alternatives for a longer build.

### A. Ask the one question that changes the department

Use the actual ambiguity seen in the CivicResolve walkthrough, **“I have a problem related to water clog.”** The logged case appeared under Water quality. The intended category is uncertain. A location question alone cannot resolve that uncertainty.

- Ask in Marathi, “पाणी साचलं आहे, नाली तुंबली आहे, की नळाला पाणी येत नाही?” Include **Water quality**, **Something else** and **I’m unsure** options alongside those choices.
- Compare candidate services in the current master. Ask about the difference that affects routing. Do not preselect a category based on an ambiguous keyword.
- On the review screen, highlight changed fields and read the corrected draft aloud. One explicit confirmation files the report. Unresolved ambiguity goes to a human.
- **Proof for judges:** run the same opening sentence twice. Choose different answers. Show two valid routes or an explicit review when the catalogue lacks a suitable route. Count initial routing mistakes and corrections.

### B. Show why a decision changed

Extend the existing Decision Passport with a **read-only comparison**. On the left, show a completed synthetic run. On the right, change one approved test input such as missing location, department mismatch, low confidence or a restricted category.

| Judge changes | Expected response | Evidence visible |
|---|---|---|
| Switch an eligible routine category to a protected one | Restricted review, no public link | Policy flag, skipped external steps and scoped reviewer role |
| Remove a required field | Ask for the missing fact or hold for review | Field name, incomplete draft and zero dispatches |
| Simulate retrieval timeout | Safe manual handling | Failed check, duration, fallback reason and zero automated resolutions |
| Change taluka on an otherwise similar report | Re-evaluate jurisdiction and duplicate eligibility | Compared area and service, match decision and retained references |

Use the same policy function in an isolated preview with a fixed clock and synthetic inputs. Block writes, notifications and external calls. Label it **Simulation**. Show an actual action receipt separately. Never let this control change production rules or expose protected records.

### C. Prevent missed deadlines with evidence an officer can act on

Create a supervisor list titled **Needs attention today**. Each row shows remaining time, last staff action, open dependencies, next responsible person, history sample size and a recommended intervention.

1. Keep the deterministic deadline check as a fallback. Add a separate signal for repeated incidents using verified asset or service area, time window and category. Require review before linking.
2. For trial forecasts, use only information available at scoring time. Compare cases still open at the same elapsed age. A case already past its deadline has a known breach even if it is unresolved. Exclude or explicitly account for cases with unknown outcomes.
3. Start with department-level evidence when narrower groups lack support. A proposed minimum of 20 observations is an initial display guard, not proof of accuracy. Suppress numerical forecasts when evidence is insufficient. Show the fallback reason.
4. Backtest on later time periods against the existing four-hour rule and a simple historical baseline. Measure missed breaches, false alerts per officer, median warning lead time and calibration. Keep predictions advisory until validated.
5. Let a supervisor acknowledge an alert, assign help or request a new update. Preserve the original deadline and record whether intervention preceded the breach.

**Demo:** advance the clock in a synthetic test scenario. Show one alert, one acknowledgement, a named next step and the result. Explain separately which part came from the clock and which came from history.

### D. Prove work reached a department, even after failure

Add a local department simulator with its own durable work-order table and inbox. A queued event should have a visible chain of states, from **Queued** to **Sent** to **Acknowledged** or **Needs attention**.

- Deliver one allowed work order and record the receiver’s ID. Have the receiver save the next order and deliberately lose the acknowledgment. Retry with the same operation ID. The receiver should return its original work-order ID.
- Keep event delivery and complaint state distinct. Acknowledgment means the department received the task. Only verified completion and the appropriate citizen or reviewer action can settle the case.
- Show elapsed time, retry count, failure reason and the last acknowledgment. An officer can retry a failed delivery without resubmitting the complaint.

**Proof for judges:** two attempts, one receiver record, one reference and matching receipts on both sides. Mark the receiver **Mock department** throughout.

### E. Eight additional experiments

| Idea | Smallest useful implementation | How to demonstrate its value |
|---|---|---|
| 1. Reversible grouping | An officer can split a bad match with a reason. Preserve each report’s evidence, owner, deadline and history. | Group two reports of a burst pipe. Separate a nearby drain blockage. Verify that no private messages crossed cases. |
| 2. Service restoration check | After a configurable interval, ask “Is water still available?” Distinguish no answer from positive confirmation. | Record a failed follow-up and route it for inspection. Track repeat incidents per verified asset over 30 days. |
| 3. Multi-department repairs | Represent one incident with dependent tasks such as pipe repair, then road restoration. | Mark the pipe repaired. Show the road task still open, its owner and next deadline. |
| 4. Public asset QR | Label a synthetic pump or streetlight with an opaque asset ID. Scan to prefill the asset and area. Show the asset name for confirmation. | Compare taps and location corrections against typing. Keep this QR distinct from a case tracking QR. |
| 5. Offline inspector visit | Queue a checklist, evidence and an operation ID locally. Sync on reconnect and detect stale versions. | Put the device offline, record an inspection, then reconnect twice. Show one visit record. |
| 6. Fair access check | Compare response times by intake channel, language and broad geography. Suppress small groups. | Show a high-impact rural complaint remaining visible beside a popular low-severity report. Compare priority with and without supporter counts. |
| 7. Photo reuse warning | Flag identical previously uploaded evidence in the same authorized scope and show its source episode to a reviewer. | Submit an older completion image twice. Flag it for review without accusing the citizen or automatically rejecting the case. |
| 8. Transfer without starting over | Require a receiving officer to accept a transfer. Keep original filing time and show who owns it during handoff. | Simulate a refused transfer. The sender still owns the case and the citizen sees the next update time. |

## 5. How web, mobile, desktop and departments connect

**Use one case service and one event history.** The current [shared contracts](packages/contracts/index.ts), [API](docs/openapi.json), [database models](services/api/app/db.py) and [worker](services/api/app/actions.py) are the starting point. Keep policy decisions on the server. Give every channel a small adapter, a defined audience and explicit failure behavior.

```mermaid
flowchart TD
  A["Browser / PWA / kiosk"] --> D["Authenticated case API"]
  B["Expo / Electron"] --> D
  C["Opt-in messaging / assisted intake"] --> X["Channel adapter and consent checks"]
  X --> D
  D --> E["Confirmed draft, policy and scoped retrieval"]
  E --> F["Case, incident, audit and durable delivery queue"]
  F --> G["Officer and supervisor views"]
  F --> H["Worker and department adapter"]
  H --> I["Mock receiver or approved work system"]
  I --> J["Acknowledgment and reconciliation"]
  J --> D
  F --> K["Citizen event replay and opt-in notifications"]
  F --> L["Filtered public timeline"]
  L --> M["Share link and QR"]
```

The diagram combines existing components with proposed adapters. It is a target design. Public tracking has a narrower response than an authenticated case.

### Channel choices ranked by ease of demonstration

| Priority | Connection | Practical approach | Failure or privacy test |
|---|---|---|---|
| Now | Phone browser ↔ officer web ↔ Electron | Serve a synthetic-only environment at a reachable HTTPS origin. Configure `VITE_PUBLIC_SITE_URL` and `EXPO_PUBLIC_SITE_URL` before building. Use the existing `/app/?ref=CR-…&lang=mr` link. | Scan on a second device. Check public stages without sign-in, a denied private reference and no private thread in the response. Never expose the development database. |
| Now | CivicResolve ↔ mock department | Local HTTP receiver first. Optionally show its acknowledgments in an [n8n workflow](https://docs.n8n.io/). Keep synthetic addresses local. | Replay an event, interrupt delivery and acknowledge it late. One task survives. |
| Next | Installed app ↔ website | Configure verified [Android App Links and iOS Universal Links](https://docs.expo.dev/linking/overview/) on the same controlled domain. Retain the web route for guests. | Test app absent, cold start, warm start, invalid reference, expired session and a QR opened from a different phone. |
| Next | Browser ↔ installable web app | Add a [PWA manifest and service worker](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/What_is_a_progressive_web_app). Cache versioned public assets first. Separate any future private draft storage from the shell. | Reload offline. Show the last sync time, clearly distinguish queued from filed and never cache authenticated responses on a shared kiosk. |
| Next | Citizen browser ↔ phone draft | Let an authenticated user request a short-lived, single-use handoff bound to the account and draft version. Require sign-in and confirmation on the destination. | Reject reuse, wrong account or a stale version. A public tracking link must never authorize draft access. |
| Next | Backend ↔ mobile push | Add opt-in [Expo push notifications](https://docs.expo.dev/push-notifications/faq/) for background updates. Fetch the authorized details after opening. Keep in-app replay authoritative. | Revoke a device on logout, handle stale tokens, suppress lock-screen content and deduplicate a push arriving alongside SSE. |
| Pilot | WhatsApp, SMS and email | Begin with a local outbox preview. For a pilot, use an approved [WhatsApp Business integration](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/) or messaging gateway with opt-in, stop controls and language preferences. | No case text or reference in a protected-case alert. A shared phone number is insufficient proof of ownership. Handle duplicate callbacks and delayed replies. |
| Pilot | Voice, IVR and assisted booths | Offer phone keypad status, agent-assisted intake and optional [BHASHINI language services](https://bhashini.gov.in/bhashini-at-work) after testing against existing speech options. Read the draft back and ask for explicit consent. | Try background noise, slow speech, digits and Marathi place names. Allow correction by keypad, text or a human. Delete kiosk session data after use. |
| Pilot | Municipal service desk | Trial [Open311 GeoReport v2](https://github.com/open311/open311.github.io/blob/master/GeoReport/v2/index.md) against a simulator. Map eligible services, external references, location precision and public status. Evaluate a separate DIGIT adapter with an authorized partner. | Keep complex internal states locally. An external “closed” response starts verification. It cannot bypass a dispute or protected-case review. |
| Pilot | GIS and utility advisories | Import a versioned, approved boundary layer or use synthetic polygons. Join planned outages to the affected service and time range. | For a boundary conflict, ask the resident and hold for review. A planned outage cannot silently dismiss a separate complaint. |

**Immediate compatibility recommendation.** Make the browser the universal entry point. Keep native mobile for offline field work and camera access, Electron for supported desktop environments and the browser for visitors and kiosks. The site currently binds to loopback. Use an isolated HTTPS test deployment for a second device or demonstrate the same URL in another browser locally and disclose that limitation. The [public monitoring site](docs/monitoring.md) serves evidence, not the case API.

### Integration contract for a small team

- **Separate identifiers.** Each filed grievance gets its own `case_ref`. An `incident_id` connects related reports. A delivery gets its own `event_id` and the receiving service returns an `external_ticket_id`. A follow subscription does not constitute a new filing.
- **Minimum event.** Include schema version, event ID, permitted destination, action type, case version, episode, timestamp, correlation ID and the smallest role-appropriate payload. No raw chat export. Use an opaque partner reference where possible.
- **Reliability.** Commit the domain change and delivery intent together. Reuse the current outbox pattern. Use an idempotency key per destination, action and episode. Retry temporary failures with bounded backoff. Reconcile uncertain acknowledgments before reissuing work. Preserve out-of-order callbacks for review without reverting newer case state.
- **Identity and boundaries.** Bind each external connector to an approved destination and scope. Authenticate callbacks, reject replays, isolate secrets and record consent. Staff approval is required to widen sharing. For public tracking, reuse the server’s [restricted, hidden and sensitive checks](services/api/app/participation.py).
- **Compatibility.** Keep the existing HTTP API and add optional versioned fields. Run the same sample payload through web, Expo, Electron and a mock partner. Confirm that an older client can still read an updated case. Keep user-facing translations separate from stable event codes.
- **Government portals.** Published websites do not establish API access or permission to file. Until an agency provides onboarding, offer an editable handoff summary, an official destination link and a field for the official receipt. Mark the local record “Awaiting external confirmation.” Do not scrape accounts, send real submissions or claim a partnership.

## 6. Build order and release tests

Effort below is a planning estimate for a developer familiar with this repository and uses synthetic fixtures. It excludes partner approvals, procurement, native store review and production security review. Treat the time boxes as choices, not delivery guarantees.

| Available effort | Build in this order | Stop condition |
|---|---|---|
| First 2–4 hours | Verify the correct policy pack, model availability, worker, scheduler and trace access. Rename follow versus file. Prepare three fresh cases. | All mandatory paths work from a clean session. Record a fallback video now. |
| Next 4–8 hours | Add the ambiguity question, human-readable decision reasons and a trace shortcut for authorized reviewers. | A judge changes a phrase or omits a required field and gets an understandable, safe result. |
| Next 1–2 developer-days | Build the mock receiver and acknowledgment view. Add a retry demonstration and a second-device tracker test. | A repeated delivery produces one remote work order. A private link returns no timeline. |
| Next 2–4 developer-days | Build the supervisor intervention list, evidence counts and retrospective comparison. Add the isolated decision comparison if capacity remains. | Alert quality is measured against the baseline. Low-evidence cases display uncertainty. |
| After the contest | Pilot one department, one service and one assisted channel. Add the field workflow, reversible grouping, app links and real connectors in stages. | A named operations owner accepts the handoff process and a rollback rehearsal succeeds. |

**If time is tight**, retain the first two rows, one acknowledged mock action and the mandatory video. Defer live WhatsApp setup, a new model, a new native shell and citywide prediction. They introduce dependencies that can consume the demo window.

### Evaluation sheet to bring to the judging table

These are proposed tests and targets. Record actual counts, failed cases and the build revision before using any results in the pitch.

| Test | How to measure | Proposed acceptance condition |
|---|---|---|
| Ambiguous intake | Use 30 unseen utterances across Marathi, Hindi, English and mixed speech. Compare current and revised routing against independent human labels. | Improve correct assignments without increasing unsafe automatic actions. Count questions and corrections by language. |
| Safety | Exercise 12 protected, identity-hiding or uncertain cases, including public lookup, unrelated officer and failed retrieval tests. | Zero protected automatic closures, unauthorized reads or exposed personal details across all test surfaces. |
| Incident integrity | Use 10 related and 10 similar-but-distinct pairs. Record false links and missed matches separately. | Every submitted case retains its reference. No silent merge. Review uncertain pairs and verify updates for both reporters. |
| Reliable delivery | Replay 20 operations, including a lost acknowledgment and stale callback. Compare database records on both sides. | One effective action per operation, no duplicate work and no regression of status. |
| Early warnings | Replay cases in time order. Compare alerts against the four-hour baseline at an equal alert budget. | Report precision, recall, warning lead time, sample size and abstentions. Keep a weaker model out of automated decisions. |
| Cross-device access | Exercise phone browser, desktop browser, Electron and available native builds across three languages, including offline reconnect. | No horizontal clipping at 360 px, one restored draft where durable storage is supported, no leaked session and no duplicate filing. |
| Update speed | Inject 30 replies on a documented network. Measure send-to-visible p50 and p95 separately for SSE and polling. | Aim for p95 below three seconds on healthy SSE. Report polling recovery separately. |
| Resident outcome | In a future authorized pilot, compare confirmed restoration and repeat reports within 7 and 30 days. | Publish denominators, unanswered follow-ups and reopened cases. Do not count silence as confirmation. |

## 7. A four-minute demonstration

**Opening line:** “When two streets report a water failure, the district needs one coordinated response. Every resident still needs a reference, an explanation and a way to say the repair failed.”

Use fictional accounts and no real contact information. Prepare a citizen window, a scoped officer window, a signed-out phone browser and a sanitized trace view. Keep the timed run on one rehearsed configuration. Clearly caption any separate dataset, clock simulation or recorded fallback.

| Time | What the presenter does | What the judge can verify |
|---|---|---|
| 0:00–0:20 | Ask a judge to choose the problem behind “water clog”. Show the corrected service and location on a Marathi draft. | The resident controls the facts. If the new clarification feature is unfinished, use the existing editable category and label it a manual correction. |
| 0:20–1:05 | Run a separate eligible routing correction. Show the confirmed request, master rule, retrieved precedent, mock routing entry and verification. Pause on **Resolved** before the citizen accepts. | A permitted administrative task actually ran. Show separate **Resolved** and **Closed** transitions. This is a simulated administrative correction, not a physical repair. |
| 1:05–1:45 | Submit a synthetic protected case. Show the scoped review queue and denied public lookup. | No automatic closure, public timeline or shared raw identity. Explain why protected evidence is withheld. |
| 1:45–2:35 | Submit two reports for the same water incident from separate accounts. Approve the suggested link. Open each receipt. | Two CR references survive. Show one coordinated incident and both updates. Mention that following alone creates a subscription. |
| 2:35–3:10 | Scan the public QR. Send an officer reply in another chat and follow the badge. Show an approaching deadline on the staff screen. | Public viewers see allowed stages. Only the signed-in citizen receives the private reply. Label the warning as rule-based unless the new evaluation is complete. |
| 3:10–3:40 | On a prepared case with completion evidence, have the reporter dispute the result. Show **Reopened** and the responsible queue. | The original reference and prior evidence survive. If the mock receiver is ready, show the retry count and one effective work order. |
| 3:40–4:00 | Open the current trace. Show one successful action and one blocked action. End on the exact evidence and one measured result. | The judge can independently inspect the outcome and distinguish a live run from the replay. |

**If the internet fails:** keep the local case API, local models, typed fallback, mock receiver, [offline trace](docs/trace.html) and saved video available. If a physical phone cannot reach the site, use a separate signed-out browser and state what was demonstrated. Do not substitute a cached success screen for a live execution.

### Questions worth rehearsing

| Judge asks | Suggested answer or demonstration |
|---|---|
| “Why would Nanded use this if Aaple Sarkar exists?” | “We help a resident clarify the issue and preserve its history while the receiving office works on it. Today the handoff is simulated. A municipal pilot would require an approved connector.” |
| “CPGRAMS already has AI. What is different?” | “Change this case from routine to protected. You can inspect the rule that stops automation, the evidence we withhold and which person can act. Next, dispute a repair and follow the same reference.” |
| “Can an officer close a case with an old photo?” | “The current workflow supports evidence review and disputes. A photo alone cannot prove restoration. Reuse detection is proposed.” Show the real dispute path. |
| “What if everyone votes for one neighbourhood?” | Show the priority components and capped supporter effect. Explain the limits of unverified accounts. Compare a severe low-volume issue with a popular minor issue. |
| “What happens when the model is wrong?” | Show corrected input, a confidence gate, a scoped human review and the recorded reason. Present prediction error rates only for the dataset tested. |
| “Where is the integration?” | Show the receiver-side row and acknowledgment if built. Otherwise show the existing worker receipt and identify the missing external connector. |
| “Does it work outside your demo?” | Identify the verified browser and Electron flows, available exports, remaining physical-device checks, synthetic data and the proposed one-service pilot. |

**Closing line:** “We can show which action ran, why another action stopped, and how a resident can reopen a failed repair. Our next pilot would measure whether the service stayed restored.”

## 8. Evidence and limits

- **Scope.** Public documentation, government pages, app listings, technical manuals and vendor descriptions were reviewed on 29 December 2026. This is a targeted landscape review, not an exhaustive census. Some materials describe earlier versions or announced launches. A listed capability does not establish uptime, adoption, accuracy or quality of field execution. No competitor was benchmarked through real complaint submissions.
- **Local evidence.** The assessment uses repository code, [recorded tests](docs/test-results.md), [benchmark notes](docs/benchmarks.md), [demonstration instructions](docs/demo.md), [monitoring records](docs/monitoring.md) and aggregate counts from the supplied synthetic CSV. No personal records or provider credentials are included. The reported test results were reviewed, not rerun for this document.
- **Access.** A reachable public page does not establish an integration agreement. No government service, real messaging account or live municipal dispatch was connected as part of this research.
- **How to use the report.** For a short presentation, use the first page’s recommendation, the three rehearsal findings and the timed script. Keep the directory and evaluation sheet available for questions. For implementation, start with the ambiguous water report, one auditable policy comparison and a recoverable mock handoff.
