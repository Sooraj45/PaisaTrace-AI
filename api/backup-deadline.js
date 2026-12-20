const { QueueClient } = require("@vercel/queue");
const queue = new QueueClient();
// Acknowledge outstanding Vercel deliveries. Netlify now runs all deadlines.
module.exports = queue.handleNodeCallback(async () => {});
