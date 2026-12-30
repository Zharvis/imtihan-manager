import { expect, test } from "vitest";
import { joinNames } from "../../src/client/lib/format.js";

test("keeps joined names in order, and leaves Turkish ones alone", () => {
  expect(joinNames(["Fen", "Işık"], " › ")).toBe("Fen › Işık");
  expect(joinNames(["الفقه", "الطهارة", "1"], " › ")).toBe(
    "الفقه \u200E› الطهارة \u200E› 1",
  );
  expect(joinNames(["الفقه", "Fen"], ", ")).toBe("الفقه\u200E, Fen");
});
