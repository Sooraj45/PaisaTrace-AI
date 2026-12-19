const { QueueClient } = require("@vercel/queue");
const { processBackupDeadline } = require("./tickets");

const queue = new QueueClient();
module.exports = queue.handleNodeCallback(async ({ ticketId, handoffId }) => {
  await processBackupDeadline(ticketId, handoffId);
});
