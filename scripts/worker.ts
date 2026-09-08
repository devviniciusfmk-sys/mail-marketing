// Send/queue worker entrypoint. Runs the long-lived loop that promotes due
// scheduled campaigns, then drains campaign_sends at the configured rate with
// retry/backoff (see src/lib/queue.ts). Wire: scheduling -> queue -> send -> events.
//
// Run with:  npx tsx scripts/worker.ts
// (package.json's `npm run worker` currently boots src/lib/queue.ts directly, which
//  self-starts the same loop; this file is the canonical, explicit entrypoint.)
import { startWorker, stopWorker } from "@/lib/queue";

function shutdown(signal: string) {
  console.log(`[worker] received ${signal} — shutting down`);
  stopWorker();
  // Give the current tick a moment to settle, then exit.
  setTimeout(() => process.exit(0), 500);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startWorker().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
