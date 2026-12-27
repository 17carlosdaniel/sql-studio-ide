import { test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { challenges, feedback, matches } from "../src/challenges";
import { practiceSQL } from "../src/database/seeds";
test("todos os desafios executam com tipos e estado final reais", async () => {
  const reference = await PGlite.create(),
    attempt = await PGlite.create();
  try {
    expect(challenges.length).toBeGreaterThanOrEqual(50);
    for (const challenge of challenges) {
      for (const db of [reference, attempt]) {
        await db.exec(
          "ROLLBACK; DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
        );
        await db.exec(practiceSQL);
      }
      try {
        let expected, actual;
        if (challenge.verify) {
          await reference.exec(challenge.answer);
          expected = await reference.query(challenge.verify, [], {
            rowMode: "array",
          });
          await attempt.exec(challenge.answer);
          actual = await attempt.query(challenge.verify, [], {
            rowMode: "array",
          });
        } else {
          expected = await reference.query(challenge.answer, [], {
            rowMode: "array",
          });
          actual = await attempt.query(challenge.answer, [], {
            rowMode: "array",
          });
        }
        expect(
          feedback(actual, expected, challenge.unordered),
          challenge.title,
        ).toBe("");
        expect(challenge.steps.length, challenge.title).toBeGreaterThan(1);
      } catch (e) {
        throw Error(challenge.title + ": " + e);
      }
    }
  } finally {
    await Promise.allSettled([reference.close(), attempt.close()]);
  }
}, 90000);
test("correção respeita nulos, duplicatas, tipos, nomes e ordem", () => {
  const fields = [{ name: "x", dataTypeID: 25 }],
    result = (rows: unknown[][]) => ({ fields, rows });
  expect(
    matches(result([[null], [""], ["a"]]), result([["a"], [""], [null]]), true),
  ).toBe(true);
  expect(matches(result([["a"], ["a"]]), result([["a"], ["b"]]), true)).toBe(
    false,
  );
  expect(feedback(result([[null]]), result([[""]]))).toContain("NULL");
  expect(feedback(result([["a"], ["b"]]), result([["b"], ["a"]]))).toContain(
    "linha 1",
  );
  expect(feedback(result([["a"]]), result([["a"], ["a"]]))).toContain("2");
  expect(
    feedback({ fields: [{ name: "z", dataTypeID: 25 }], rows: [] }, result([])),
  ).toContain("deve se chamar");
  expect(
    feedback({ fields: [{ name: "x", dataTypeID: 23 }], rows: [] }, result([])),
  ).toContain("tipo");
});
