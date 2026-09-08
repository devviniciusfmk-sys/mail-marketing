import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
async function main() {
  const { startWorker, stopWorker } = await import("../src/lib/queue");
  const { prisma } = await import("../src/lib/db");
  process.on("SIGINT", stopWorker);
  process.on("SIGTERM", stopWorker);
  try { await startWorker(); } finally {
    const { getTransport } = await import("../src/lib/mailer");
    await getTransport().then(({ transport }) => transport.close()).catch(() => {});
    await prisma.$disconnect();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
