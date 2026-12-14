import { buildApp } from "./app.js";
import { prisma } from "./db.js";
import { ensureRollingEventsForAllSeries } from "./series.js";

async function main() {
  const { app, config } = await buildApp();

  // Materialize rolling recurring events on startup and daily thereafter
  await ensureRollingEventsForAllSeries(config.rollingWeeks);
  const dailyTimer = setInterval(() => {
    void ensureRollingEventsForAllSeries(config.rollingWeeks).catch((err) => {
      app.log.error(err, "Failed rolling event materialization");
    });
  }, 24 * 60 * 60 * 1000);

  const shutdown = async () => {
    clearInterval(dailyTimer);
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  await app.listen({ port: config.port, host: config.host });
  console.log(`TeamPlaner API listening on http://${config.host}:${config.port}`);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
