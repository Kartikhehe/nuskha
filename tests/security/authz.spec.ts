import { it, expect } from "vitest";
import { Amplify } from "aws-amplify";
import { fetchAuthSession, signIn, signOut } from "aws-amplify/auth";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const live = process.env.RUN_AUTHZ === "1";
it.skipIf(!live)(
  "enforces family roles, invitation state and scoped media for separate signed-in accounts",
  async () => {
    const cfg = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
    Amplify.configure(cfg);
    async function login(file: string) {
      console.info(
        "Signing in disposable test user",
        file.split("/").at(-1)?.split(".")[0],
      );
      const credentials = JSON.parse(readFileSync(file, "utf8"));
      await signIn({
        username: credentials.email,
        password: credentials.password,
        options: { authFlowType: "USER_SRP_AUTH" },
      });
      const session = await fetchAuthSession(),
        token = session.tokens!.idToken!.toString(),
        subject = session.tokens!.idToken!.payload.sub;
      await signOut();
      return {
        subject,
        op: async (name: string, input: object, verb = "mutation") => {
          const resp = await fetch(cfg.data.url, {
            method: "POST",
            headers: {
              authorization: token,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              query: verb + " Q($input:AWSJSON!){" + name + "(input:$input)}",
              variables: { input: JSON.stringify(input) },
            }),
          });
          const j = await resp.json();
          if (j.errors) throw Error(j.errors[0].message);
          return JSON.parse(j.data[name]);
        },
      };
    }
    const owner = await login(".qa/owner.json"),
      editor = await login(".qa/editor.json"),
      viewer = await login(".qa/viewer.json");
    console.info("Testing the sandbox family collection");
    const { id: familyId } = await owner.op("createFamily", {
      name: "Permission test kitchen",
      displayName: "QA Owner",
    });
    await expect(
      viewer.op("getFamily", { familyId }, "query"),
    ).rejects.toThrow();
    const upload = await owner.op("beginUpload", {
      title: "Permission check",
      cookName: "QA Cook",
      cookRelation: "Cook",
      languages: ["en-IN"],
      consent: true,
      mime: "video/mp4",
      duration: 268.59,
      bytes: readFileSync("public/sample/recording.mp4").length,
    });
    const id = upload.id;
    try {
      await owner.op("assignFamily", { id, familyId });
      await expect(viewer.op("openRecipe", { id }, "query")).rejects.toThrow();
      await expect(
        viewer.op("editRecipe", { id, revision: 0, title: "Private" }),
      ).rejects.toThrow();
      await expect(viewer.op("removeRecipe", { id })).rejects.toThrow();
      await expect(
        viewer.op("getMediaUrls", { id, keys: ["video"] }, "query"),
      ).rejects.toThrow();
      const revoked = await owner.op("createInvite", {
        familyId,
        role: "viewer",
      });
      await owner.op("revokeInvite", {
        familyId,
        id: createHash("sha256").update(revoked.token).digest("hex"),
      });
      await expect(
        viewer.op("acceptInvite", {
          token: revoked.token,
          displayName: "QA Viewer",
        }),
      ).rejects.toThrow();
      for (const [user, role] of [
        [editor, "editor"],
        [viewer, "viewer"],
      ] as const) {
        const link = await owner.op("createInvite", { familyId, role });
        await user.op("acceptInvite", {
          token: link.token,
          displayName: "QA " + role,
        });
        await expect(
          user.op("acceptInvite", {
            token: link.token,
            displayName: "Duplicate",
          }),
        ).rejects.toThrow();
        const packet = await user.op("openRecipe", { id }, "query");
        expect(packet.role).toBe(role);
        await expect(
          user.op("createInvite", { familyId, role: "owner" }),
        ).rejects.toThrow();
        await expect(user.op("removeRecipe", { id })).rejects.toThrow();
      }
      await expect(
        viewer.op("editRecipe", { id, revision: 0, title: "Viewer edit" }),
      ).rejects.toThrow("Recipe unavailable");
      await owner.op("changeMember", {
        familyId,
        memberId: viewer.subject,
        role: null,
      });
      await expect(viewer.op("openRecipe", { id }, "query")).rejects.toThrow();
      await expect(
        viewer.op("getFamily", { familyId }, "query"),
      ).rejects.toThrow();
    } finally {
      await owner.op("removeRecipe", { id });
    }
  },
  300000,
);
