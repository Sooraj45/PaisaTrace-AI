import tickets from "../../api/tickets.js";
export const config = { schedule: "* * * * *" };

export default async function processDeadlines() {
  process.env.SAATHI_NETLIFY = "1";
  await tickets.processDueHandoffs();
}
