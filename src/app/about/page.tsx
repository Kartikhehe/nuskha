import Link from "next/link";
import { prices, region, usdToInr } from "@/config/pricing";
import "@/styles/about.css";

export const metadata = { title: "About" };

const sources = [
  {
    id: "survey",
    label:
      "StudyFinds, “Sitting on a cooking gold mine? 2 in 3 believe their family recipes would be bestsellers”, 24 October 2023. OnePoll survey of 2,000 US adults for Bob Evans.",
    url: "https://studyfinds.com/sitting-on-a-cooking-gold-mine-2-in-3-believe-their-family-recipes-would-be-bestsellers/",
  },
  {
    id: "bobEvans",
    label:
      "Post Holdings, “Bob Evans Farms celebrates 75 years and National Sausage Month by turning beloved recipes into treasured keepsakes”, 17 October 2023. Survey method: OnePoll, 25 September to 2 October 2023.",
    url: "https://www.postholdings.com/bob-evans-farms-celebrates-75-years-and-national-sausage-month-by-turning-beloved-recipes-into-treasured-keepsakes/",
  },
  {
    id: "census",
    label:
      "Ministry of Housing and Urban Poverty Alleviation, National Buildings Organisation, “State of Housing in India: A Statistical Compendium 2013”, para 4.4 and Table 14, from Census of India 2011 Series-H tables.",
    url: "https://pmay-urban.gov.in/material/component4/Housing_in_India_Compendium_English_Version2.pdf",
  },
  {
    id: "undesa",
    label:
      "UN DESA Population Division, “International Migration 2020 Highlights”, from International Migrant Stock 2020.",
    url: "https://www.un.org/en/desa/international-migration-2020-highlights",
  },
  {
    id: "storyworthHome",
    label: "Storyworth, home page, read 18 December 2026.",
    url: "https://welcome.storyworth.com/",
  },
  {
    id: "storyworthPricing",
    label: "Storyworth, pricing page, read 18 December 2026.",
    url: "https://welcome.storyworth.com/storyworth-pricing/",
  },
  {
    id: "storyworthFaq",
    label: "Storyworth, frequently asked questions, read 18 December 2026.",
    url: "https://welcome.storyworth.com/frequently-asked-questions/",
  },
  {
    id: "rementoHome",
    label: "Remento, home page, read 18 December 2026.",
    url: "https://www.remento.co/",
  },
  {
    id: "rementoFaq",
    label: "Remento, frequently asked questions, read 18 December 2026.",
    url: "https://remento.co/faq",
  },
  {
    id: "bedrock",
    label: "Amazon Bedrock pricing (Nova 2 Lite, Guardrails).",
    url: prices.novaLiteInput.source,
  },
  {
    id: "transcribe",
    label: "Amazon Transcribe pricing.",
    url: prices.transcribeBatch.source,
  },
  {
    id: "mediaconvert",
    label: "AWS Elemental MediaConvert pricing.",
    url: prices.mediaConvertSd.source,
  },
  {
    id: "polly",
    label: "Amazon Polly pricing.",
    url: prices.pollyNeural.source,
  },
  {
    id: "stepFunctions",
    label: "AWS Step Functions pricing.",
    url: prices.stepFunctionsStandard.source,
  },
  {
    id: "fed",
    label:
      "Federal Reserve, H.10 Foreign Exchange Rates, release of 14 December 2026.",
    url: usdToInr.source,
  },
] as const;

type SourceId = (typeof sources)[number]["id"];

function Cite({ id }: { id: SourceId }) {
  const n = sources.findIndex((source) => source.id === id) + 1;
  const source = sources[n - 1];
  return (
    <sup className="about-cite">
      <a
        href={source.url}
        rel="noreferrer"
        aria-label={`Source ${n}: ${source.label}`}
      >
        [{n}]
      </a>
    </sup>
  );
}

const rates = [
  ["Nova 2 Lite on Bedrock, input", prices.novaLiteInput, "bedrock"],
  ["Nova 2 Lite on Bedrock, output", prices.novaLiteOutput, "bedrock"],
  ["Amazon Transcribe, batch", prices.transcribeBatch, "transcribe"],
  ["MediaConvert, basic tier SD", prices.mediaConvertSd, "mediaconvert"],
  ["Amazon Polly, neural voice", prices.pollyNeural, "polly"],
  [
    "Bedrock Guardrails, content filter",
    prices.guardrailContentFilter,
    "bedrock",
  ],
  ["Step Functions, standard", prices.stepFunctionsStandard, "stepFunctions"],
] as const;

const usd = (value: number) =>
  "$" +
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });

const day = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export default function About() {
  return (
    <section className="page narrow about">
      <p className="eyebrow">
        <i /> ABOUT NUSKHA
      </p>
      <h1>
        Measured <em>andaaz se.</em>
      </h1>
      <p className="lede">
        Nuskha is our answer to the problem statement “Andaaz Se”. Record Dadi
        cooking. Get back a recipe that keeps her words, her gestures and her
        “thoda sa”, with a range you can follow.
      </p>

      <h2>The problem</h2>
      <p>
        Most family recipes are never written down. They live in an elder’s
        hands and memory. Ask how much salt and the answer is “andaaz se”, by
        feel.
      </p>
      <p>
        Paper is not safe either. In a 2023 survey of 2,000 adults in the United
        States, 15 percent said they had lost or damaged a recipe handed down to
        them.
        <Cite id="survey" />
        <Cite id="bobEvans" /> That is US data. We did not find a comparable
        Indian survey.
      </p>
      <p>
        Indian families are also spread out. Census 2011 does not count
        “nuclear” households by that name. It counts married couples in each
        household: 172.96 million of 246.69 million households, about 70
        percent, had exactly one married couple.
        <Cite id="census" /> And in 2020, 18 million people born in India were
        living in another country, the largest diaspora in the world.
        <Cite id="undesa" /> The cook and the people who want her recipe are
        often in different kitchens, sometimes in different countries.
      </p>

      <h2>Who it’s for</h2>
      <ul className="about-list">
        <li>
          <strong>Families</strong> who want Dadi’s dal kept the way she makes
          it, not the way a website makes it.
        </li>
        <li>
          <strong>Students and young professionals</strong> living away from
          home, who miss one particular taste.
        </li>
        <li>
          <strong>New cooks</strong> who need to see what “thoda sa” looks like
          in a real pan.
        </li>
      </ul>
      <aside className="panel about-moment">
        <h3>The winter-break moment</h3>
        <p>
          The few weeks when everyone is home are the weeks to record. Prop the
          phone by the stove. Let her cook. Ask your questions later.
        </p>
      </aside>

      <h2>People already pay to keep family voices</h2>
      <p>
        Storyworth sells a year of weekly questions and a printed book.
        <Cite id="storyworthHome" /> Its pricing page lists plans at $69, $99
        and $199, with the $199 plan renewing at $99 a year.
        <Cite id="storyworthPricing" /> Remento sells a Life Story Book with a
        QR code on each page that plays the original recording, for $99. It
        renews at $99 a year or $12 a month.
        <Cite id="rementoHome" />
        <Cite id="rementoFaq" /> These are list prices as read on 18 December
        2026, before holiday discounts.
      </p>
      <p>
        As far as their public product pages describe, neither is built for
        recipes or kitchen measures. Storyworth is offered in English and
        Spanish.
        <Cite id="storyworthFaq" /> Remento’s voice-to-story supports English
        and Spanish.
        <Cite id="rementoFaq" /> Neither page lists an Indian language, and
        neither says anything about andaaz.
      </p>

      <div className="row about-heading">
        <h2>Planned model</h2>
        <span className="chip">Planned, not live</span>
      </div>
      <p>
        Nothing below is on sale today. The rupee prices are our proposal. We
        have not tested them with paying families.
      </p>
      <dl className="about-plans">
        <div>
          <dt>Free</dt>
          <dd>Three recipes, with the full method.</dd>
        </div>
        <div>
          <dt>Parivaar plan</dt>
          <dd>
            A shared family space, unlimited recipes, the family’s measuring
            dictionary and a cookbook PDF. Proposed at ₹149 a month or ₹1,499 a
            year.
          </dd>
        </div>
        <div>
          <dt>Printed family cookbook</dt>
          <dd>
            Each recipe with a QR code that plays the cook’s own voice. A gift
            for Diwali, a wedding or a big birthday.
          </dd>
        </div>
        <div>
          <dt>Later: andaaz to SOP</dt>
          <dd>
            For cloud kitchens and home-chef businesses, where the taste drifts
            when a cook leaves. The cook’s andaaz becomes a written standard
            with ranges and evidence.
          </dd>
        </div>
      </dl>

      <h2>What a family keeps</h2>
      <ul className="about-list">
        <li>
          <strong>Their own Andaaz Dictionary.</strong> Each cook’s “thoda sa”,
          “ek mutthi” and “chutki”, measured and learned from what the family
          confirms. It belongs to that family and gets better with every recipe.
        </li>
        <li>
          <strong>Recipes with evidence.</strong> Every estimate points back to
          the frame and the words it came from.
        </li>
        <li>
          <strong>Trust by design.</strong> Ranges instead of false precision.
          “Pucho Dadi” questions instead of guesses. Consent for every recipe.
        </li>
      </ul>

      <h2>Risks we know about</h2>
      <dl className="about-risks">
        <div>
          <dt>Accuracy</dt>
          <dd>
            A video cannot weigh salt. Nuskha gives a range, shows its evidence
            and asks the family to confirm. It never claims an exact amount.
          </dd>
        </div>
        <div>
          <dt>Consent</dt>
          <dd>
            The cook in the video is the data principal. It is her data first.
            Each recipe keeps its own consent record, and deleting a recipe
            erases its video, frames, captions and recipe data. See{" "}
            <Link className="text-link" href="/privacy">
              privacy
            </Link>
            .
          </dd>
        </div>
        <div>
          <dt>Cost</dt>
          <dd>
            Video models cost money on every run. We use daily limits per
            person, a budget alarm that pauses new work, and a measured cost for
            every recipe.
          </dd>
        </div>
      </dl>

      <h2>What it costs to run</h2>
      <p>
        We measure the cost of every recipe run and show it on{" "}
        <Link className="text-link" href="/how-it-works">
          How it works
        </Link>
        . We do not quote a number here. These are the list prices we count
        against, in {region}, checked on {day(prices.novaLiteInput.checked)}.
        Rupees use ₹{usdToInr.rate} to the US dollar, the Federal Reserve rate
        for {day(usdToInr.date)}.
        <Cite id="fed" />
      </p>
      <table className="service-table about-rates">
        <thead>
          <tr>
            <th>Service</th>
            <th>List price</th>
          </tr>
        </thead>
        <tbody>
          {rates.map(([name, price, cite]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>
                {usd(price.usd)} per {price.per}
                <Cite id={cite} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 id="sources">Sources</h2>
      <ol className="about-sources">
        {sources.map((source) => (
          <li key={source.id}>
            <a href={source.url} rel="noreferrer">
              {source.label}
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
