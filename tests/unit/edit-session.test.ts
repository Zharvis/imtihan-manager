import { expect, test } from "vitest";
import { createEditSession } from "../../src/client/lib/edit-session.js";

/** A session on an open page, which counts how often it loads again. */
function openSession() {
  let refreshes = 0;
  const session = createEditSession<string>(async () => {
    refreshes++;
  });
  const close = session.subscribe(() => {});
  return { ...session, close, refreshes: () => refreshes };
}

const ok = async () => {};
const fail = async () => {
  throw new Error("offline");
};

test("a save clears what was edited before it", async () => {
  const session = openSession();
  expect(session.hasUnsaved()).toBe(false);
  session.edited();
  expect(session.hasUnsaved()).toBe(true);

  expect(await session.save(ok)).toEqual({});
  expect(session.hasUnsaved()).toBe(false);
  expect(session.getState()).toEqual({ isSaving: false, error: null, saved: {} });
  expect(session.refreshes()).toBe(1);

  session.edited();
  expect(session.getState().saved).toBeNull();
});

test("an edit during a save stays unsaved", async () => {
  const session = openSession();
  const sending = Promise.withResolvers<void>();
  session.edited();
  const saving = session.save(() => sending.promise);
  session.edited();
  sending.resolve();
  expect(await saving).toBeNull();
  expect(session.hasUnsaved()).toBe(true);
  expect(session.getState().saved).toBeNull();
});

test("only one save runs at a time", async () => {
  const session = openSession();
  const sending = Promise.withResolvers<void>();
  let sent = 0;
  const first = session.save(() => {
    sent++;
    return sending.promise;
  });
  session.edited();
  expect(session.getState().isSaving).toBe(true);
  expect(
    await session.save(async () => {
      sent++;
    }),
  ).toBeNull();
  sending.resolve();
  await first;
  expect(sent).toBe(1);
  expect(await session.save(ok)).toEqual({});
});

test("a failed save keeps its error until the next save", async () => {
  const session = openSession();
  const sending = Promise.withResolvers<void>();
  session.edited();
  const saving = session.save(() => sending.promise);
  session.edited();
  sending.reject(new Error("offline"));
  expect(await saving).toBeNull();
  expect(session.hasUnsaved()).toBe(true);
  // A request can fail after the server saved it, so the rest is loaded again.
  expect(session.refreshes()).toBe(1);
  expect(session.getState().isSaving).toBe(false);

  session.edited();
  expect(session.getState().error?.message).toBe("offline");
  await session.save(ok);
  expect(session.getState().error).toBeNull();
});

test("leaving is unsafe until the server has confirmed", async () => {
  const session = openSession();
  const sending = Promise.withResolvers<void>();
  const checking = Promise.withResolvers<string>();
  session.edited();
  const saving = session.save(
    () => sending.promise,
    () => checking.promise,
  );
  expect(session.hasUnsaved()).toBe(true);
  sending.resolve();
  await expect.poll(session.hasUnsaved).toBe(false);
  expect(session.getState().isSaving).toBe(true);
  checking.resolve("fine");
  expect(await saving).toEqual({ check: "fine" });
  expect(session.getState().saved).toEqual({ check: "fine" });
});

test("a check counts only for what was saved", async () => {
  const session = openSession();
  const checking = Promise.withResolvers<string>();
  const saving = session.save(ok, () => checking.promise);
  session.edited();
  checking.resolve("fine");
  expect(await saving).toBeNull();
  expect(session.getState().saved).toBeNull();
});

test("a failed check leaves the edits saved", async () => {
  const session = openSession();
  session.edited();
  expect(
    await session.save(ok, () => Promise.reject(new Error("offline"))),
  ).toBeNull();
  expect(session.getState().error?.message).toBe("offline");
  expect(session.hasUnsaved()).toBe(false);

  expect(await session.save(fail)).toBeNull();
  expect(session.hasUnsaved()).toBe(true);
});

test("a save that ends after the page was left doesn't say to leave it", async () => {
  const session = openSession();
  const sending = Promise.withResolvers<void>();
  const saving = session.save(() => sending.promise);
  session.close();
  sending.resolve();
  expect(await saving).toBeNull();
  expect(session.refreshes()).toBe(1);
});

test("a failed save doesn't wait until the rest is loaded again", async () => {
  const session = createEditSession(() => new Promise(() => {}));
  session.subscribe(() => {});
  expect(await session.save(fail)).toBeNull();
  expect(session.getState().isSaving).toBe(false);
  expect(session.getState().error?.message).toBe("offline");
});

test("an edit while the rest is loaded again stays unsaved", async () => {
  const refreshing = Promise.withResolvers<void>();
  const session = createEditSession(() => refreshing.promise);
  session.subscribe(() => {});
  const saving = session.save(ok);
  await expect.poll(session.hasUnsaved).toBe(false);
  expect(session.getState().isSaving).toBe(true);
  session.edited();
  refreshing.resolve();
  expect(await saving).toBeNull();
  expect(session.hasUnsaved()).toBe(true);
});
