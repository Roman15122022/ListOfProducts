import { afterEach, expect, it, vi } from "vitest";
import worker, { answerRequest } from "../../../worker/src/index";
import { parseAnswer } from "./model";

const payload = {
  task: "offers",
  language: "uk",
  question: "",
  context: "{}",
  media: { mimeType: "image/jpeg", data: "YWJj" },
};
const environment = {
  APP_ORIGIN: "https://example.org",
  ASSISTANT_PASSWORD: "test",
  GEMINI_API_KEY: "testing",
};
const answer = {
  title: "Акції",
  message: "",
  products: [{ name: " Хліб ", quantity: 1, unit: "pcs", note: "" }],
};
afterEach(() => {
  vi.unstubAllGlobals();
});
it("refuses untrusted origins or missing credentials before processing media", async () => {
  for (const [origin, status] of [
    ["https://other.example", 403],
    [environment.APP_ORIGIN, 401],
  ] as const) {
    const request = new Request("https://worker.example", {
      method: "POST",
      headers: { Origin: origin },
    });
    expect((await worker.fetch(request, environment)).status).toBe(status);
  }
});
it("rejects invalid requests and missing server configuration", async () => {
  expect(
    (await answerRequest(JSON.stringify({ ...payload, task: "unknown" }), environment)).status,
  ).toBe(400);
  expect(
    (
      await answerRequest(
        JSON.stringify({ ...payload, media: { mimeType: "text/html", data: "abc" } }),
        environment,
      )
    ).status,
  ).toBe(400);
  expect((await answerRequest(JSON.stringify(payload), {})).status).toBe(503);
});
it("forwards the photo and returns only a validated answer", async () => {
  const generate = vi.fn(async (_url: string, options: RequestInit) => {
    expect(JSON.parse(String(options.body)).contents[0].parts[1].inlineData).toEqual(payload.media);
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] });
  });
  vi.stubGlobal("fetch", generate);
  const request = new Request("https://worker.example", {
    method: "POST",
    headers: { Origin: environment.APP_ORIGIN, Authorization: "Bearer test" },
    body: JSON.stringify(payload),
  });
  const response = await worker.fetch(request, environment);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(parseAnswer(answer));
  expect(generate).toHaveBeenCalledOnce();
});
it("rejects malformed model output and surfaces quota failures without retrying", async () => {
  expect(() =>
    parseAnswer({ ...answer, products: [{ ...answer.products[0], quantity: -1 }] }),
  ).toThrow();
  const generate = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", generate);
  for (const status of [502, 429])
    expect((await answerRequest(JSON.stringify(payload), environment)).status).toBe(status);
  expect(generate).toHaveBeenCalledTimes(2);
});
