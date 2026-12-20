import { readFile } from "node:fs/promises";
import { z } from "zod";
import { RecipeDocSchema } from "@/lib/recipe";
import { prices } from "@/config/pricing";
import { measuredAverage } from "@/config/measured";

export const metadata = { title: "How it works" };

async function sampleCost() {
  try {
    const data = z
      .object({ doc: RecipeDocSchema })
      .parse(JSON.parse(await readFile("public/sample/recipe.json", "utf8")));
    return data.doc.provenance.cost;
  } catch {
    return undefined;
  }
}
const services = [
  ["Cognito and S3", "Sign in and upload the family’s recording privately."],
  ["Amazon Transcribe", "Keep the spoken words, language and timestamps."],
  [
    "Amazon Nova on Bedrock",
    "Locate visible actions, utensils and changes in the pan.",
  ],
  ["MediaConvert", "Save the still frames that explain a gesture or cue."],
  [
    "Step Functions and Lambda",
    "Coordinate the work and report each stage’s real timing.",
  ],
  [
    "Strands Agents",
    "Compare the actions with nearby speech and inspect frames for evidence.",
  ],
  [
    "Amazon Polly",
    "Read questions to the cook and steps to the family, in a Hindi voice.",
  ],
  [
    "Bedrock Guardrails",
    "Screen speech, voice answers and questions before they reach the recipe.",
  ],
  ["AppSync and DynamoDB", "Keep recipe details and the family’s corrections."],
  [
    "Budgets, CloudWatch and SSM",
    "Pause new processing if spend crosses the limit, and chart every stage.",
  ],
];
export default async function Method() {
  const cost = await sampleCost();
  const measured = measuredAverage();
  return (
    <section className="page narrow">
      <p className="eyebrow">
        <i /> THE METHOD
      </p>
      <h1>Inside the notebook.</h1>
      <p className="lede">
        “Thoda sa” sounds different when you can see the spoon. Nuskha keeps the
        words and the gesture together.
      </p>
      <figure className="flow-figure">
        <svg viewBox="0 0 640 230" role="img" aria-labelledby="flow-title">
          <title id="flow-title">
            A private recording feeds parallel speech, action and frame
            analysis. The aligned evidence becomes a recipe.
          </title>
          <g fill="none" style={{ stroke: "var(--rule)" }} strokeWidth="2">
            <path d="M114 113H138V46H175M138 113H175M138 113V180H175M319 46H350V113H384M319 113H384M319 180H350V113M495 113H535" />
          </g>
          {[
            [12, 87, 102, "Recording"],
            [175, 20, 145, "Speech"],
            [175, 87, 145, "Actions"],
            [175, 154, 145, "Frames"],
            [384, 87, 112, "Align"],
            [535, 87, 94, "Recipe"],
          ].map(([x, y, width, title]) => (
            <g key={title}>
              <rect
                x={x}
                y={y}
                width={width}
                height="52"
                rx="5"
                style={{
                  fill:
                    title === "Recipe" ? "var(--elaichi)" : "var(--surface)",
                  stroke: "var(--rule)",
                }}
              />
              <text
                x={Number(x) + Number(width) / 2}
                y={Number(y) + 33}
                style={{
                  fill: title === "Recipe" ? "var(--surface)" : "var(--ink)",
                }}
                textAnchor="middle"
                fontFamily="Georgia,serif"
                fontSize="20"
              >
                {title}
              </text>
            </g>
          ))}
        </svg>
        <figcaption>
          AWS Step Functions coordinates each branch of the recording.
        </figcaption>
      </figure>
      <h2>When she isn’t sure, ask her</h2>
      <p>
        Anything the video cannot settle becomes a question for the cook. The
        family sends her a link; she hears the question in Hindi, answers by
        voice, and her answer is screened, transcribed and merged into the
        recipe with her voice attached. Every confirmed measure teaches Nuskha
        her own “thoda sa” for the next recording.
      </p>
      <h2>What a recipe costs to make</h2>
      {cost ? (
        <p>
          The sample recording cost{" "}
          <strong>
            ${cost.usd.toFixed(3)} (₹{cost.inr.toFixed(2)})
          </strong>{" "}
          to turn into a recipe. The figure is measured during the run, from the
          tokens, transcription seconds, frame minutes and state transitions it
          used, at list prices.
        </p>
      ) : (
        <p>
          Each recipe records its own cost during the run, from the tokens,
          transcription seconds, frame minutes and state transitions it used.
          {measured && (
            <>
              {" "}
              Across {measured.runs} live runs of a {measured.minutes}-minute
              recording, it averaged{" "}
              <strong>
                ${measured.usd.toFixed(3)} (₹{measured.inr.toFixed(2)})
              </strong>{" "}
              per recipe.
            </>
          )}
        </p>
      )}
      <p className="muted">
        List prices used, checked {prices.novaLiteInput.checked}: Nova 2 Lite $
        {prices.novaLiteInput.usd} per {prices.novaLiteInput.per} and $
        {prices.novaLiteOutput.usd} per {prices.novaLiteOutput.per}; Amazon
        Transcribe ${prices.transcribeBatch.usd} per{" "}
        {prices.transcribeBatch.per}.
      </p>
      <h2>Where AWS fits</h2>
      <table className="service-table">
        <thead>
          <tr>
            <th>Service</th>
            <th>Job in the notebook</th>
          </tr>
        </thead>
        <tbody>
          {services.map(([name, job]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{job}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
