import { describe, it, expect } from "vitest";
import { isAdmin } from "./reports";

describe("isAdmin", () => {
  it("accepts the admins group from AppSync's groups list or the token claim", () => {
    expect(isAdmin({ groups: ["admins"] })).toBe(true);
    expect(isAdmin({ claims: { "cognito:groups": ["admins"] } })).toBe(true);
    expect(isAdmin({ claims: { "cognito:groups": "family,admins" } })).toBe(
      true,
    );
  });
  it("refuses everyone else", () => {
    expect(isAdmin(undefined)).toBe(false);
    expect(isAdmin({ groups: null })).toBe(false);
    expect(isAdmin({ groups: ["notebook-service"] })).toBe(false);
    expect(isAdmin({ claims: { "cognito:groups": "administrators" } })).toBe(
      false,
    );
    expect(isAdmin({ groups: "admins-team" })).toBe(false);
  });
});
