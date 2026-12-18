import Link from "next/link";
import Image from "next/image";
import { readFile } from "node:fs/promises";
import { RecipeDocSchema } from "@/lib/recipe";
import { z } from "zod";
import {
  ArrowUpRight,
  ArrowRight,
  AudioLines,
  ScanEye,
  NotebookPen,
  Video,
  Users,
  ShieldCheck,
} from "lucide-react";
import { KitchenPrint } from "@/components/KitchenPrint";
import { ThodaChip } from "@/components/ThodaChip";
import { measuredAverage } from "@/config/measured";
async function samplePreview() {
  try {
    const data = z
      .object({
        title: z.string(),
        cookName: z.string(),
        images: z.record(z.string(), z.string()),
        doc: RecipeDocSchema,
      })
      .parse(JSON.parse(await readFile("public/sample/recipe.json", "utf8")));
    const cue = (
      data.doc.steps.find(
        (s) => s.cue?.notYetFrameKey && /blend until/i.test(s.title),
      ) ?? data.doc.steps.find((s) => s.cue?.notYetFrameKey)
    )?.cue;
    return cue
      ? {
          title: data.title,
          cook: data.cookName,
          caption: cue.caption,
          earlier: data.images[cue.notYetFrameKey!],
          ready: data.images[cue.readyFrameKey],
        }
      : undefined;
  } catch {
    return undefined;
  }
}
const faq = [
  [
    "Does it understand Hindi?",
    "Yes. Nuskha listens in Hindi and Indian English, and keeps her words as she said them, next to the English recipe.",
  ],
  [
    "What if she never says an amount?",
    "Nuskha reads the spoon, katori or handful in the frame and writes an estimate, clearly marked. Anything it cannot see becomes a question for her.",
  ],
  [
    "Does Dadi need an account or an app?",
    "No. You send her a link on WhatsApp. She hears each question read aloud in Hindi and answers by pressing one big button.",
  ],
  [
    "Who can see our recordings?",
    "Only you, and the family members you invite. A share link is optional, expires, and can be revoked. Nothing is used to train a model.",
  ],
  [
    "Can we delete everything?",
    "Yes. Delete just the original video and keep the recipe, delete a recipe, or erase your whole account. You can download everything first.",
  ],
] as const;
function MiniTimeline() {
  // An illustration of the evidence timeline: what she said, did and showed.
  const said = [40, 150, 260],
    done = [58, 168, 300],
    seen = [70, 182, 312];
  return (
    <svg
      viewBox="0 0 360 150"
      role="img"
      aria-labelledby="mini-tl"
      className="mini-timeline"
    >
      <title id="mini-tl">
        Three lanes: what she said, what she did and what the camera saw, with
        threads joining each instruction to its evidence.
      </title>
      {(
        [
          ["Said", 30, said],
          ["Done", 75, done],
          ["Seen", 120, seen],
        ] as const
      ).map(([label, y, xs]) => (
        <g key={label}>
          <text x="0" y={y + 4} className="mt-label">
            {label}
          </text>
          <line x1="44" x2="356" y1={y} y2={y} className="mt-lane" />
          {xs.map((x) => (
            <circle key={x} cx={x} cy={y} r="6" className={"mt-dot " + label} />
          ))}
        </g>
      ))}
      {said.map((x, i) => (
        <path
          key={x}
          className="mt-thread"
          d={`M${x} 36 C${x} 55 ${done[i]} 55 ${done[i]} 69 M${done[i]} 81 C${done[i]} 100 ${seen[i]} 100 ${seen[i]} 114`}
        />
      ))}
    </svg>
  );
}
export default async function Home() {
  const preview = await samplePreview();
  const measured = measuredAverage();
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <i /> A FAMILY RECIPE NOTEBOOK
          </p>
          <h1>
            Every <em>thoda sa,</em>
            <br />
            measured.
          </h1>
          <p className="lede">
            Turn a family cooking video into a recipe you can follow. Keep
            Dadi’s words, the measure in her hands, and the moment she knows
            it’s ready.
          </p>
          <div className="actions">
            <Link className="btn" href="/upload">
              <Video size={18} /> Add a cooking video
            </Link>
            <Link className="text-link" href="/sample">
              See a sample recipe <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
        {preview ? (
          <figure className="cover real-cover">
            <div className="plate">
              <div className="plate-top">
                <span>FROM THE SAMPLE RECORDING</span>
                <span lang="hi">रसोई</span>
              </div>
              <div className="cover-images">
                {[
                  [preview.earlier, "Not yet"],
                  [preview.ready, "Ready"],
                ].map(([src, label]) => (
                  <div key={label}>
                    <Image
                      src={src}
                      alt={label + " · " + preview.title}
                      width={320}
                      height={180}
                    />
                    <i>{label}</i>
                  </div>
                ))}
              </div>
              <div className="real-caption">{preview.caption}</div>
            </div>
            <figcaption>
              <span className="dot" />
              {preview.cook}
              <Link href="/sample">Open recording ↗</Link>
            </figcaption>
          </figure>
        ) : (
          <figure className="cover">
            <div className="plate">
              <div className="plate-top">
                <span>THE WINTER KITCHEN</span>
                <span lang="hi">रसोई</span>
              </div>
              <KitchenPrint />
              <div className="plate-foot">
                Gajar ka halwa <span lang="hi">गाजर का हलवा</span>
              </div>
            </div>
            <figcaption>
              <span className="dot" /> From the family notebook{" "}
              <span>Fig. 01</span>
            </figcaption>
          </figure>
        )}
      </section>
      <section className="process">
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              <i /> THE METHOD
            </p>
            <h2>From her kitchen to yours.</h2>
          </div>
          <Link className="text-link" href="/how-it-works">
            Inside Nuskha <ArrowRight size={16} />
          </Link>
        </div>
        <div className="method-grid">
          {(
            [
              [
                AudioLines,
                "Listen to her words",
                "Keep the Hindi, the English and the way she tells it.",
              ],
              [
                ScanEye,
                "Watch her hands",
                "Match each instruction to the gesture that gives it meaning.",
              ],
              [
                NotebookPen,
                "Cook with her cues",
                "Check the evidence, confirm the measure and take it to the stove.",
              ],
            ] as const
          ).map(([Icon, title, desc], i) => (
            <article key={title}>
              <div className="method-icon">
                <Icon size={23} />
                <span>0{i + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="process home-band">
        <div className="home-split">
          <div>
            <p className="eyebrow">
              <i /> ANDAAZ SE
            </p>
            <h2>A guess, until she says so.</h2>
            <p className="lede">
              Every measure shows where it came from. Dashed is Nuskha’s
              estimate from the video. Dotted is her own measure, learned from
              earlier confirmations. Solid green is confirmed by the family or
              by her voice.
            </p>
          </div>
          <ThodaChip />
        </div>
      </section>
      <section className="process home-band">
        <div className="home-split">
          <MiniTimeline />
          <div>
            <p className="eyebrow">
              <i /> THE EVIDENCE
            </p>
            <h2>Every line, traced to the moment.</h2>
            <p className="lede">
              Open the timeline and each step is threaded to what she said, what
              her hands did and what the camera saw. Tap any line and the video
              jumps there.
            </p>
            <Link className="text-link" href="/sample">
              Open the sample timeline <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
      <section className="process home-band">
        <div className="promise-grid">
          <article>
            <Users size={24} aria-hidden="true" />
            <h3>Made for families</h3>
            <p>
              One shelf for the whole family, with roles for who can change a
              recipe. The cook answers questions from a WhatsApp link, by voice,
              in Hindi. Cook mode reads each step aloud and keeps the screen on.
            </p>
          </article>
          <article>
            <ShieldCheck size={24} aria-hidden="true" />
            <h3>Our privacy promise</h3>
            <p>
              Separate consent for each use, in English and Hindi. Recordings
              stay private to your family, are never used to train a model, and
              can be deleted at any time.{" "}
              <Link href="/privacy">How we handle recordings</Link>
            </p>
          </article>
        </div>
      </section>
      <section className="process home-band aws-strip" aria-labelledby="aws">
        <h2 id="aws">Built on AWS</h2>
        <p>
          Amazon Transcribe for her words · Amazon Nova on Bedrock with Strands
          Agents to read her hands · AWS Elemental MediaConvert for frames ·
          Amazon Polly for her questions read aloud · Bedrock Guardrails to
          screen what is said · Step Functions, Lambda, AppSync, DynamoDB, S3
          and Cognito to hold it together.
          {measured && (
            <>
              {" "}
              Turning a {measured.minutes}-minute recording into a recipe has
              averaged{" "}
              <strong>
                ${measured.usd.toFixed(2)} (₹{Math.round(measured.inr)})
              </strong>{" "}
              in AWS charges, measured from {measured.runs} live runs.
            </>
          )}
        </p>
        <Link className="text-link" href="/how-it-works">
          How it works <ArrowRight size={16} />
        </Link>
      </section>
      <section className="process home-band faq" aria-labelledby="faq">
        <h2 id="faq">Questions families ask</h2>
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
    </>
  );
}
