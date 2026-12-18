export const features = {
  emailCode: process.env.NEXT_PUBLIC_EMAIL_CODE !== "off",
  passkeys: Boolean(process.env.NEXT_PUBLIC_RP_ID),
  family: process.env.NEXT_PUBLIC_FAMILY !== "off",
  account: process.env.NEXT_PUBLIC_ACCOUNT !== "off",
};
