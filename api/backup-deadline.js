const { QueueClient } = require("@vercel/queue");
const { processBackupDeadline } = require("./tickets");

const queue = new QueueClient();
module.exports = queue.handleNodeCallback(async ({ ticketId, handoffId }) => {
  if (process.env.SAATHI_APP === "ops") await processBackupDeadline(ticketId, handoffId);
});
