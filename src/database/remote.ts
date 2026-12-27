import { bridgeJSON } from "../bridge";
import { ddl, quote, type Column, type Output } from "./catalog";
import { engineOf, tableName, type Engine } from "./dialects";
import { readCatalog } from "./external-catalog";
export type Profile = { id: string; name: string; engine: string };
type Answer = { results: Output[]; ms: number; transaction: boolean };
/** A database reached through the local service, which keeps the credentials. */
export class RemoteDatabase {
  readonly engine: Engine;
  constructor(
    readonly profile: Profile,
    private request: (path: string, body: unknown) => Promise<any> = bridgeJSON,
  ) {
    this.engine = engineOf(profile.engine);
  }
  private post(path: string, data: object = {}) {
    return this.request(path, { profile: this.profile.id, ...data });
  }
  run(sql: string): Promise<Answer> {
    return this.post("/query", { sql });
  }
  /** Opens the connection when needed and reports an open transaction. */
  async state(): Promise<boolean> {
    return (await this.post("/state")).transaction;
  }
  async cancel() {
    await this.post("/cancel");
  }
  catalog() {
    return readCatalog(this.engine, async (sql) => (await this.run(sql)).results);
  }
  /** SQL Server has no command that returns the text of a table. */
  get describesTables() {
    return this.engine !== "sqlserver";
  }
  async definition(cols: Column[]): Promise<string> {
    if (this.engine === "postgresql") return ddl(cols);
    const table = cols[0].table_name;
    const { results } = await this.run(
      this.engine === "sqlite"
        ? "SELECT name, sql FROM sqlite_master WHERE type='table' AND name='" +
            table.replaceAll("'", "''") +
            "'"
        : "SHOW CREATE TABLE " + tableName(this.engine, cols[0]),
    );
    const text = results[0]?.rows[0]?.[1];
    if (typeof text !== "string")
      throw Error("Definição não encontrada para " + quote(table) + ".");
    return text + ";";
  }
}
