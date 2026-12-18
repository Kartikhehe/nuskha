<p align="center"><img src="docs/banner.png" alt="Nuskha: every thoda sa, measured. A family recipe notebook built on AWS." width="100%"></p>

# Nuskha · Every _thoda sa_, measured.

![Amazon Bedrock](https://img.shields.io/badge/Amazon%20Bedrock-Nova%202%20Lite-232F3E) ![Amazon Transcribe](https://img.shields.io/badge/Amazon-Transcribe-232F3E) ![AWS Step Functions](https://img.shields.io/badge/AWS-Step%20Functions-232F3E) ![Amazon Polly](https://img.shields.io/badge/Amazon-Polly-232F3E) ![License: MIT](https://img.shields.io/badge/license-MIT-blue)

**Andaaz Se.** Indian family recipes live in a cook’s hands: _thoda sa ghee_, _ek mutthi atta_, _jab tak rang badal jaaye_. Nuskha turns a family cooking video into a recipe you can follow. Every measure shows where it came from, the moment in the video, her words, the frame. Anything the video can’t settle becomes a question that the cook answers by voice from a WhatsApp link. Her answer goes into the recipe, and her own _thoda sa_ is learned for next time.

[Open Nuskha](https://main.d1q286iu511dmk.amplifyapp.com/) · [Sample recipe](https://main.d1q286iu511dmk.amplifyapp.com/sample/) · [How it works](https://main.d1q286iu511dmk.amplifyapp.com/how-it-works/) · [About](https://main.d1q286iu511dmk.amplifyapp.com/about/) · [Privacy](https://main.d1q286iu511dmk.amplifyapp.com/privacy/)

| Evidence timeline                                           | The cook answers by voice                                            | Angithi theme                                                     |
| ----------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![Timeline](submission/screenshots/12-timeline-desktop.png) | ![Pucho page](submission/screenshots/14-pucho-dadi-elder-mobile.png) | ![Dark theme](submission/screenshots/16-dark-angithi-desktop.png) |

## Why Nuskha

Recipes passed down by watching are lost when the cook is no longer at the stove. A video keeps the moment but not the measure: nobody can cook from “add salt as needed” at 3:41 in a phone recording. Families already pay to preserve a grandparent’s voice in a book; Nuskha keeps the recipe itself, in a form the next person can cook from.

### What makes it different

- **Evidence-backed recipes.** Each ingredient and step cites a frame, a stretch of speech, a family confirmation or the cook’s voice answer. The timeline shows what she said, what her hands did and what the camera saw, threaded together.
- **Ranges, not false precision.** A measure is dashed while it is an estimate, dotted when it comes from her learned measures, and solid when the family or the cook confirms it.
- **Pucho Dadi, by voice.** Open questions go to the cook as a link. She hears each one in Hindi (Amazon Polly), answers by pressing one button, and the answer is transcribed, screened and filed into the recipe, with her recording attached.
- **The family’s measuring dictionary.** Confirmed amounts teach Nuskha what _her_ katori and _her_ thoda sa mean, per cook, and later recordings use them.
- **A cookbook you can print.** Each family gets “{Family} ki Rasoi” as an A5 book: one recipe per spread, her ready-cue photos, and a QR code on every step that opens the video at that second. [Try it on the sample](https://main.d1q286iu511dmk.amplifyapp.com/sample/book/).
- **Made for a real kitchen.** “Save for the kitchen” keeps a recipe and its photos on the phone, so it opens with no signal. Family links blur every face in the shared photos (Amazon Rekognition) and can last 7 days, 30 days or until revoked.

<p align="center"><img src="docs/timeline.gif" alt="Selecting a moment on the evidence timeline plays the recording at that second and shows what was done and seen." width="820"></p>

## Architecture

```mermaid
flowchart LR
  Phone[Phone or browser] --> Cognito
  Cognito --> AppSync[AppSync + notebook API Lambda]
  AppSync --> S3[(S3: video, frames, voice notes)]
  AppSync --> DDB[(DynamoDB: recipes, families, ledger)]
  AppSync --> SF[Step Functions: recipe pipeline]
  SF --> MC[MediaConvert probe + frames]
  SF --> TR[Transcribe hi-IN / en-IN]
  SF --> NV[Nova 2 Lite: watch the hands]
  TR --> G1[Bedrock Guardrails]
  NV --> AG[Strands agent: measure with frame tools]
  G1 --> AG
  MC --> AG
  AG --> DDB
  Link[Cook's Pucho link] --> AppSync
  AppSync --> SA[Step Functions: voice answer]
  SA --> TR2[Transcribe] --> G2[Guardrails] --> AG2[Strands agent: file the answer] --> DDB
  AppSync --> Polly[Polly Kajal: read aloud]
  AppSync --> Ask[Nova: ask the recipe]
  AppSync --> Rek[Rekognition: find faces to blur on family links]
  Budget[AWS Budgets] --> SNS --> Pause[Lambda: pause processing via SSM]
  SF --> CW[CloudWatch dashboard + alarms]
```

| AWS service                   | Job in Nuskha                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| Amplify Hosting and Gen 2     | Serve the static Next.js site; define auth, data, storage and functions as code.                 |
| Cognito                       | Email code, password and optional passkey sign-in; Identity Pool for capability-link visitors.   |
| AppSync and Lambda            | One typed API; the notebook Lambda checks membership and roles on every call.                    |
| S3 and DynamoDB               | Private recordings, frames and voice notes; recipes with revisions, families, links and quotas.  |
| Step Functions                | The recipe pipeline (parallel speech, frames and watching) and the voice-answer workflow.        |
| Amazon Transcribe             | Hindi and Indian English with timestamps; language identification for voice answers.             |
| AWS Elemental MediaConvert    | Probe uploads and capture reference frames.                                                      |
| Amazon Bedrock (Nova 2 Lite)  | Watch the hands, read frames, file answers and answer questions, with a fallback model chain.    |
| Strands Agents                | Tool-using agents: frame looks, cue capture, the cook’s dictionary and a single answer tool.     |
| Bedrock Guardrails            | Screen speech, voice answers and questions for prompt attacks before they reach a model.         |
| Amazon Polly                  | Read questions to the cook and steps to the family in a Hindi voice (Kajal, neural).             |
| Amazon Rekognition            | Find faces in every photo of a family link so they are pixelated before anyone else sees them.   |
| Budgets, SNS, SSM, CloudWatch | Pause new processing past the budget; dashboard of stages, cost per recipe and guardrail blocks. |

## How the hard part works

1. **Align words with hands.** Transcribe’s timestamps and Nova’s action timeline are matched on bilingual ingredient and verb tags in a window 8 seconds before to 5 seconds after each action. Speech with no matching action and actions with no speech stay visible as broken threads on the timeline.
2. **Measure from evidence only.** A Strands agent can look at up to eight frames per call (twelve looks per recipe), uses the family’s kitchen kit sizes and the cook’s learned measures, and must cite an observed count, a marked graduation, a scale or her words. Anything else becomes a question.
3. **Close the loop with the cook.** A voice answer is checked (size, type, container signature), transcribed, screened, and filed by an agent whose only tool is a schema-checked merge. The change is recorded as made by voice.

## Results

- **Cost per recipe, measured.** Every run records its own cost from tokens, transcription seconds, frame minutes and state transitions. Four live runs of a 4½-minute recording cost $0.112–$0.147, average **$0.126 (₹11.66)**.
- **End to end, live.** `scripts/check-voice.mts` uploads, processes, asks, reads aloud, answers by voice as a signed-out guest and confirms the merge. A Hindi voice answer on the hosted page (“लगभग दो कप डालते हैं, ज़्यादा नहीं”) became _beet = 2 cups, confirmed by the cook_ plus a step note.
- **Accuracy.** The evaluation harness (`npm run eval`) compares estimates with quantities weighed during filming. The licensed sample has no spoken measures, so the table waits for a measured family recording; see [eval/README.md](eval/README.md).
- **Quality gates.** 69 unit tests, 22 browser tests including axe WCAG 2 A/AA scans in both themes and an offline reload, a live three-account authorization test, and a live face-blur and reports check.

## Security and privacy

Consent is asked per purpose before every upload (make the recipe, share with the family, keep the original video) in English and Hindi, and stored with its notice version. A recipe can drop only its original video, or be withdrawn and deleted with everything derived from it; an account can be exported or erased. Answer links are hashed 32-byte capabilities that expire after 7 days or 10 answers. Family links are hashed the same way; their photos are copies with every detected face pixelated, and the recording goes with a link only if the owner ticks it. Anyone can use “Report this page” on a public recipe; reviewers in a Cognito `admins` group see reports at `/app/admin` and can revoke the link in one step. The site serves a script policy of `'self'` with no inline scripts.

Details: [threat model](docs/THREAT_MODEL.md) · [deployment controls](docs/SECURITY.md) · [release audit](docs/GAP_REPORT.md).

| Live authorization check                                                       | Result                                          |
| ------------------------------------------------------------------------------ | ----------------------------------------------- |
| Unrelated user opens or changes a recipe, reads a family or asks for its media | Denied                                          |
| Viewer opens an assigned recipe and submits an edit                            | Read allowed, edit denied                       |
| Editor invites someone or deletes the family recipe                            | Denied                                          |
| Reused or revoked invitation; removed viewer reopens the recipe                | Denied                                          |
| Account deletion with a real uploaded original                                 | User removed; the exported link stopped serving |

## Judging criteria

| Criterion            | Where to look                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| Idea and impact      | `/about`: who loses these recipes, what families already pay for, and the cook as the owner of her data. |
| Built on AWS         | Every service above does real work in a run; cost and stage metrics on a CloudWatch dashboard.           |
| Design and usability | Hindi interface, Dadi mode, Dhoop and Angithi themes, a one-button answer page for elders, Cook Mode.    |
| Execution            | Live site, live sample, end-to-end check script, unit, browser and accessibility tests, measured cost.   |

## Business

Free for three recipes; a family plan with the shared space and dictionary is proposed at ₹149 a month. These prices are a proposal, not tested with paying families. Sources and risks are on [/about](https://main.d1q286iu511dmk.amplifyapp.com/about/).

## Run it

Use Node 22, npm, the AWS CLI and a profile in us-east-1.

```sh
npm ci
AWS_REGION=us-east-1 npx ampx sandbox --identifier nuskha   # backend
npm run dev                                                 # second terminal
```

Checks and release:

```sh
npm run lint && npm run typecheck && npm test && npm run build && npm run smoke
node scripts/deploy-hosting.mjs                             # static site to Amplify Hosting
npx tsx scripts/check-voice.mts                             # live end-to-end check (disposable account)
FACE_JPEG=portrait.jpg API_FUNCTION=<api lambda> npx tsx scripts/check-share-reports.mts  # face blur + reports, live
```

To review reports, add yourself to the `admins` group once (the group is created by the backend):

```sh
aws cognito-idp admin-add-user-to-group --user-pool-id <pool id from amplify_outputs.json> --username <your Cognito username> --group-name admins
```

`npx tsx scripts/create-test-users.ts --sandbox` creates disposable accounts in `.qa/` (never committed). `RUN_AUTHZ=1 npx vitest run tests/security/authz.spec.ts` runs the three-account authorization test. Set `ALERT_EMAIL` before deploying to receive budget and failure alarms. Each feature can be turned off with `NEXT_PUBLIC_<NAME>=off`; see `src/config/features.ts`.

### Limits

500 MB and ten minutes per video; three processing starts per person per UTC day and 60 overall; 20 questions per person per day; voice answers up to 8 MB. Raw transcripts expire after 30 days. Lighting, occlusion and utensil size affect visual estimates, which is why they are shown as ranges and confirmed by the family.

## Credits

Application code and illustrations are MIT licensed. Fonts: Fraunces, Manrope, Mukta and Tiro Devanagari Hindi (SIL Open Font License). Icons: Lucide (ISC). The public sample uses _Beet Carrot Apple Ginger Juice_ by The Daily Vitamin, CC BY 3.0, resized and transcoded; frames and recipe were drafted by Nuskha and checked against the recording. [Original](https://commons.wikimedia.org/wiki/File:Beet_Carrot_Apple_Ginger_Juice.webm) · [License](https://creativecommons.org/licenses/by/3.0/)

## What’s next

More Indian languages through Transcribe, blurring faces in shared video as well as photos, malware scanning of uploads with GuardDuty, and syncing edits made offline.
