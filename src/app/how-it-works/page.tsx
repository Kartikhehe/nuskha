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
  ["AppSync and DynamoDB", "Keep recipe details and the family’s corrections."],
];
export default function Method() {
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
          <g fill="none" stroke="#9c8e77" strokeWidth="2">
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
                fill={title === "Recipe" ? "#405b42" : "#fffaf1"}
                stroke="#b8aa94"
              />
              <text
                x={Number(x) + Number(width) / 2}
                y={Number(y) + 33}
                fill={title === "Recipe" ? "#fff" : "#2b1d14"}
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
