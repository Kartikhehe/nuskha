export type Price = {
  usd: number;
  per: string;
  unit: number;
  source: string;
  priceList?: string;
  checked: "2026-12-18";
  verified?: boolean;
  note?: string;
};

const priceList = (offer: string) =>
  `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/${offer}/current/us-east-1/index.json`;

export const region = "us-east-1";

export const prices = {
  novaLiteInput: {
    usd: 0.3,
    per: "1M input tokens",
    unit: 1_000_000,
    source: "https://aws.amazon.com/bedrock/pricing/",
    priceList: priceList("AmazonBedrock"),
    checked: "2026-12-18",
    note: "Amazon Nova 2 Lite, global cross-Region inference, on-demand standard tier. The in-Region us-east-1 rate is $0.33 per 1M input tokens. Video and image input are billed as input tokens at this rate: Nova 2 Lite samples one frame per second for videos up to 16 minutes, and the Nova 2 guide puts 10 seconds of video at about 2,880 tokens. Each image is billed as 230 tokens.",
  },
  novaLiteOutput: {
    usd: 2.5,
    per: "1M output tokens",
    unit: 1_000_000,
    source: "https://aws.amazon.com/bedrock/pricing/",
    priceList: priceList("AmazonBedrock"),
    checked: "2026-12-18",
    note: "Amazon Nova 2 Lite, global cross-Region inference, on-demand standard tier. The in-Region us-east-1 rate is $2.75 per 1M output tokens.",
  },
  novaLiteInputInRegion: {
    usd: 0.33,
    per: "1M input tokens",
    unit: 1_000_000,
    source: "https://aws.amazon.com/bedrock/pricing/",
    priceList: priceList("AmazonBedrock"),
    checked: "2026-12-18",
  },
  novaLiteOutputInRegion: {
    usd: 2.75,
    per: "1M output tokens",
    unit: 1_000_000,
    source: "https://aws.amazon.com/bedrock/pricing/",
    priceList: priceList("AmazonBedrock"),
    checked: "2026-12-18",
  },
  transcribeBatch: {
    usd: 0.0001,
    per: "second of audio",
    unit: 1,
    source: "https://aws.amazon.com/transcribe/pricing/",
    priceList: priceList("transcribe"),
    checked: "2026-12-18",
    note: "Standard batch transcription, $0.006 per minute, billed in one-second increments with no minimum. The us-east-1 price list shows one rate from the first second with no lower tier.",
  },
  mediaConvertSd: {
    usd: 0.0075,
    per: "output minute",
    unit: 1,
    source: "https://aws.amazon.com/mediaconvert/pricing/",
    priceList: priceList("AWSElementalMediaConvert"),
    checked: "2026-12-18",
    note: "Basic tier, SD, AVC/H.264, up to 30 fps, single pass. Each output is billed for at least 10 seconds.",
  },
  mediaConvertHd: {
    usd: 0.015,
    per: "output minute",
    unit: 1,
    source: "https://aws.amazon.com/mediaconvert/pricing/",
    priceList: priceList("AWSElementalMediaConvert"),
    checked: "2026-12-18",
    note: "Basic tier, HD, AVC/H.264, up to 30 fps, single pass.",
  },
  mediaConvertFrameCapture: {
    usd: 0,
    per: "output minute",
    unit: 1,
    source: "https://aws.amazon.com/mediaconvert/pricing/",
    priceList: priceList("AWSElementalMediaConvert"),
    checked: "2026-12-18",
    verified: false,
    note: "Neither the MediaConvert pricing page nor the us-east-1 price list shows a separate line for frame capture outputs. Treat this as unconfirmed until a bill shows the charge.",
  },
  pollyNeural: {
    usd: 16,
    per: "1M characters",
    unit: 1_000_000,
    source: "https://aws.amazon.com/polly/pricing/",
    priceList: priceList("AmazonPolly"),
    checked: "2026-12-18",
  },
  guardrailContentFilter: {
    usd: 0.15,
    per: "1K text units",
    unit: 1_000,
    source: "https://aws.amazon.com/bedrock/pricing/",
    priceList: priceList("AmazonBedrock"),
    checked: "2026-12-18",
    note: "Content filters for text, standard and classic tiers. A text unit holds up to 1,000 characters.",
  },
  stepFunctionsStandard: {
    usd: 0.025,
    per: "1K state transitions",
    unit: 1_000,
    source: "https://aws.amazon.com/step-functions/pricing/",
    priceList: priceList("AmazonStates"),
    checked: "2026-12-18",
    note: "Standard workflows, $0.000025 per state transition. The first 4,000 transitions each month are free; this table ignores the free tier.",
  },
} satisfies Record<string, Price>;

export const usdToInr = {
  rate: 92.33,
  date: "2026-12-11",
  source: "https://www.federalreserve.gov/releases/h10/20261214/",
  checked: "2026-12-18",
  note: "Federal Reserve H.10 release of 14 December 2026, India rupees per US dollar for 11 December 2026.",
} as const;
