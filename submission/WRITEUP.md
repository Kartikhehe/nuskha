# Nuskha: every _thoda sa_, measured

**Problem statement: Andaaz Se**

## The problem

Ask an Indian grandmother how much ghee goes into the halwa and she will say _thoda sa_. Ask how long, and she will say _jab tak rang badal jaaye_, until the colour changes. Her recipes are exact, but the measure lives in her hands and eyes, not in words. Families film her cooking to keep it, and then find they cannot cook from the video: the amounts are never said, the camera misses the spoon, and the one person who knows is not always there to ask.

## What Nuskha does

A family uploads a cooking video. Nuskha returns a recipe in which every line shows its evidence: the second in the video, what she said, what her hands did, and the frame that shows it. Amounts the video supports are written as ranges and marked as estimates. Amounts it cannot support become questions for the cook, in Hindi.

The family sends those questions to her as a WhatsApp link. She needs no account and no app: the page reads each question aloud in a Hindi voice, and she answers by pressing one large button. Her answer is transcribed, checked and written into the recipe, marked as confirmed by her voice, with her recording attached. Each confirmed amount also teaches Nuskha what _her_ thoda sa and _her_ katori mean, so the next recording starts closer.

Around that loop: a family space with owner, editor and viewer roles; an evidence timeline that threads speech, action and frame together; questions about a recipe answered only from that recording; Cook Mode with read-aloud, timers and hands-free “agla”; a printable family cookbook whose QR codes open the video at each step; recipes saved on the phone for a kitchen with no signal; a Hindi interface, a large-text Dadi mode, and light and dark themes.

## How it is built

The site is a static Next.js export on Amplify Hosting with a script policy of `'self'`. Everything else is defined in Amplify Gen 2 code: Cognito sign-in, one AppSync API backed by a Lambda that checks membership and role on every call, DynamoDB for recipes and families, and S3 for media.

A recording runs through a Step Functions workflow. After a MediaConvert probe and a Nova admission check, three branches run in parallel: Amazon Transcribe for Hindi and Indian English with timestamps, MediaConvert for reference frames, and Amazon Nova 2 Lite watching the whole video for actions. Speech and actions are aligned. Then a Strands agent measures: it can look at bounded windows of frames, capture “not yet / ready” cue pairs, and read the family’s kitchen-kit sizes and the cook’s learned measures. It may only cite an observed count, a marked graduation, a scale or her words. Anything else becomes a question.

A voice answer runs through a second workflow: Transcribe with Hindi/English identification, a Bedrock Guardrails screen, and a small Strands agent whose only tool is a schema-checked merge into the recipe.

| AWS service                   | Where it fits                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------- |
| Amazon Bedrock, Nova 2 Lite   | Watch the hands, read frames, file voice answers, answer recipe questions     |
| Strands Agents                | Tool-using measurement agent and the single-tool answer agent                 |
| Bedrock Guardrails            | Screen speech, voice answers and questions for prompt attacks                 |
| Amazon Transcribe             | Hindi and Indian English with timestamps; language identification for answers |
| Amazon Polly (Kajal, neural)  | Read questions to the cook and steps to the family                            |
| Amazon Rekognition            | Find faces in shared photos so they are pixelated before a family link works  |
| AWS Elemental MediaConvert    | Probe uploads, capture evidence frames                                        |
| AWS Step Functions and Lambda | Recipe pipeline and voice-answer workflow, with per-stage timing              |
| AppSync, Cognito              | One typed API; sign-in and capability links for visitors                      |
| DynamoDB, S3                  | Recipes, families, links and quotas; private media                            |
| Budgets, SNS, SSM, CloudWatch | Spending pause, dashboard of stages, cost per recipe and guardrail blocks     |
| Amplify Hosting and Gen 2     | Static site and infrastructure as code                                        |

## What fought back

- **Alignment drift.** Speech and action rarely line up to the second. Matching runs in a window from 8 seconds before to 5 seconds after each action, on bilingual ingredient and verb tags. Speech with no matching action stays visible on the timeline as a broken thread instead of being hidden.
- **Hinglish speech.** A cook switches language mid-sentence. Recipes use Transcribe’s Hindi or Indian English models from the family’s choice; voice answers identify the language per clip. The first live test sent a Hindi answer through the English model and got nonsense; language identification on the same 3-second clip returned the exact Hindi.
- **Spatial estimation.** A frame cannot weigh salt. Estimates are ranges with stated confidence and reasoning, frame looks are budgeted, and the family’s kitchen-kit sizes give the model a scale. On a long silent clip, the video model invented a repeating sequence after the real content ended, which is why every line has to cite its own moment.
- **Prompt injection through speech.** Anything said in a recording or a voice answer is data. It is screened by Guardrails, wrapped as untrusted input, and only reaches agents whose tools cannot do anything but file a checked value. Live testing also found an answer agent that could loop on rejected tool calls; it now has a turn budget.

## Safeguards

Consent is asked per purpose before every upload (make the recipe, share with the family, keep the original) in English and Hindi, and stored with its notice version. A family can delete only the original video, withdraw and delete a recipe with everything derived from it, or export and erase an account. Answer links are hashed 32-byte capabilities that expire after 7 days or 10 answers. Family links serve only copies of the photos with every detected face pixelated, and include the recording only if the owner chooses. Any public page can be reported; reviewers in a separate Cognito group can revoke the link. Uploads are checked by size, type and container signature; processing has per-person daily limits and a global cap; a budget filtered to the processing services pauses new work when crossed. A live three-account test confirms that households cannot read or change each other’s recipes.

## Results

- The whole loop runs live: upload, consent record, pipeline in 82–108 seconds for a 4½-minute clip, evidence on every line, a grounded question, read-aloud, a signed-out voice answer in Hindi on the hosted page, and the merge (“लगभग दो कप डालते हैं, ज़्यादा नहीं” became beet = 2 cups, confirmed by the cook).
- Cost is measured on every run, not estimated: four runs averaged **$0.126 (₹11.66)** per recipe.
- 65 unit tests, 16 browser tests with axe WCAG 2 A/AA scans in both themes, and the live authorization test pass.
- Accuracy against weighed quantities is measured with `npm run eval`. RESULTS PENDING: fill in from the family recording before submitting.

## Business and impact

Families already pay to preserve a parent’s voice in a book. Nuskha keeps the cooking itself, and the cook stays its owner. A free tier of three recipes and a family plan at a proposed ₹149 a month are on the About page, clearly marked as a proposal. Later, the same method turns a home cook’s andaaz into a written standard for small food businesses whose taste drifts when a cook leaves.

## What’s next

More Indian languages through Transcribe, blurring faces in shared video as well as photos, syncing edits made offline, and malware scanning of uploads with GuardDuty.

## Links

- Live app: https://main.d1q286iu511dmk.amplifyapp.com/
- Sample recipe: https://main.d1q286iu511dmk.amplifyapp.com/sample/
- Repository: https://github.com/Kartikhehe/nuskha
- Demo video: YOUTUBE URL

**Tools used.** Development tools: VS Code, AI coding assistants, GitHub Actions. In-product AI: Amazon Nova 2 Lite on Amazon Bedrock via Strands Agents.
