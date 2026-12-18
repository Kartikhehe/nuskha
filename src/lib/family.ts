import { z } from "zod";
import { KitSchema } from "./andaaz";
export const roleSchema = z.enum(["owner", "editor", "viewer"]);
export type FamilyRole = z.infer<typeof roleSchema>;
export const familyInfo = z.object({
  id: z.uuid(),
  name: z.string(),
  role: roleSchema,
});
export const familyDetail = familyInfo.extend({
  members: z.array(
    z.object({ id: z.string(), label: z.string(), role: roleSchema }),
  ),
  invites: z.array(
    z.object({ id: z.string(), role: roleSchema, expires: z.number() }),
  ),
  cooks: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      relation: z.string(),
      languages: z.array(z.string()),
    }),
  ),
  kit: KitSchema.optional(),
});
export const roleAllows = (
  role: FamilyRole | undefined,
  action: "read" | "edit" | "manage",
) =>
  !!role &&
  (action === "read" ||
    role === "owner" ||
    (role === "editor" && action === "edit"));
