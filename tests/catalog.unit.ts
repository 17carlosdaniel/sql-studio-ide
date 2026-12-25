import { test, expect } from "vitest";
import { quote, csv } from "../src/database/catalog";
test("identificadores e células CSV", () => {
  expect(quote('A"B')).toBe('"A""B"');
  expect(
    csv({
      fields: [{ name: "dado", dataTypeID: 25 }],
      rows: [["=1+1"], ['a,"b'], [null]],
    }),
  ).toBe('"dado"\r\n"\'=1+1"\r\n"a,""b"\r\n"NULL"');
});
