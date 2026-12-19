/**
 * The film, scene by scene. Two cuts share this file:
 *
 * - "sample": built only from the public licensed sample and the demo account.
 *   Every line describes what is on screen; nothing claims to be Dadi.
 * - "family": used when demo-assets/dadi.json describes a real family
 *   recording (see video/README.md). It opens on her clip and uses the
 *   lines written for her recipe.
 */
export type Mode = "sample" | "family";

export type Shot = {
  /** Capture clip name (video/build/public/clips/<clip>.mp4). */
  clip: string;
  /** Share of the scene's length this shot gets. */
  weight?: number;
  /** Seconds into the capture where this shot starts. */
  from?: number;
  frame?: "browser" | "phone";
  /** Address shown in the browser frame's bar. */
  url?: string;
};

export type Callout = {
  text: string;
  /** Word in the narration that brings the callout in. */
  at: string;
};

export type Scene = {
  id: string;
  theme: "dhoop" | "angithi";
  /** Narration for each cut. Missing means no narration (Dadi's own voice). */
  say: Partial<Record<Mode, string>>;
  /** Kinetic type lines, for scenes without captures. */
  type?: string[];
  shots?: Partial<Record<Mode, Shot[]>>;
  callouts?: Callout[];
  /** Small line crediting the licensed sample while it is on screen. */
  sampleCredit?: boolean;
  /** Minimum length in seconds. */
  min?: number;
  kind?: "type" | "dadi" | "chips" | "outro";
};

const site = "main.d1q286iu511dmk.amplifyapp.com";

export const scenes: Scene[] = [
  {
    id: "01-thoda",
    kind: "dadi",
    theme: "angithi",
    say: {
      sample:
        "Ask Dadi how much ghee goes in, and she will smile and say: thoda sa.",
    },
    type: ["थोड़ा सा घी…", "How much is *thoda sa*?"],
    min: 7,
  },
  {
    id: "02-winter",
    kind: "type",
    theme: "dhoop",
    say: {
      sample:
        "Every winter break, families gather around one kitchen. Dadi never measures. Her hands just know. Next winter, you'll be cooking it alone.",
      family:
        "Every winter break, families gather around one kitchen. Dadi never measures. She says thoda sa, and her hands do the rest. Next winter, you'll be cooking it alone.",
    },
    type: [
      "Winter break. The family's together.",
      "Dadi's making gajar ka halwa.",
      "Next winter, you'll try it alone.",
    ],
  },
  {
    id: "03-nuskha",
    theme: "dhoop",
    say: {
      sample:
        "Nuskha turns one video of a family cook into a recipe anyone can follow, without losing her voice.",
      family:
        "Nuskha turns one video of Dadi cooking into a recipe anyone can follow, without losing her voice.",
    },
    shots: { sample: [{ clip: "C1", url: site }] },
    sampleCredit: true,
  },
  {
    id: "04-aws",
    theme: "dhoop",
    say: {
      sample:
        "Record her on your phone. Nuskha checks the recording on the device, and asks for consent first. Then AWS takes over: the video goes privately to S3, and Step Functions runs Transcribe for Hindi and English, MediaConvert for frames, and Amazon Nova on Bedrock to watch the hands.",
      family:
        "Record her on your phone. Nuskha checks the recording on the device, and asks for her consent first. Then AWS takes over: the video goes privately to S3, and Step Functions runs Transcribe for her Hindi and English, MediaConvert for frames, and Amazon Nova on Bedrock to watch her hands.",
    },
    shots: {
      sample: [
        { clip: "C2", weight: 1.15, url: site + "/upload" },
        { clip: "C3", weight: 0.85, from: 3.5, url: site + "/recipe" },
        { clip: "C12a", weight: 0.75, from: 9, url: site + "/how-it-works" },
      ],
    },
    callouts: [
      { text: "Amazon S3", at: "S3" },
      { text: "AWS Step Functions", at: "Step" },
      { text: "Amazon Transcribe", at: "Transcribe" },
      { text: "AWS Elemental MediaConvert", at: "MediaConvert" },
      { text: "Amazon Nova 2 Lite · Bedrock", at: "Nova" },
    ],
    sampleCredit: true,
  },
  {
    id: "05-evidence",
    theme: "angithi",
    say: {
      sample:
        "An agent built with Strands Agents lines up what was said, what was done, and what the camera saw. Each amount becomes an honest range, linked to the moment that proves it. Tap a thread, and the video jumps right there.",
      family:
        "Then an agent built with Strands Agents lines up what she said with what she did. Here, she says thoda sa ghee just before she pours. Nuskha connects the two, compares the pour with her katori, and gives a range, with the frame as proof. Every line of the recipe shows where it came from.",
    },
    shots: { sample: [{ clip: "C4", url: site + "/sample" }] },
    callouts: [{ text: "Strands Agents · Amazon Bedrock", at: "Strands" }],
    sampleCredit: true,
  },
  {
    id: "06-cues",
    theme: "angithi",
    say: {
      sample:
        "The cook's cues become pictures: not yet, and ready. And every step keeps its own clip from the recording.",
      family:
        "Her cues become pictures: how the carrots look before the milk goes in. And every step keeps her own voice.",
    },
    shots: { sample: [{ clip: "C5", url: site + "/sample" }] },
    sampleCredit: true,
  },
  {
    id: "07-pucho",
    theme: "dhoop",
    say: {
      sample:
        "Anything the camera couldn't settle becomes a question for the cook. She gets a link on WhatsApp: no app, no password. She hears it in Hindi, presses one big button, and answers in her own voice. Her answer is screened and written into the recipe.",
      family:
        "What the camera couldn't see becomes a question for Dadi. She gets a link on WhatsApp: no app, no password, just a big button. She answers in her own voice, and the recipe updates with her answer.",
    },
    shots: {
      sample: [
        { clip: "C6a", weight: 1, url: site + "/recipe" },
        { clip: "C6b", weight: 1.3, frame: "phone" },
      ],
      family: [
        { clip: "C6a", weight: 0.8, url: site + "/recipe" },
        { clip: "C6b", weight: 1, frame: "phone" },
        { clip: "C7", weight: 1.2, url: site + "/recipe" },
      ],
    },
    callouts: [
      { text: "Amazon Polly reads the question", at: "hears" },
      { text: "Bedrock Guardrails screen the answer", at: "screened" },
    ],
  },
  {
    id: "08-measures",
    theme: "dhoop",
    say: {
      sample:
        "Set up your family's katori and spoons once, and every confirmed answer teaches Nuskha the cook's own measures. Cook Mode reads each step aloud in Hindi with Amazon Polly. Set a timer, and just say agla.",
      family:
        "Over time, Nuskha learns her measures: Dadi's thoda sa ghee is about two spoons. Cook Mode reads each step aloud in Hindi with Amazon Polly. Set a timer, and just say agla.",
    },
    shots: {
      sample: [
        { clip: "C8", weight: 1, url: site + "/app/family" },
        { clip: "C9", weight: 1.1, frame: "phone" },
      ],
    },
    callouts: [{ text: "Amazon Polly · Hindi voice", at: "Polly" }],
    sampleCredit: true,
  },
  {
    id: "09-trust",
    theme: "dhoop",
    kind: "chips",
    say: {
      sample:
        "Built for families, and built safely: Cognito email codes, owner, editor and viewer roles, Bedrock Guardrails against prompt injection, faces blurred on shared links, and delete everything, any time.",
    },
    shots: {
      sample: [
        { clip: "C10", weight: 1, url: site + "/app/family" },
        { clip: "C11", weight: 0.9, url: site + "/app/account" },
      ],
    },
    callouts: [
      { text: "Amazon Cognito · email codes", at: "Cognito" },
      { text: "Owner · Editor · Viewer", at: "owner" },
      { text: "Bedrock Guardrails", at: "Guardrails" },
      { text: "Faces blurred · Amazon Rekognition", at: "Faces" },
      { text: "Export or delete, any time", at: "delete" },
    ],
  },
  {
    id: "10-why",
    theme: "dhoop",
    say: {
      sample:
        "It all runs on AWS, at a measured cost of about twelve rupees a recipe. Families already pay to keep their elders' stories. Nuskha keeps their recipes.",
    },
    shots: {
      sample: [
        { clip: "C12a", weight: 1, url: site + "/how-it-works" },
        { clip: "C12b", weight: 1, url: site + "/about" },
      ],
    },
    callouts: [{ text: "₹11.66 per recipe · measured on 4 live runs", at: "measured" }],
  },
  {
    id: "11-outro",
    kind: "outro",
    theme: "angithi",
    say: { sample: "Nuskha. So Dadi's recipes outlive the winter." },
    min: 6,
  },
];

export const site_url = "https://" + site;
export const repo_url = "https://github.com/Kartikhehe/nuskha";

/** The narration for a scene in a cut; family falls back to the sample line. */
export function line(s: Scene, mode: Mode) {
  if (s.kind === "dadi" && mode === "family") return undefined;
  return s.say[mode] ?? s.say.sample;
}

export function shotsFor(s: Scene, mode: Mode) {
  return s.shots?.[mode] ?? s.shots?.sample ?? [];
}
