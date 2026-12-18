export const features = {
  emailCode: process.env.NEXT_PUBLIC_EMAIL_CODE !== "off",
  passkeys: Boolean(process.env.NEXT_PUBLIC_RP_ID),
  timeline: process.env.NEXT_PUBLIC_TIMELINE !== "off",
  family: process.env.NEXT_PUBLIC_FAMILY !== "off",
  account: process.env.NEXT_PUBLIC_ACCOUNT !== "off",
};
