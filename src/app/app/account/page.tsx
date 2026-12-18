"use client";
import { useEffect, useState } from "react";
import {
  associateWebAuthnCredential,
  deleteWebAuthnCredential,
  fetchUserAttributes,
  listWebAuthnCredentials,
  signOut,
} from "aws-amplify/auth";
import { z } from "zod";
import { AuthGate } from "@/components/AuthGate";
import { cardSchema, message, request } from "@/lib/client";
import { features } from "@/config/features";
import { clearKitchen } from "@/lib/kitchen-cache";
const profileSchema = z.object({
  name: z.string(),
  language: z.enum(["en", "hi"]),
});
const exportSchema = z.object({
  recipe: z.record(z.string(), z.unknown()).optional(),
  files: z.array(z.object({ name: z.string(), url: z.url() })),
  cursor: z.string().nullable(),
});
function Account() {
  const [name, setName] = useState(""),
    [language, setLanguage] = useState<"en" | "hi">("en"),
    [email, setEmail] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [deleted, setDeleted] = useState(false);
  const [passkeys, setPasskeys] = useState<
    { credentialId?: string; friendlyCredentialName?: string }[]
  >([]);
  async function refreshKeys() {
    const rows = [];
    let nextToken: string | undefined;
    do {
      const r = await listWebAuthnCredentials({ pageSize: 20, nextToken });
      rows.push(...(r.credentials ?? []));
      nextToken = r.nextToken;
    } while (nextToken);
    setPasskeys(rows);
  }
  useEffect(() => {
    let live = true;
    Promise.all([
      request("getProfile", {}, profileSchema),
      fetchUserAttributes(),
    ])
      .then(([p, u]) => {
        if (live) {
          setName(p.name);
          setLanguage(p.language);
          setEmail(u.email ?? "");
          setLoaded(true);
        }
      })
      .catch((e) => {
        if (live) setNotice(message(e));
      });
    if (features.passkeys)
      void Promise.resolve()
        .then(refreshKeys)
        .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function exportData() {
    const [{ zipSync, strToU8 }, cards, profile, attributes] =
      await Promise.all([
        import("fflate"),
        request("shelf", {}, z.array(cardSchema)),
        request("getProfile", {}, profileSchema),
        fetchUserAttributes(),
      ]);
    const files: Record<string, Uint8Array> = {};
    files["account.json"] = strToU8(
      JSON.stringify(
        { profile, attributes, createdAt: new Date().toISOString() },
        null,
        2,
      ),
    );
    for (const card of cards.filter((card) => card.owned !== false)) {
      let cursor: string | null = null;
      const media = [];
      do {
        const page: z.infer<typeof exportSchema> = await request(
          "exportRecipe",
          { id: card.id, cursor },
          exportSchema,
        );
        if (page.recipe)
          files[card.id + "/recipe.json"] = strToU8(
            JSON.stringify(page.recipe, null, 2),
          );
        media.push(...page.files);
        cursor = page.cursor;
      } while (cursor);
      files[card.id + "/media.json"] = strToU8(
        JSON.stringify({ validForSeconds: 300, files: media }, null, 2),
      );
    }
    const archive = zipSync(files);
    const href = URL.createObjectURL(
      new Blob([Uint8Array.from(archive)], { type: "application/zip" }),
    );
    const a = document.createElement("a");
    a.href = href;
    a.download = "nuskha-account.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
    setNotice(
      "Your export is ready. Media links expire five minutes after issue.",
    );
  }
  return (
    <section className="page narrow stack">
      <p className="eyebrow">YOUR NOTEBOOK</p>
      <h1>Account.</h1>
      <p>{email}</p>
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await request("saveProfile", { name, language }, profileSchema);
            setNotice("Preferences saved.");
          });
        }}
      >
        <h2>Profile</h2>
        <label>
          Display name
          <input
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Preferred language
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value === "hi" ? "hi" : "en")}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
          </select>
        </label>
        <button className="btn" disabled={busy || !loaded}>
          Save preferences
        </button>
      </form>
      <section className="panel stack">
        <h2>Security</h2>
        {features.passkeys && (
          <>
            {passkeys.map((k) => (
              <p key={k.credentialId}>
                {k.friendlyCredentialName || "Passkey"}{" "}
                <button
                  className="secondary"
                  disabled={busy || !k.credentialId}
                  onClick={() =>
                    void run(async () => {
                      await deleteWebAuthnCredential({
                        credentialId: k.credentialId!,
                      });
                      await refreshKeys();
                    })
                  }
                >
                  Remove passkey
                </button>
              </p>
            ))}
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await associateWebAuthnCredential();
                  await refreshKeys();
                })
              }
            >
              Add a passkey
            </button>
          </>
        )}
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void run(() => clearKitchen().then(() => signOut({ global: true })))
          }
        >
          Sign out of all devices
        </button>
      </section>
      <section className="panel stack">
        <h2>Your data</h2>
        <p>
          Download your account, recipes and a manifest of private media links.
          Save the media you want to keep before deleting your account.
        </p>
        <button
          className="secondary"
          disabled={busy || deleted}
          onClick={() => void run(exportData)}
        >
          Export my data
        </button>
      </section>
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await request(
              "eraseAccount",
              { confirmation },
              z.object({ accepted: z.literal(true) }),
            );
            await clearKitchen();
            setDeleted(true);
            setNotice(
              "Deletion requested. Your private recordings and recipes will be removed before your sign-in is deleted. You can close this page.",
            );
          });
        }}
      >
        <h2>Delete account</h2>
        <p>
          This permanently removes your account, recordings and recipes. Active
          processing jobs may take time to finish.
        </p>
        <label>
          Type DELETE to confirm
          <input
            value={confirmation}
            autoComplete="off"
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
        <button
          className="secondary"
          disabled={busy || deleted || confirmation !== "DELETE"}
        >
          Delete my account
        </button>
      </form>
      <p role="status">{notice}</p>
    </section>
  );
}
export default function Page() {
  return (
    <AuthGate>
      {features.account ? (
        <Account />
      ) : (
        <section className="page">
          <h1>Account settings unavailable</h1>
        </section>
      )}
    </AuthGate>
  );
}
