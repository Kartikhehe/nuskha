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
  // Reviewers who read "Report this page" reports. Membership is added by
  // hand with the AWS CLI; nobody can join it from the app.
  groups: ["admins"],
});
