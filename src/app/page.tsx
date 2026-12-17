import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  AudioLines,
  ScanEye,
  NotebookPen,
  Video,
} from "lucide-react";
import { KitchenPrint } from "@/components/KitchenPrint";
export default function Home() {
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
