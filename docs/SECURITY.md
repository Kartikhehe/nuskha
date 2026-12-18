# Deployment controls

Cognito handles verified email codes and SRP password sign-in. The notebook API checks the verified-email claim on upload operations. Passwords require ten characters, upper and lower case, and a digit. Passwordless family sign-in is enabled without required MFA. A configured relying-party hostname enables passkey registration, listing and removal. Changing that value invalidates existing registrations. The default deployment has passkeys switched off. [Cognito authentication flows](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-authentication-flow-methods.html)

## Family media

Requests for a private notebook resolve the signed-in subject and current family document. Generated model APIs are restricted. Only the authorized backend signs the original and recipe-scoped media references. The family document is the canonical access list. Updating it avoids a window where a fan-out to many recipes has granted stale membership. Expiring invitations use a 32-byte secret and store its hash. Read-only shares expose selected images through a separate preview prefix. Existing copies downloaded by a reader cannot be recalled.

## Family links and face blurring

A family link carries a 32-byte random token; only its SHA-256 hash is stored, in a ledger item with a TTL of 7 days, 30 days or 100 years (“until revoked”). Creating a link reads every frame the shared view can show, sends each to Amazon Rekognition DetectFaces, pixelates every returned box plus a 25% margin with blocks a fifth of the face wide (`src/lib/blur.ts`), and writes the result under `frames/<owner>/<recipe>/public/<hash>/`. The shared view signs only those copies. On a public-domain test portrait Rekognition found one face before blurring and none after. Detection can miss faces that are turned away or hidden, which the share panel and privacy page say. The recording is excluded unless the owner opts in, and video is not blurred. Replacing or revoking a link deletes its copies; deleting the recipe deletes the whole `frames/` prefix. Links made before face blurring keep working from the older `shared/` prefix until replaced; that prefix expires after 31 days.

## Reports

“Report this page” on the sample and on family links is a guest operation: the share token is hashed at once and only the hash, the recipe id, a reason from a fixed list and up to 500 characters are stored. No reporter identity is kept, and a global cap of 200 reports a day bounds abuse. `listReports` and `resolveReport` require membership of the Cognito `admins` group, which the API checks from the token’s groups claim; membership is added only with the AWS CLI. A reviewer can mark a report resolved or revoke the reported link, which also deletes its blurred copies and writes an audit entry to the recipe history.

## Offline copies

The service worker (`out/sw.js`, generated at build) caches only same-origin files: the app shell, `_next/static`, the public sample and icons. Dynamic routes are cached under their exported page (`/r/view/`), so share and answer tokens never become cache keys. It never caches AppSync, S3 or other cross-origin responses. “Save for the kitchen” stores one recipe with photos inlined in Cache Storage on the device; signing out and account deletion clear it.

## Hosting and ingestion

The frontend is a static Amplify export. Its postbuild step externalizes inline Next.js scripts to same-origin content-hashed files before upload. This permits a production script policy of self with no inline allowance. Private S3 downloads need the AWS regional origin. A client-side upload check is advisory. The server validates container signature, object size, media duration and cooking content. Container identification checks format only. Malware-scanning status is in [the release audit](GAP_REPORT.md).

## Cost controls

The daily limit applies transactionally when processing is admitted. The cost budget ($25 a month) is filtered to the services Nuskha's processing uses: Amazon Bedrock, Amazon Transcribe, AWS Elemental MediaConvert, Amazon Polly and Amazon Rekognition. The deployment account also carries unrelated workloads, so an unfiltered account-wide budget was already far past its threshold and would have paused processing permanently. When the filtered actual monthly spend exceeds the threshold, the SNS budget topic triggers a Lambda that writes true to /nuskha/processing-paused. The API refreshes the parameter at least once per minute on new processing requests. Budget notifications have billing-data lag. Already-running jobs can still incur charges. After reviewing spending, the operator can set the SSM string parameter to false. Set ALERT_EMAIL at deployment and confirm the AWS subscription to receive budget and pipeline-failure emails. [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)

Each recipe records its own cost in `provenance.cost`, computed during the run from Bedrock token usage, Transcribe seconds, MediaConvert minutes, guardrail text units and state transitions at the list prices in `src/config/pricing.ts`. The CloudWatch dashboard `Nuskha-<suffix>` charts executions, stage durations, stage errors, cost per recipe, guardrail interventions and Lambda errors. Alarms on failed executions notify a separate topic.

Model calls are bounded: the recipe agent has 25 turns and 12 frame looks; the answer agent 4 turns. A model reply that fails schema validation twice moves to the next model in the chain; one unreadable frame look becomes a question for the cook rather than a failed recipe.

## Voice-answer links

A recipe owner or editor can create a link that lets the cook answer open questions by voice without an account. The link carries a 32-byte random token; only its SHA-256 hash is stored. It expires after 7 days or 10 answers, whichever comes first, and the owner can revoke it. Each answer is limited to 8 MB and the audio types WebM, Ogg/Opus, MP4/M4A and MP3. The server checks size, declared type and container signature before transcription. A daily voice quota per link creator and a global cap bound transcription spend. The transcript is screened by Bedrock Guardrails before a single-tool agent files it into the recipe, and every change is recorded in history as made by voice. The page shows only the recipe title, the cook's relation and the open questions.

## Service permissions

| Principal                | Purpose and resource boundary                                                                                                                                                                                                                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cognito guest            | Invoke only the capability-token AppSync operations: open a shared recipe, the cook's answer page and “Report this page”. Signed-in members calling these with Identity Pool credentials are also allowed.                                                                                                            |
| Cognito `admins` group   | List and resolve reports. Membership is granted by hand with the AWS CLI.                                                                                                                                                                                                                                             |
| Cognito member           | Invoke private AppSync operations; membership and roles are checked by the notebook API.                                                                                                                                                                                                                              |
| Notebook API Lambda      | Recipe and ledger tables and their indexes, notebook bucket prefixes, scoped execution start/status for the recipe, answer and erasure workflows, verified media signing, processing-pause read, Nova invoke for recipe questions, guardrail apply, Polly speech synthesis, Rekognition DetectFaces for family links. |
| MediaConvert             | Read the uploaded video and write derived files in the notebook bucket.                                                                                                                                                                                                                                               |
| Kitchen worker           | Read notebook source media, write derived files and recipe status, invoke configured Bedrock model profiles, screen speech, start/get named Transcribe jobs (`recipe-*` and `answer-*`), probe media, read the family ledger for kitchen kit and dictionary.                                                          |
| Recipe state machine     | Invoke worker, run MediaConvert with the designated service role, publish traces.                                                                                                                                                                                                                                     |
| Answer state machine     | Invoke worker to transcribe, poll and merge one voice answer.                                                                                                                                                                                                                                                         |
| Account erasure workflow | Invoke cleanup, then remove the associated Cognito user in this deployment’s pool.                                                                                                                                                                                                                                    |
| Budget listener          | Update the processing pause parameter. Only the project's SNS topic invokes this Lambda.                                                                                                                                                                                                                              |

Polly's SynthesizeSpeech and Rekognition's DetectFaces (which takes image bytes) have no resource-level permissions, so they are granted on `*`. The guardrail uses the US cross-Region guardrail profile; ApplyGuardrail is allowed on the guardrail and on the profile ARN in each destination Region (us-east-1, us-east-2, us-west-2), as the [guardrail profile permissions guide](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrail-profiles-permissions.html) requires.

The infrastructure source specifies ARNs and action sets. The runtime and development dependency audit results are separate. Development advisories remain under review. Hosted CI runs after a repository is connected.

## Accessibility deviation

The design palette specifies gajar #C94A17 for links and primary text. On the Dhoop paper background that measures 4.36:1, below the WCAG AA 4.5:1 minimum for body text, so text uses #B8441A while buttons keep #C94A17 as a fill with white text. axe WCAG 2 A/AA scans of the landing page, sample, method, privacy and about pages pass in both themes, including Dadi mode.

## Optional WAF

The maintainer can associate an Amplify-compatible web ACL through the Amplify Hosting firewall settings. Enable the AWS managed common and known-bad-input rule groups, add an IP rate rule at 300 requests per five-minute window, start in count mode and review legitimate upload traffic before blocking. Review the current Amplify and WAF prices before activation. No WAF is provisioned by the default stack.
