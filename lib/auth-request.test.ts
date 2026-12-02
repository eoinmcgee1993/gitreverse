import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { getAuthenticatedUser, getBearerToken } from "./auth-request";
import { isPremiumFromRequest } from "./subscriber";

function requestWithToken(token?: string, subscriberEmail?: string): NextRequest {
  const headers = new Headers();
  if (token) headers.set("authorization", "Bearer " + token);
  if (subscriberEmail) headers.set("x-subscriber-email", subscriberEmail);
  return new NextRequest("https://example.test/api/private", { headers });
}

test("rejects a payload-only forged JWT when Supabase verification is unavailable", async () => {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  try {
    const payload = Buffer.from(JSON.stringify({ sub: "attacker-controlled-user", email: "attacker@example.test" })).toString("base64url");
    const forgedToken = "e30." + payload + ".not-a-valid-signature";
    assert.equal(await getAuthenticatedUser(requestWithToken(forgedToken)), null);
  } finally {
    if (oldUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = oldKey;
  }
});

test("rejects requests without a bearer token", async () => {
  assert.equal(getBearerToken(requestWithToken()), null);
  assert.equal(await getAuthenticatedUser(requestWithToken()), null);
});

test("does not grant premium access from a caller-supplied subscriber email header", async () => {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  try {
    assert.equal(
      await isPremiumFromRequest(requestWithToken(undefined, "victim@example.test")),
      false
    );
  } finally {
    if (oldUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = oldKey;
  }
});
