# Nuskha · Every _thoda sa_, measured.

**Andaaz Se** is a family recipe notebook for a cook’s words, gestures and signs of readiness. A family uploads a cooking recording, checks ingredient estimates against their evidence, and brings the resulting steps to the stove. The cook can correct a measure and keep it for the next person.

[Open Nuskha](https://main.d1q286iu511dmk.amplifyapp.com/) · [Where AWS fits](https://main.d1q286iu511dmk.amplifyapp.com/how-it-works/) · [Privacy](https://main.d1q286iu511dmk.amplifyapp.com/privacy/)

## From video to notebook

```mermaid
flowchart LR
  Phone[Phone or browser] --> Auth[Cognito]
  Auth --> API[AppSync and owner-checked Lambda]
  API --> S3[Private multipart upload to S3]
  API --> SF[Step Functions Standard]
  SF --> Gate[MediaConvert Probe and Nova admission]
  Gate --> T[Amazon Transcribe]
  Gate --> F[MediaConvert JPEG frames]
  Gate --> W[Nova action timeline]
  T --> A[Speech and action alignment]
  W --> A
  F --> Agent[Strands measurement tools]
  A --> Agent
  Agent --> D[Validated recipe in DynamoDB]
  D --> API
```

| AWS service               | What it does                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| Amplify Hosting and Gen 2 | Serve the Next.js frontend and define authentication, storage, data and workers.                  |
| Cognito and AppSync       | Authenticate households and route scoped operations.                                              |
| S3                        | Store private recordings, frames, transcripts and captions.                                       |
| DynamoDB                  | Store recipe revisions, share lookups and atomic usage reservations.                              |
| Step Functions and Lambda | Orchestrate real jobs and expose their stage history to the owner.                                |
| Transcribe                | Recognize Hindi and Indian English with timestamps.                                               |
| MediaConvert              | Inspect incoming media and capture reference frames.                                              |
| Bedrock and Strands       | Observe actions, inspect bounded frame windows, request evidence and validate recipe submissions. |

### How the measures work

Alignment scores bilingual ingredient and verb matches in a window eight seconds before and five seconds after each action. The original speech survives normalization. Speech-only ingredients and unexplained actions remain available for family questions.

The quantity detector recognizes household measures in Roman Hindi and Devanagari. The worker can inspect up to eight nearby frames per call. It uses spoken quantities, visible references or a labelled household estimate. The recipe records confidence and reasoning. A family correction is saved at the original serving count. Serving adjustments change the display.

Cue cards pair an earlier state with a ready frame when the recording supports both. Cook Mode keeps quotes, playback and cues next to the current step. A family link grants read-only access to selected evidence. Regenerating or revoking it invalidates the old token.

## Run locally

Use Node 22, npm, the AWS CLI and an authenticated hackathon profile in us-east-1.

```sh
npm ci
AWS_PROFILE=default AWS_REGION=us-east-1 npx ampx sandbox --identifier nuskha
```

In a second terminal run `npm run dev`. The predev script copies the deployed public client configuration into the frontend. Keep the sandbox output and local credentials outside Git. The AWS environment variables and model order are listed in .env.example.

### Verify and deploy

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run smoke
npm start
```

The static release runs locally at http://127.0.0.1:3000. To publish a build with a valid backend configuration, run `node scripts/deploy-hosting.mjs` under the deployment profile. This creates or updates the project-tagged Amplify app and its routing rules. Git-connected builds use amplify.yml once the owner supplies the repository.

### Sample and evidence

Put private input media in demo-assets. Family sharing and public sample publication are separate decisions. To export an approved READY recipe, set RECIPE_TABLE and MEDIA_BUCKET from the selected deployment and run `npx tsx scripts/export-sample.ts RECIPE_ID --public-release-approved`. Review the exported voice, captions and frames before release. Live processing and unit/browser fixtures use separate data paths.

### Privacy and limits

The consent step asks for permission from the person being recorded. The owner controls the recording and its family link. This reflects the consent principle described in India’s Digital Personal Data Protection Act, 2023. Private storage is in us-east-1. The configured global Bedrock profile permits inference in other supported regions. Raw transcript objects expire after 30 days. Captions, source recording and derived recipe assets are kept until recipe deletion. Media links issued before revocation can remain usable for up to five minutes. Recipients may retain downloaded copies.

The admission limits are 500,000,000 bytes, ten minutes, three processing starts per user per UTC day and a configurable global daily cap of 60. A resumed upload uses the same file and signed-in account. Lighting, occlusion and household utensil size affect visual estimates. Show uncertainty to the family. A missing ingredient or a smell cue needs the cook’s account.

### Credits

Application code and original notebook illustrations are MIT licensed. Fonts are Fraunces, Manrope and Tiro Devanagari Hindi, distributed under the SIL Open Font License. Lucide icons are ISC licensed. Dependency licenses ship with their packages. Public media retains its own attribution and license. A private integration test uses a trimmed, resized excerpt of _Beet Carrot Apple Ginger Juice_ by The Daily Vitamin under CC BY 3.0. [Original recording](https://commons.wikimedia.org/wiki/File:Beet_Carrot_Apple_Ginger_Juice.webm) · [Media license](https://creativecommons.org/licenses/by/3.0/)

### Roadmap

Voice-note answers to kitchen questions, more spoken languages, spoken steps with Polly and a printable family cookbook.

### Live authorization checks

| Scenario                                                                           | Sandbox result                                                         |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Unrelated user opens or changes a recipe, reads a family or requests private media | Denied                                                                 |
| Viewer opens an assigned recipe and submits an edit                                | Read allowed, edit denied                                              |
| Editor invites someone or deletes the family recipe                                | Denied                                                                 |
| Reuse or revoke an invitation, then try to join                                    | Denied                                                                 |
| Owner removes a viewer, who reopens the recipe                                     | Denied                                                                 |
| Account deletion with a real uploaded original                                     | Cognito user removed and exported S3 link stopped serving the original |

The sandbox check uses three independent sign-ins. Run `npx tsx scripts/create-test-users.ts --sandbox`, then `RUN_AUTHZ=1 npx vitest run tests/security/authz.spec.ts`. The account-erasure check uses its own disposable fourth user.
