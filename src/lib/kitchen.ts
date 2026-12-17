import { z } from "zod";
export type Segment = {
  t: number;
  end: number;
  text: string;
  language: string;
};
export const ActionSchema = z.object({
  t: z.number().min(0).max(600),
  action: z.string().min(1).max(320),
  ingredients: z.array(z.string().max(100)).max(24),
  utensil: z.string().optional(),
  heat: z.string().optional(),
});
export type Action = z.infer<typeof ActionSchema>;
const clean = (s: string) =>
  s
    .normalize("NFD")
    .toLowerCase()
    .replace(/़/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
const measures =
  "thoda sa|thoda|thodi si|zara sa|halka sa|ek chutki|chutki bhar|ek mutthi|mutthi bhar|andaaz se|andaz se|swaad anusaar|swad anusar|jitna chahiye|aadha|ek katori|ek glass|ek kadchhi|do chammach|bada chammach|chhota chammach|ek cup|थोड़ा सा|थोड़ी सी|थोड़ा|ज़रा सा|हल्का सा|एक चुटकी|चुटकी भर|एक मुट्ठी|मुट्ठी भर|अंदाज़ से|अंदाज से|स्वाद अनुसार|स्वादानुसार|जितना चाहिए|आधा|एक कटोरी|एक गिलास|एक कड़छी|दो चम्मच|बड़ा चम्मच|छोटा चम्मच|एक कप|कटोरी|चम्मच|कड़छी".split(
    "|",
  );
const phrase = new RegExp(
  "(?<![\\p{L}\\p{M}])(" +
    measures.sort((a, b) => b.length - a.length).join("|") +
    ")(?![\\p{L}\\p{M}])",
  "giu",
);
export function findVagueQuantities(segments: Segment[]) {
  return segments.flatMap((s) =>
    Array.from(s.text.matchAll(phrase), (m) => ({
      text: m[0],
      t: s.t,
      line: s.text,
    })),
  );
}
const ingredients = [
  "carrot carrots gajar gaajar गाजर",
  "milk doodh dudh दूध",
  "ghee ghi घी",
  "sugar chini cheeni shakkar चीनी शक्कर",
  "cardamom elaichi इलायची",
  "water pani paani पानी",
  "almond almonds badam बादाम",
  "cashew cashews kaju काजू",
  "salt namak नमक",
  "flour atta आटा",
  "butter makkhan मक्खन",
  "rice chawal चावल",
  "oil tel तेल",
  "khoya mawa खोया मावा",
  "raisins kishmish किशमिश",
];
const verbs = [
  "add adds pour pours daal daalo dalenge daalenge डालेंगे डालो डाल डालें",
  "stir stirs mix मिलाएं हिलाओ चलाओ",
  "grate grates कद्दूकस",
  "roast roasts bhuno भूनो",
  "heat heats गरम",
  "boil boils उबालो",
];
function tags(text: string, groups: string[]) {
  const words = new Set(clean(text).split(" "));
  return groups.map((g) => g.split(" ").some((s) => words.has(clean(s))));
}
export function align(segments: Segment[], actions: Action[]) {
  const used = new Set<number>();
  const pairs = actions.map((action) => {
    const visual = action.action + " " + action.ingredients.join(" ");
    const a = tags(visual, ingredients),
      v = tags(visual, verbs);
    let best = -1,
      score = 0;
    segments.forEach((s, i) => {
      if (s.end < action.t - 8 || s.t > action.t + 5) return;
      const b = tags(s.text, ingredients),
        w = tags(s.text, verbs);
      const common = a.filter((x, j) => x && b[j]).length;
      const verb = v.some((x, j) => x && w[j]);
      if (!common && (!verb || (a.some(Boolean) && b.some(Boolean)))) return;
      const rank =
        common * 10 + Number(verb) * 2 + 1 / (1 + Math.abs(s.t - action.t));
      if (rank > score) {
        best = i;
        score = rank;
      }
    });
    if (best >= 0) used.add(best);
    return { action, speech: best >= 0 ? segments[best] : null };
  });
  return {
    pairs,
    saidNotSeen: segments.filter(
      (s, i) => !used.has(i) && tags(s.text, ingredients).some(Boolean),
    ),
    seenNotSaid: pairs
      .filter((p) => !p.speech && p.action.ingredients.length)
      .map((p) => p.action),
  };
}
const volumes: Record<string, number> = { ml: 1, tsp: 5, tbsp: 15, cup: 240 };
export function convertUnits(value: number, from: string, to: string) {
  if (!Number.isFinite(value) || value < 0) throw Error("Invalid amount");
  if (from === to) return value;
  if (!volumes[from] || !volumes[to])
    throw Error("A density or utensil measurement is needed");
  return (value * volumes[from]) / volumes[to];
}
const transcription = z.object({
  results: z.object({
    items: z.array(
      z.object({
        type: z.string(),
        start_time: z.string().optional(),
        end_time: z.string().optional(),
        language_code: z.string().optional(),
        alternatives: z.array(z.object({ content: z.string() })).min(1),
      }),
    ),
  }),
});
export function normalizeTranscript(raw: unknown): Segment[] {
  const items = transcription.parse(raw).results.items;
  const out: Segment[] = [];
  let current: Segment | undefined;
  for (const word of items) {
    const text = word.alternatives[0].content;
    if (word.type === "punctuation") {
      if (current) {
        current.text += text;
        if (/[.!?।]/u.test(text)) current = undefined;
      }
      continue;
    }
    const t = Number(word.start_time),
      end = Number(word.end_time);
    if (!Number.isFinite(t) || !Number.isFinite(end) || end < t) continue;
    const language = word.language_code ?? "und";
    if (
      !current ||
      t - current.end > 1.4 ||
      end - current.t > 5 ||
      current.language !== language
    ) {
      current = { t, end, text, language };
      out.push(current);
    } else {
      current.text += " " + text;
      current.end = end;
    }
  }
  return out;
}
export function captions(segments: Segment[]) {
  const time = (s: number) =>
    new Date(Math.round(s * 1000)).toISOString().slice(11, 23);
  return (
    "WEBVTT\n\n" +
    segments
      .map((s, i) =>
        [
          i + 1,
          time(s.t) + " --> " + time(s.end),
          s.text.replace(/[<>]/g, ""),
        ].join("\n"),
      )
      .join("\n\n")
  );
}
export const formatTime = (t: number) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
