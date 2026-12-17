// Original two-colour kitchen illustration for the notebook cover.
export function KitchenPrint() {
  return (
    <svg
      className="kitchen-print"
      viewBox="0 0 490 365"
      role="img"
      aria-label="Ink illustration of grated winter carrots in a steaming kadhai"
    >
      <defs>
        <pattern
          id="hatch"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(22)"
        >
          <path d="M0 0v5" stroke="#efe9ce" strokeWidth="1" />
        </pattern>
        <pattern
          id="cloth"
          width="13"
          height="13"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(12)"
        >
          <path
            d="M0 0h13M0 0v13"
            fill="none"
            stroke="#68836a"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="m61 261 218-48 171 58-220 62Z"
          fill="url(#cloth)"
          stroke="#61785d"
        />
        <g stroke="#e8e6c9" strokeWidth="2">
          <path d="M170 154c-35-32 24-43 2-71m48 62c-25-37 33-44 7-87m46 84c-16-26 19-35 12-59" />
          <path
            d="M180 130c-6-10 1-17 5-23m50 16c8-13 9-17 5-27"
            opacity=".55"
          />
        </g>
        <path
          d="m299 175 104-98c8-7 15 1 9 8L320 190"
          fill="#bc9767"
          stroke="#262f24"
          strokeWidth="3"
        />
        <path d="m318 168 84-80" stroke="#e9d7ae" strokeWidth="2" />
        <g stroke="#e5e2bf" strokeWidth="5">
          <path d="M94 187c-48-42-65-8-32 13l35 13m272-40c43-40 60-14 36 8l-30 18" />
        </g>
        <path
          d="M81 185c16 77 60 112 150 110 78-1 128-37 148-118"
          fill="#333f32"
          stroke="#f0ebcf"
          strokeWidth="3"
        />
        <path
          d="M88 195c20 66 69 101 143 96 64-2 112-34 140-101-29 53-58 71-117 75-82 6-123-22-166-70Z"
          fill="url(#hatch)"
          stroke="#c4ceb0"
        />
        <ellipse
          cx="230"
          cy="183"
          rx="150"
          ry="32"
          transform="rotate(-2 230 183)"
          fill="#293829"
          stroke="#eee8ca"
          strokeWidth="4"
        />
        <g strokeWidth="4">
          {Array.from({ length: 104 }, (_, i) => {
            const angle = i * 2.39996,
              r = Math.sqrt((i + 0.5) / 104),
              x = 227 + 122 * r * Math.cos(angle),
              y = 180 + 20 * r * Math.sin(angle);
            return (
              <path
                key={i}
                d={`M${x - 5} ${y + 2}q5 -7 13 -4`}
                stroke={["#e89e53", "#d07840", "#ac5733", "#f1bc72"][i % 4]}
              />
            );
          })}
        </g>
        <path d="M83 187c48 35 236 36 295-9" stroke="#ece4c7" strokeWidth="4" />
      </g>
    </svg>
  );
}
