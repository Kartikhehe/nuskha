# Measuring Nuskha against the real amounts

Nuskha turns "thoda sa ghee" into a range such as 2–4 tbsp. The only way to
know whether that range is right is to measure the ghee before it goes into
the pan. This folder holds the harness that compares a recipe document with
quantities measured during filming.

## Recording true quantities while filming

Do this with the cook's agreement, and without changing how they cook. The
point is to measure what they would have used anyway.

1. Put a kitchen scale and a set of measuring spoons and cups next to the
   stove before the camera starts.
2. Every time the cook reaches for an ingredient, ask them to take out the
   amount they would normally use, in their usual vessel or by hand. Before it
   goes into the pan, weigh or measure it, then hand it back.
   - Solids (carrots, sugar, khoya, nuts): weigh in grams, or count pieces for
     things like cardamom pods and almonds.
   - Liquids and fats (milk, ghee, oil, water): measure in ml, tsp, tbsp or
     cups. Melted ghee is easier to measure by spoon than by weight.
   - A pinch stays a pinch. Record it as `1 pinch`; it is only compared
     with estimates that are also in pinches.
3. Write down the exact words the cook said about the amount ("thoda sa
   ghee", "swaad anusaar chini"). They go in the `spoken` field.
4. If something is added twice, record the total.
5. Keep the camera running throughout. Measuring off camera hides the very
   moment Nuskha has to estimate from.

Then copy `ground-truth.example.json`, replace every value with your
measurements, and update the `notes` field to describe how they were taken.
The example file's numbers are illustrative, not measured.

Truth files that name family members are best kept in `eval/private/`,
which is ignored by git.

### Truth file format

```json
{
  "recipe": "Gajar ka halwa",
  "recordedOn": "2026-12-14",
  "servings": 6,
  "ingredients": [
    {
      "name": "ghee",
      "aliases": ["ghi"],
      "value": 3,
      "unit": "tbsp",
      "spoken": "thoda sa ghee"
    }
  ],
  "notes": "Measured with steel spoons before each addition."
}
```

`unit` is one of `g`, `ml`, `tsp`, `tbsp`, `cup`, `piece`, `pinch`.

## Running

```sh
# A recipe stored in the deployed Recipe table (read-only AWS calls, us-east-1)
npm run eval -- --recipe <recipe-id> --truth eval/ground-truth.json

# An exported document on disk
npm run eval -- --doc path/to/recipe.json --truth eval/ground-truth.json

# No measurements yet: structural metrics only
npm run eval -- --doc public/sample/recipe.json --no-truth

# Write the report somewhere other than eval/REPORT.md
npm run eval -- --doc path/to/recipe.json --truth eval/ground-truth.json --out /tmp/report.md
```

With `--recipe`, the script finds the DynamoDB table whose name starts with
`Recipe-`. If more than one exists, set `RECIPE_TABLE` to the one to read.
Pipeline latency comes from the Step Functions execution recorded on the
recipe, and cost from `doc.provenance.cost` when present.

Each run writes `eval/REPORT.md` (or `--out`) and appends one line to
`eval/runs.jsonl` with the recipe id, the date and the metrics, so results
can be compared over time, for example before and after the family
dictionary starts supplying `learned` estimates.

## What the numbers mean

- **Recall**: true ingredients that the document lists, divided by all true
  ingredients. Names match regardless of case and accents, through `aliases`,
  and through common Hindi/English pairs (gajar/carrot, chini/sugar,
  elaichi/cardamom and so on).
- **Precision**: document ingredients that matched a true ingredient, divided
  by all document ingredients.
- **Comparable**: a matched estimate whose unit can be expressed in the truth
  unit. Volumes (ml, tsp, tbsp, cup) convert into each other. Grams, pieces
  and pinches are only compared with the same unit; a tbsp of sugar against
  grams of sugar needs a density and is reported as not comparable.
- **Inside range**: comparable estimates whose `[low, high]` contains the true
  value. An amount the family confirmed counts as a single value and is
  inside when it is within 10% of the truth.
- **By method**: the same containment rate split by estimate method
  (`spoken`, `visual`, `household-default`, `learned`, `dadi-answer`, or any
  new method), with family-confirmed amounts grouped as `confirmed`.
- **Mean midpoint error**: average of |midpoint − truth| / truth over
  comparable estimates.
- **Cue frames**: steps that carry a cue picture.
- **Evidence coverage**: ingredient and step lines with at least one evidence
  item, divided by all lines. Version 1 documents have no per-line evidence and
  score 0.
- **Questions**: Pucho Dadi questions raised, and how many were answered.

One recording is an anecdote. The report says so when fewer than ten
estimates could be compared.
