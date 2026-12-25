import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { connect } from "../server/connectors.mjs";
const config = process.env.SQL_STUDIO_CONFIG
  ? JSON.parse(await readFile(process.env.SQL_STUDIO_CONFIG, "utf8"))
  : {};
test(
  "conectores configurados executam consultas reais no servidor",
  { skip: !Object.keys(config.connections ?? {}).length },
  async () => {
    for (const [name, profile] of Object.entries(config.connections)) {
      const client = await connect(profile);
      try {
        const query =
          profile.engine === "sqlserver"
            ? "SELECT @@VERSION AS version"
            : profile.engine === "postgresql"
              ? "SELECT version() AS version"
              : "SELECT VERSION() AS version";
        const result = await client.execute(query);
        assert.equal(result[0].rows.length, 1, name);
        assert.ok(String(result[0].rows[0][0]).length, name);
        const duplicate = await client.execute("SELECT 1 AS x, 2 AS x");
        assert.deepEqual(
          duplicate[0].fields.map((f) => f.name),
          ["x", "x"],
          name,
        );
      } finally {
        await client.close();
      }
    }
  },
);
