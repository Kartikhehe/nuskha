import { expect, it } from "vitest";
import { roleAllows } from "./family";
it("maps each membership to its permitted actions", () => {
  expect(
    ["read", "edit", "manage"].map((a) =>
      roleAllows("viewer", a as "read" | "edit" | "manage"),
    ),
  ).toEqual([true, false, false]);
  expect(roleAllows("editor", "edit")).toBe(true);
  expect(roleAllows("editor", "manage")).toBe(false);
  expect(roleAllows("owner", "manage")).toBe(true);
  expect(roleAllows(undefined, "read")).toBe(false);
});
