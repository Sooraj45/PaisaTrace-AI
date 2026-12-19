const { QueueClient } = require("@vercel/queue");
const topic = "saathi-handoff-deadlines";

async function scheduleBackup(ticketId, handoff) {
  const queue = new QueueClient();
  await queue.send(topic, { ticketId, handoffId: handoff.id }, {
    delaySeconds: Math.max(0, Math.ceil((handoff.acceptDueAt - Date.now()) / 1000)),
    idempotencyKey: handoff.id,
  });
}

module.exports = { scheduleBackup };
