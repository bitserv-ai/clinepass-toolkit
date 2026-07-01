import { test } from "node:test";
import assert from "node:assert/strict";

delete process.env.CLINE_API_KEY;
process.env.LOG_LEVEL = "error";

const { app } = await import("../src/app.js");

test("POST /v1/chat/completions: không có key nào cả -> 401", async () => {
  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
    }),
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.match(body.error.message, /Missing ClinePass API key/);
});
