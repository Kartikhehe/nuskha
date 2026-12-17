# Andaaz Se release audit

Initial audit, 17 December 2026. Status refers to evidence available at the checkpoint. A local browser fixture establishes UI behavior only.

| Original completeness criterion | Status | Evidence and next gate |
| --- | --- | --- |
| 1. Authentication | Partial | Cognito hosted sign-in succeeded using a disposable account. Browser smoke protects /upload. Inbox delivery, reset and end-user verification still need live coverage. |
| 2. Upload | Partial | Real multipart begin, PUT, complete and start succeeded through AppSync. File size, MIME, consent and server-side duration checks exist. Verify browser interruption/resume, cancellation and negative boundary cases. |
| 3. Processing | Partial | Standard execution reached admission, parallel transcription, capture, watching, measuring and publication. Validate signed-in replay and recovery on the current deployed UI. |
| 4. Recipe | Partial | Second real run reached READY with 6 steps and 9 frame references. Public editorial review removed generic quantities. Owner editing, deletion and recovery still require live evidence. |
| 5. Cook Mode | Partial | Signed-out Playwright opened Cook Mode on the actual hosted sample and advanced to the second step. Timers still require a timed family step. |
| 6. Sharing | Partial | Hashed random capability, owner mutations, five-minute signed frames and revocation exist. Verify guest opening, expiry, access denial and rejection after revocation. |
| 7. Shelf | Partial | Hosted sign-in works. Corrected DynamoDB index permission. The owner query returned two recordings and the READY packet. Empty-family UI remains to verify. |
| 8. Public sample | Partial | Live /sample/ loads its credited video, cue frames, visible apple-chunk estimate and four bilingual questions. Signed-out browser test passed. Actual spoken family recording pending. |
| 9. Architecture | Partial | /how-it-works works on hosted URL. SVG and service table were added locally. Refresh deployment and screenshot. |
| 10. States | Partial | Loading, failure, retry and empty states exist in the main product. Exercise expired/unknown links, IAM errors, missing media and processing deadlines end to end. |

| Original engineering bar | Status and evidence |
| --- | --- |
| API, model and form validation | Zod schemas for uploads, tool results and documents. Capture malformed-model, tolerant parsing, repair and partial-result regressions. |
| Static typing | Strict TypeScript passes. Amplify-generated schema types are used by client. Tighten remaining untyped service responses/JSON boundaries. |
| Owner authorization and sanitized shares | Verified Cognito identity and owner lookup in Lambda, generated model is owner-read. Complete live two-household denial and share sanitization tests. |
| Headers | HTTPS site returned CSP, HSTS, nosniff, referrer and permissions headers. Static HTML currently uses inline hydration scripts. V2 requires stricter script policy. |
| Failure recovery | Start is reserved transactionally with daily quotas. Test overlapping starts, terminal execution timeout, retry and delete-during-work. |
| Performance | Static delivery and self-hosted fonts. Capture production Lighthouse scores, mobile loading time, accessibility scan and screenshots. |
| Secrets/configuration | Ignored local credentials/media/output, client public-config allowlist and env example exist. Add automated history and build scan. |
| Tests and CI | Eight unit and three local browser tests passed on first release. CI defined; awaiting remote for hosted CI. Add model evidence, token sanitization and live authz coverage. |
| Formatting and tooling | Prettier and ESLint configured. Run the five release checks at each checkpoint. Runtime npm audit returned zero advisories after dependency upgrade. Review development tool advisories independently. |
| Privacy and credits | README and /privacy describe consent, retention, regional storage/routing, delete and link expiry. Public sample requires persistent attribution. Verify deployed data removal. |
| Deployment and submission | AWS hosting is live, sandbox backend deployed. Four screenshots exist. Produce remaining release evidence, real-run eval, video assets, repo and portal links. |
