import { serve } from "@hono/node-server";
import { app, config, logger } from "./app.js";

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  logger.info("ClinePass adapter running", {
    host: config.host,
    port: info.port,
    upstream: config.upstreamBase,
  });
  const recommendedHost = config.host === "0.0.0.0" ? "localhost" : config.host;
  console.log(`Point opencode / 9router / Codex base URL to http://${recommendedHost}:${info.port}/v1`);
});

// Graceful shutdown: close server cleanly on Ctrl+C or SIGTERM (docker stop...)
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    logger.info(`Received ${signal}, shutting down server...`);
    server.close(() => {
      logger.info("Server shut down cleanly.");
      process.exit(0);
    });
    // Force exit if shutdown does not complete within 5s
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
