type Settlement = {
  id: string;
  gross: number;
  net: number;
  mdr?: number;
  gst?: number;
  refunds?: number;
  chargebacks?: number;
  holds?: number;
  adjustment?: number;
  reviewed?: boolean;
  status?: string;
};

type Ticket = { id: string; settlementId?: string; status: string };

const paise = (amount = 0) => Math.round(amount * 100);

export function checkSettlement(settlement: Settlement, tickets: Ticket[]) {
  const deductions = [settlement.mdr, settlement.gst, settlement.refunds, settlement.chargebacks, settlement.holds]
    .reduce<number>((total, amount) => total + paise(amount), 0);
  const expected = paise(settlement.gross) - deductions + paise(settlement.adjustment);
  const difference = expected - paise(settlement.net);
  const ticket = tickets.find(item => item.settlementId === settlement.id && ["Received", "Checking"].includes(item.status));
  const pending = settlement.status === "Pending" || settlement.status === "Scheduled";
  const review = !ticket && !pending && (difference !== 0 || (!settlement.reviewed && deductions !== 0));
  return { deductions: deductions / 100, expected: expected / 100, difference: difference / 100, ticket, pending, review };
}
