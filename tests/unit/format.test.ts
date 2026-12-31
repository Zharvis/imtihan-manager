import { expect, test } from "vitest";
import { initials, joinNames } from "../../src/client/lib/format.js";

test("keeps joined names in order, and leaves Turkish ones alone", () => {
  expect(joinNames(["Fen", "Işık"], " › ")).toBe("Fen › Işık");
  expect(joinNames(["الفقه", "الطهارة", "1"], " › ")).toBe(
    "الفقه \u200E› الطهارة \u200E› 1",
  );
  expect(joinNames(["الفقه", "Fen"], ", ")).toBe("الفقه\u200E, Fen");
});

test("makes initials from the first and last word, with Turkish capitals", () => {
  expect(initials("Ali Can Yılmaz")).toBe("A\u200CY");
  expect(initials(" ibrahim  ışık ")).toBe("İ\u200CI");
  expect(initials("Ayşe (Öğretmen)")).toBe("A\u200CÖ");
  expect(initials("Ece")).toBe("E");
  expect(initials("someone@example.com")).toBe("S");
  expect(initials("")).toBe("");
});
