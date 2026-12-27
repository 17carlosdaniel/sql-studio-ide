import { sqliteConnection } from "./connectors.mjs";
const database = sqliteConnection(process.argv[2]);
process.on("message", async (message) => {
  try {
    if (message.close) {
      database.close();
      process.send({ id: message.id, value: true });
      return;
    }
    if (message.transaction) {
      process.send({ id: message.id, value: database.transaction() });
      return;
    }
    process.send({
      id: message.id,
      value: await database.execute(message.sql, message.params),
    });
  } catch (error) {
    process.send({ id: message.id, error: error.message });
  }
});
