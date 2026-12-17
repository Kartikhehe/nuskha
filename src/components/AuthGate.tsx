"use client";
import { Authenticator } from "@aws-amplify/ui-react";
import "@aws-amplify/ui-react/styles.css";
import { useCallback, useEffect, useState } from "react";
import { configure, message } from "@/lib/client";
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState("loading"),
    [error, setError] = useState("");
  const load = useCallback(() => {
    configure()
      .then(() => setStatus("ready"))
      .catch((e) => {
        setStatus("error");
        setError(message(e));
      });
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  if (status !== "ready")
    return (
      <section className="page narrow">
        <h1>Your family notebook</h1>
        <p role="status">{status === "loading" ? "Opening sign-in…" : error}</p>
        {status === "error" && (
          <button onClick={load} className="btn">
            Try again
          </button>
        )}
      </section>
    );
  return (
    <div className="auth-wrap">
      <Authenticator
        loginMechanisms={["email"]}
        components={{
          Header: () => (
            <div className="auth-title">
              <p className="eyebrow">RASOI SHELF</p>
              <h2>Your family notebook.</h2>
              <p>Sign in to keep your recipes together.</p>
            </div>
          ),
        }}
      >
        {({ signOut, user }) => (
          <div key={user?.userId}>
            <div className="session-bar">
              <span>Private family notebook</span>
              <button onClick={signOut}>Sign out</button>
            </div>
            {children}
          </div>
        )}
      </Authenticator>
    </div>
  );
}
