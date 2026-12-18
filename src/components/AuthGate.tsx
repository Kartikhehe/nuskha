"use client";
import { useEffect, useState } from "react";
import {
  confirmResetPassword,
  confirmSignIn,
  confirmSignUp,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from "aws-amplify/auth";
import { Hub } from "aws-amplify/utils";
import Link from "next/link";
import { configure } from "@/lib/client";
import { clearKitchen } from "@/lib/kitchen-cache";
import { features } from "@/config/features";

type Screen =
  | "email"
  | "password"
  | "register"
  | "verify"
  | "code"
  | "recover"
  | "newPassword";
function SignInForm({ complete }: { complete: () => void }) {
  const initial = features.emailCode ? "email" : "password";
  const [screen, setScreen] = useState<Screen>(initial),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState("");
  const [busy, setBusy] = useState(false),
    [wait, setWait] = useState(0),
    [notice, setNotice] = useState("");
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  function change(next: Screen) {
    setScreen(next);
    setNotice("");
    setCode("");
    setPassword("");
  }
  async function startCode() {
    const result = await signIn({
      username: email.trim(),
      options: { authFlowType: "USER_AUTH", preferredChallenge: "EMAIL_OTP" },
    });
    if (result.isSignedIn) {
      complete();
      return;
    }
    if (
      result.nextStep.signInStep ===
      "CONTINUE_SIGN_IN_WITH_FIRST_FACTOR_SELECTION"
    )
      await confirmSignIn({ challengeResponse: "EMAIL_OTP" });
    change("code");
    setWait(45);
  }
  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await action();
    } catch {
      setNotice(
        "We couldn’t complete that request. Check your details and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const newPassword = screen === "register" || screen === "newPassword";
  const showPassword = newPassword || screen === "password";
  const showCode = ["verify", "code", "newPassword"].includes(screen);
  const actionText = {
    email: "Get a code on email",
    password: "Sign in",
    register: "Create account",
    verify: "Verify email",
    code: "Sign in",
    recover: "Send reset code",
    newPassword: "Save new password",
  }[screen];
  async function submit() {
    const username = email.trim();
    if (screen === "email") {
      try {
        await startCode();
      } catch {
        change("code");
        setWait(45);
      }
      return;
    }
    if (screen === "password") {
      const result = await signIn({
        username,
        password,
        options: { authFlowType: "USER_SRP_AUTH" },
      });
      if (result.isSignedIn) {
        complete();
        return;
      }
      if (result.nextStep.signInStep === "CONFIRM_SIGN_UP") {
        change("verify");
        return;
      }
      if (result.nextStep.signInStep === "RESET_PASSWORD") {
        change("recover");
        return;
      }
      throw Error();
    }
    if (screen === "register") {
      try {
        await signUp({
          username,
          password,
          options: { userAttributes: { email: username } },
        });
      } catch (e) {
        if (!(e instanceof Error && e.name === "UsernameExistsException"))
          throw e;
      }
      change("verify");
      setWait(45);
      return;
    }
    if (screen === "verify") {
      await confirmSignUp({ username, confirmationCode: code });
      change(initial);
      setNotice("Email verified. Sign in to open your notebook.");
      return;
    }
    if (screen === "code") {
      const result = await confirmSignIn({ challengeResponse: code });
      if (!result.isSignedIn) throw Error();
      complete();
      return;
    }
    if (screen === "recover") {
      await resetPassword({ username });
      change("newPassword");
      setWait(45);
      return;
    }
    await confirmResetPassword({
      username,
      newPassword: password,
      confirmationCode: code,
    });
    change("password");
    setNotice("Password updated. Sign in to continue.");
  }
  return (
    <section className="page narrow">
      <div className="panel stack sign-in-panel">
        <p className="eyebrow">RASOI SHELF</p>
        <h1>
          {screen === "register"
            ? "Start your notebook."
            : screen === "recover" || screen === "newPassword"
              ? "Recover your account."
              : "Your family notebook."}
        </h1>
        {showCode && (
          <p>Enter the code sent to {email} if your address is eligible.</p>
        )}
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void act(submit);
          }}
        >
          <label>
            Email
            <input
              type="email"
              autoComplete="username"
              required
              readOnly={showCode}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {showCode && (
            <label>
              Email code
              <input
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6,8}"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.trim())}
              />
            </label>
          )}
          {showPassword && (
            <label>
              {screen === "newPassword" ? "New password" : "Password"}
              <input
                type="password"
                autoComplete={newPassword ? "new-password" : "current-password"}
                required
                minLength={newPassword ? 10 : undefined}
                pattern={
                  newPassword
                    ? "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{10,}"
                    : undefined
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {newPassword && (
                <small>
                  Use at least 10 characters, an uppercase letter, a lowercase
                  letter and a number.
                </small>
              )}
            </label>
          )}
          <button className="btn" disabled={busy}>
            {busy ? "Please wait…" : actionText}
          </button>
        </form>
        <div className="row">
          {showCode && (
            <button
              className="secondary"
              disabled={busy || wait > 0}
              onClick={() =>
                void act(async () => {
                  setWait(45);
                  if (screen === "code") {
                    await startCode();
                  } else if (screen === "verify") {
                    await resendSignUpCode({ username: email.trim() });
                  } else {
                    await resetPassword({ username: email.trim() });
                  }
                  setNotice("Check your inbox for a new code.");
                })
              }
            >
              {wait ? "Resend in " + wait + "s" : "Resend code"}
            </button>
          )}
          {screen === "email" && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => change("password")}
            >
              Use a password
            </button>
          )}
          {screen === "password" && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => change("recover")}
            >
              Forgot password?
            </button>
          )}
          {["email", "password"].includes(screen) && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => change("register")}
            >
              Create account
            </button>
          )}
          {screen !== initial && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => change(initial)}
            >
              Back to sign-in
            </button>
          )}
          {features.passkeys && screen === initial && (
            <button
              className="secondary"
              disabled={!email || busy}
              onClick={() =>
                void act(async () => {
                  const r = await signIn({
                    username: email.trim(),
                    options: {
                      authFlowType: "USER_AUTH",
                      preferredChallenge: "WEB_AUTHN",
                    },
                  });
                  if (!r.isSignedIn) throw Error();
                  complete();
                })
              }
            >
              Sign in with a passkey
            </button>
          )}
        </div>
        <p role="status">{notice}</p>
      </div>
    </section>
  );
}
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading"),
    [user, setUser] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      getCurrentUser()
        .then((u) => {
          if (active) setUser(u.userId);
        })
        .catch(() => {
          if (active) setUser("");
        });
    const off = Hub.listen("auth", ({ payload }) => {
      if (payload.event === "signedOut") {
        if (active) setUser("");
      } else if (payload.event === "signedIn") void refresh();
    });
    configure()
      .then(refresh)
      .then(() => active && setState("ready"))
      .catch(() => active && setState("error"));
    return () => {
      active = false;
      off();
    };
  }, [attempt]);
  if (state !== "ready")
    return (
      <section className="page narrow">
        <h1>Your family notebook</h1>
        <p role="status">
          {state === "loading"
            ? "Opening sign-in…"
            : "The notebook service is unavailable."}
        </p>
        {state === "error" && (
          <button
            className="btn"
            onClick={() => {
              setState("loading");
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        )}
      </section>
    );
  if (!user) return <SignInForm complete={() => setAttempt((n) => n + 1)} />;
  return (
    <div key={user}>
      <div className="session-bar">
        <span>Private family notebook</span>
        {features.family && <Link href="/app/family">Parivaar</Link>}
        {features.account && <Link href="/app/account">Account</Link>}
        <button
          onClick={() =>
            void clearKitchen()
              .then(() => signOut())
              .then(() => setUser(""))
              .catch(() => setAttempt((n) => n + 1))
          }
        >
          Sign out
        </button>
      </div>
      {children}
    </div>
  );
}
