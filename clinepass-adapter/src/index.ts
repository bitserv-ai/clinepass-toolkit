import { serve } from "@hono/node-server";
import { app, config, logger } from "./app.js";

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  logger.info("ClinePass adapter đang chạy", { port: info.port, upstream: config.upstreamBase });
  console.log(`Point opencode / 9router / Codex base URL to http://localhost:${info.port}/v1`);
});

// Graceful shutdown: đóng server sạch khi nhận Ctrl+C hoặc SIGTERM (docker stop...)
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    logger.info(`Nhận ${signal}, đang tắt server...`);
    server.close(() => {
      logger.info("Server đã tắt sạch.");
      process.exit(0);
    });
    // Nếu không tắt được trong 5s thì force exit
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
