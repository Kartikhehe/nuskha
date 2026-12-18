import { defineAuth } from "@aws-amplify/backend";
const rp = process.env.NEXT_PUBLIC_RP_ID;
export const auth = defineAuth({
  loginWith: {
    email: { otpLogin: true },
    ...(rp && {
      webAuthn: { relyingPartyId: rp, userVerification: "required" as const },
    }),
  },
  passwordlessOptions: { preferredChallenge: "EMAIL_OTP" },
});
