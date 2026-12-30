import { beforeEach, expect, test, vi } from "vitest";

const env = vi.hoisted(() => ({
  ERROR_WEBHOOK_URL: undefined as string | undefined,
}));
vi.mock("../../src/server/env.js", () => ({ env }));

import { reportError } from "../../src/server/report-error.js";

const fetchMock = vi.fn(async () => new Response());
beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test("only logs without a webhook", () => {
  env.ERROR_WEBHOOK_URL = undefined;
  reportError(new Error("x"), "GET /api/a");
  expect(console.error).toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

test("sends one notice per kind of error, without its message", () => {
  env.ERROR_WEBHOOK_URL = "https://hooks.example.com/x";
  const cause = Object.assign(new Error("Key (Ayşe)"), { code: "23505" });
  const error = new Error("Failed query, params: Ayşe", { cause });
  for (const id of ["1", "2"]) {
    reportError(error, `PUT /api/students/${id}0000000-0000-4000-8000-000000000000`);
  }
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  const text = "Imtihan Manager: Error 23505 in PUT /api/students/:id";
  expect(JSON.parse(String(init.body))).toEqual({ text, content: text });
});
