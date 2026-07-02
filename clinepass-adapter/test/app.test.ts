import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";

// Set env BEFORE importing app (config reads env at module load)
process.env.CLINE_API_KEY = "test-default-key";
process.env.UPSTREAM_MAX_RETRIES = "0"; // fast tests, skip retry backoff
process.env.STREAM_IDLE_TIMEOUT_MS = "40";
process.env.LOG_LEVEL = "error"; // silence logs during tests

const { app } = await import("../src/app.js");

const originalFetch = global.fetch;

after(() => {
  global.fetch = originalFetch;
});

function makeSseResponse(chunks: string[], options?: { close?: boolean }): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        if (options?.close !== false) controller.close();
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );
}

test("GET /health returns 200", async () => {
  const res = await app.request("/health");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
});

test("GET /v1/models returns all 10 models", async () => {
  const res = await app.request("/v1/models");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.length, 10);
  assert.ok(body.data.some((m: any) => m.id === "glm-5.2"));
});

test("POST /v1/chat/completions: missing messages -> 400", async () => {
  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: "glm-5.2" }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.ok(body.error.message.includes("messages"));
});

test("POST /v1/chat/completions: stream must be boolean", async () => {
  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
      stream: "true",
    }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error.message, /stream/);
});

test("POST /v1/chat/completions: max_tokens must be a positive integer", async () => {
  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
      max_tokens: null,
    }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error.message, /max_tokens/);
});

test("POST /v1/chat/completions: invalid reasoning_effort -> 400", async () => {
  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
      reasoning_effort: "turbo",
    }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error.message, /reasoning_effort/);
});

test("POST /v1/chat/completions: forwards correctly and converts reasoning response", async () => {
  global.fetch = mock.fn(async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.cline.bot/api/v1/chat/completions");
    const sentBody = JSON.parse(init.body as string);
    assert.equal(sentBody.model, "cline-pass/glm-5.2"); // prefix added correctly
    assert.equal(sentBody.max_completion_tokens, 500); // converted correctly
    assert.equal(sentBody.max_tokens, undefined);

    return new Response(
      JSON.stringify({
        choices: [{ message: { content: "hi", reasoning: "because X" } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as any;

  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer real-key" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
      max_tokens: 500,
    }),
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.choices[0].message.reasoning_content, "because X");

  global.fetch = originalFetch;
});

test("POST /v1/chat/completions: stream flushes final chunk without newline", async () => {
  global.fetch = mock.fn(async () => {
    return makeSseResponse([
      'data: {"choices":[{"delta":{"reasoning":"thinking"}}]}',
    ]);
  }) as any;

  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer real-key" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
      stream: true,
    }),
  });

  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /reasoning_content/);
  assert.match(text, /data: \[DONE\]/);
  global.fetch = originalFetch;
});

test("POST /v1/chat/completions: stream idle too long -> stream error + DONE", async () => {
  global.fetch = mock.fn(async () => {
    return makeSseResponse([
      'data: {"choices":[{"delta":{"content":"partial"}}]}\n\n',
    ], { close: false });
  }) as any;

  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer real-key" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
      stream: true,
    }),
  });

  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /upstream_stream_error/);
  assert.match(text, /data: \[DONE\]/);
  global.fetch = originalFetch;
});

test("POST /v1/chat/completions: upstream 401 -> forward status + message", async () => {
  global.fetch = mock.fn(async () => {
    return new Response(JSON.stringify({ error: { message: "Invalid API key" } }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }) as any;

  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer wrong-key" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
    }),
  });

  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error.message, "Invalid API key");

  global.fetch = originalFetch;
});

test("POST /v1/chat/completions: network error (fetch throw) -> 502", async () => {
  global.fetch = mock.fn(async () => {
    throw new Error("ECONNREFUSED");
  }) as any;

  const res = await app.request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer real-key" },
    body: JSON.stringify({
      model: "glm-5.2",
      messages: [{ role: "user", content: "hi" }],
    }),
  });

  assert.equal(res.status, 502);
  global.fetch = originalFetch;
});
