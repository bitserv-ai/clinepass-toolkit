import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toUpstreamRequestBody,
  fromUpstreamResponseBody,
  transformStreamChunk,
} from "../src/transform.js";
import { validateChatCompletionBody } from "../src/validate.js";
import { resolveUpstreamModelId } from "../src/models.js";

test("resolveUpstreamModelId: thêm prefix cline-pass/ cho id ngắn", () => {
  assert.equal(resolveUpstreamModelId("glm-5.2"), "cline-pass/glm-5.2");
});

test("resolveUpstreamModelId: giữ nguyên nếu đã có prefix", () => {
  assert.equal(resolveUpstreamModelId("cline-pass/glm-5.2"), "cline-pass/glm-5.2");
});

test("resolveUpstreamModelId: model lạ vẫn được thêm prefix (forward best-effort)", () => {
  assert.equal(resolveUpstreamModelId("some-new-model"), "cline-pass/some-new-model");
});

test("toUpstreamRequestBody: convert max_tokens -> max_completion_tokens", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", max_tokens: 1000 });
  assert.equal(out.max_completion_tokens, 1000);
  assert.equal(out.max_tokens, undefined);
});

test("toUpstreamRequestBody: reasoning_effort 'max' -> 'xhigh'", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "max" });
  assert.equal(out.reasoning_effort, "xhigh");
});

test("toUpstreamRequestBody: reasoning_effort hợp lệ giữ nguyên", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "low" });
  assert.equal(out.reasoning_effort, "low");
});

test("toUpstreamRequestBody: reasoning_effort trim + lowercase", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "  HIGH " });
  assert.equal(out.reasoning_effort, "high");
});

test("toUpstreamRequestBody: reasoning_effort lạ thì loại bỏ", () => {
  const out = toUpstreamRequestBody({ model: "glm-5.2", reasoning_effort: "ultra" });
  assert.equal(out.reasoning_effort, undefined);
});

test("toUpstreamRequestBody: không đụng vào field khác", () => {
  const out = toUpstreamRequestBody({
    model: "glm-5.2",
    messages: [{ role: "user", content: "hi" }],
    temperature: 0.7,
  });
  assert.equal(out.temperature, 0.7);
  assert.deepEqual(out.messages, [{ role: "user", content: "hi" }]);
});

test("fromUpstreamResponseBody: bổ sung reasoning_content từ reasoning", () => {
  const out = fromUpstreamResponseBody({
    choices: [{ message: { content: "hi", reasoning: "vì..." } }],
  });
  assert.equal(out.choices[0].message.reasoning_content, "vì...");
  assert.equal(out.choices[0].message.reasoning, "vì..."); // giữ nguyên field gốc
});

test("fromUpstreamResponseBody: không crash nếu thiếu choices", () => {
  const out = fromUpstreamResponseBody({ foo: "bar" });
  assert.deepEqual(out, { foo: "bar" });
});

test("transformStreamChunk: bổ sung delta.reasoning_content", () => {
  const line = 'data: {"choices":[{"delta":{"reasoning":"suy nghĩ..."}}]}';
  const out = transformStreamChunk(line);
  const parsed = JSON.parse(out.slice(5));
  assert.equal(parsed.choices[0].delta.reasoning_content, "suy nghĩ...");
});

test("transformStreamChunk: giữ nguyên [DONE]", () => {
  assert.equal(transformStreamChunk("data: [DONE]"), "data: [DONE]");
});

test("transformStreamChunk: không phải dòng data thì giữ nguyên", () => {
  assert.equal(transformStreamChunk("event: ping"), "event: ping");
});

test("transformStreamChunk: JSON hỏng thì forward nguyên văn, không throw", () => {
  const bad = "data: {not valid json";
  assert.equal(transformStreamChunk(bad), bad);
});

test("validateChatCompletionBody: thiếu model", () => {
  const err = validateChatCompletionBody({ messages: [{ role: "user", content: "hi" }] });
  assert.ok(err?.message.includes("model"));
});

test("validateChatCompletionBody: thiếu messages", () => {
  const err = validateChatCompletionBody({ model: "glm-5.2" });
  assert.ok(err?.message.includes("messages"));
});

test("validateChatCompletionBody: messages rỗng", () => {
  const err = validateChatCompletionBody({ model: "glm-5.2", messages: [] });
  assert.ok(err?.message.includes("messages"));
});

test("validateChatCompletionBody: body hợp lệ -> null", () => {
  const err = validateChatCompletionBody({
    model: "glm-5.2",
    messages: [{ role: "user", content: "hi" }],
  });
  assert.equal(err, null);
});

test("validateChatCompletionBody: message thiếu role", () => {
  const err = validateChatCompletionBody({
    model: "glm-5.2",
    messages: [{ content: "hi" }],
  });
  assert.ok(err?.message.includes("role"));
});
