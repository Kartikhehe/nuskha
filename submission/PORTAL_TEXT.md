# Portal text

**Project name:** Nuskha

**Tagline:** Every _thoda sa_, measured.

**Problem statement:** Andaaz Se

**Short description (≤ 200 characters):**

A family cooking video becomes a recipe with evidence for every line. What the video can’t show, the cook answers by voice in Hindi from a WhatsApp link.

**Long description (≤ 1,500 characters):**

Indian family recipes live in a cook’s hands: thoda sa ghee, ek mutthi atta, until the colour changes. Nuskha turns a cooking video into a recipe the next person can follow. Amazon Transcribe keeps her Hindi and English words, Amazon Nova 2 Lite on Bedrock watches her hands, MediaConvert captures the frames, and a Strands agent measures only from evidence: every ingredient and step cites the moment, the words and the frame. Estimates are shown as ranges. What the video can’t settle becomes a question for the cook. She opens a link with no account, hears each question in Hindi from Amazon Polly, and answers with one button. Her answer is transcribed, screened by Bedrock Guardrails and filed into the recipe as confirmed by her voice, and her own measures are learned for the next recording. Families share a space with roles, cook with read-aloud and timers, and can use a Hindi interface, a large-text mode and a dark theme. Consent is recorded per purpose, and recordings can be deleted at any time. Step Functions runs the pipeline; every recipe records its own AWS cost, averaging $0.126 per recipe.

**AWS services used:** Amazon Bedrock (Nova 2 Lite, Guardrails), Strands Agents, Amazon Transcribe, Amazon Polly, AWS Elemental MediaConvert, AWS Step Functions, AWS Lambda, AWS AppSync, Amazon Cognito, Amazon DynamoDB, Amazon S3, AWS Amplify Hosting and Gen 2, AWS Budgets, Amazon SNS, AWS Systems Manager Parameter Store, Amazon CloudWatch.

**Links:** see LINKS.md.
