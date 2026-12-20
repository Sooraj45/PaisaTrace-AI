import handlers from "../generated/handlers.cjs";
export const config = { schedule: "* * * * *" };
export default async function checkMerchantTickets() {
  process.env.SAATHI_NETLIFY = "1";
  await handlers.tickets.processTicketAutomation();
  await handlers.tickets.processAutomaticPayments();
}
