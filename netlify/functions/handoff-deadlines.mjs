import handlers from "../generated/handlers.cjs";
export const config = { schedule: "* * * * *" };

export default async function processDeadlines() {
  process.env.SAATHI_NETLIFY = "1";
  await handlers.tickets.processDueHandoffs();
}
