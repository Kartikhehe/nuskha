/** Each feature can be switched off at build time with NEXT_PUBLIC_<NAME>=off. */
const on = (value: string | undefined) => value !== "off";
export const features = {
  emailCode: on(process.env.NEXT_PUBLIC_EMAIL_CODE),
  passkeys: Boolean(process.env.NEXT_PUBLIC_RP_ID),
  timeline: on(process.env.NEXT_PUBLIC_TIMELINE),
  family: on(process.env.NEXT_PUBLIC_FAMILY),
  account: on(process.env.NEXT_PUBLIC_ACCOUNT),
  /** Voice answers from the cook through a /pucho link. */
  puchoVoice: on(process.env.NEXT_PUBLIC_PUCHO_VOICE),
  /** Grounded questions about a recipe. */
  ask: on(process.env.NEXT_PUBLIC_ASK),
  /** Full-screen cooking with read-aloud and timers. */
  cookMode: on(process.env.NEXT_PUBLIC_COOK_MODE),
  /** Kitchen kit and the learned measuring dictionary. */
  andaaz: on(process.env.NEXT_PUBLIC_ANDAAZ),
  /** Language, theme and Dadi mode controls. */
  preferences: on(process.env.NEXT_PUBLIC_PREFERENCES),
  /** "Report this page" on public pages and the reviewer page. */
  reports: on(process.env.NEXT_PUBLIC_REPORTS),
  /** Printable family cookbook with QR codes into the video. */
  cookbook: on(process.env.NEXT_PUBLIC_COOKBOOK),
  /** Service worker and recipes saved for use without a connection. */
  offline: on(process.env.NEXT_PUBLIC_OFFLINE),
};
