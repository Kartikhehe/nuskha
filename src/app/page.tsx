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
} from "lucide-react";
import { KitchenPrint } from "@/components/KitchenPrint";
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
export default async function Home() {
  const preview = await samplePreview();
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
    </>
  );
}
