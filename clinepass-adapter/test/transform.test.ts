import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toUpstreamRequestBody,
  fromUpstreamResponseBody,
  transformStreamChunk,
} from "../src/transform.js";
import { validateChatCompletionBody } from "../src/validate.js";
import { resolveUpstreamModelId } from "../src/models.js";

test("resolveUpstreamModelId: adds cline-pass/ prefix for short id", () => {
  assert.equal(resolveUpstreamModelId("glm-5.2"), "cline-pass/glm-5.2");
});

test("resolveUpstreamModelId: keeps id when prefix already present", () => {
  assert.equal(resolveUpstreamModelId("cline-pass/glm-5.2"), "cline-pass/glm-5.2");
});

test("resolveUpstreamModelId: unknown model still gets prefix (best-effort forward)", () => {
  assert.equal(resolveUpstreamModelId("some-new-model"), "cline-pass/some-new-model");
});

test("toUpstreamRequestBody: converts max_tokens -> max_completion_tokens", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", max_tokens: 1000 });
  assert.equal(out.max_completion_tokens, 1000);
  assert.equal(out.max_tokens, undefined);
});

test("toUpstreamRequestBody: reasoning_effort 'max' -> 'xhigh'", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "max" });
  assert.equal(out.reasoning_effort, "xhigh");
});

test("toUpstreamRequestBody: valid reasoning_effort unchanged", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "low" });
  assert.equal(out.reasoning_effort, "low");
});

test("toUpstreamRequestBody: reasoning_effort trim + lowercase", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "  HIGH " });
  assert.equal(out.reasoning_effort, "high");
});

test("toUpstreamRequestBody: unknown reasoning_effort removed", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "ultra" });
  assert.equal(out.reasoning_effort, undefined);
});

test("toUpstreamRequestBody: does not touch other fields", () => {
  const out = toUpstreamRequestBody({
    model: "glm-5.2",
    messages: [{ role: "user", content: "hi" }],
    temperature: 0.7,
  });
  assert.equal(out.temperature, 0.7);
  assert.deepEqual(out.messages, [{ role: "user", content: "hi" }]);
});

test("fromUpstreamResponseBody: adds reasoning_content from reasoning", () => {
  const out = fromUpstreamResponseBody({
    choices: [{ message: { content: "hi", reasoning: "because..." } }],
  });
  assert.equal(out.choices[0].message.reasoning_content, "because...");
  assert.equal(out.choices[0].message.reasoning, "because..."); // keep original field
});

test("fromUpstreamResponseBody: does not crash when choices missing", () => {
  const out = fromUpstreamResponseBody({ foo: "bar" });
  assert.deepEqual(out, { foo: "bar" });
});

test("transformStreamChunk: adds delta.reasoning_content", () => {
  const line = 'data: {"choices":[{"delta":{"reasoning":"thinking..."}}]}';
  const out = transformStreamChunk(line);
  const parsed = JSON.parse(out.slice(5));
  assert.equal(parsed.choices[0].delta.reasoning_content, "thinking...");
});

test("transformStreamChunk: keeps [DONE] unchanged", () => {
  assert.equal(transformStreamChunk("data: [DONE]"), "data: [DONE]");
});

test("transformStreamChunk: non-data line unchanged", () => {
  assert.equal(transformStreamChunk("event: ping"), "event: ping");
});

test("transformStreamChunk: invalid JSON forwarded as-is, no throw", () => {
  const bad = "data: {not valid json";
  assert.equal(transformStreamChunk(bad), bad);
});

test("validateChatCompletionBody: missing model", () => {
  const err = validateChatCompletionBody({ messages: [{ role: "user", content: "hi" }] });
  assert.ok(err?.message.includes("model"));
});

test("validateChatCompletionBody: missing messages", () => {
  const err = validateChatCompletionBody({ model: "glm-5.2" });
  assert.ok(err?.message.includes("messages"));
});

test("validateChatCompletionBody: empty messages", () => {
  const err = validateChatCompletionBody({ model: "glm-5.2", messages: [] });
  assert.ok(err?.message.includes("messages"));
});

test("validateChatCompletionBody: valid body -> null", () => {
  const err = validateChatCompletionBody({
    model: "glm-5.2",
    messages: [{ role: "user", content: "hi" }],
  });
  assert.equal(err, null);
});

test("validateChatCompletionBody: message missing role", () => {
  const err = validateChatCompletionBody({
    model: "glm-5.2",
    messages: [{ content: "hi" }],
  });
  assert.ok(err?.message.includes("role"));
});
