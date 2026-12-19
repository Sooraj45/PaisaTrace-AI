const { QueueClient } = require("@vercel/queue");
const topic = "saathi-handoff-deadlines";

async function scheduleBackup(ticketId, handoff) {
  // Netlify scans persisted deadlines in its scheduled function.
  if (process.env.SAATHI_NETLIFY) return;
  const queue = new QueueClient();
  await queue.send(topic, { ticketId, handoffId: handoff.id }, {
    delaySeconds: Math.max(0, Math.ceil((handoff.acceptDueAt - Date.now()) / 1000)),
    idempotencyKey: handoff.id,
  });
}

module.exports = { scheduleBackup };
