// Store only fields needed to trace this case. Bank data comes exclusively from
// the scoped evidence service. A merchant can attach a payment record only.
const money = value => Number.isFinite(value) && value >= 0 && value <= 1e8 &&
  Math.abs(value * 100 - Math.round(value * 100)) < 0.00001;
const reference = value => typeof value === "string" && /^[a-zA-Z0-9:_-]{1,80}$/.test(value);
const instant = value => typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
const date = value => instant(value) || typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
const label = value => typeof value === "string" && /^[\p{L}][\p{L}\p{M} .&/-]{0,49}$/u.test(value);
function paymentRecord(payment, ref, settlementId) {
  if (!payment || !reference(payment.id) || (payment.id !== ref && !(ref === settlementId && payment.settlementId === settlementId)) ||
      (settlementId && payment.settlementId && payment.settlementId !== settlementId) ||
      !money(payment.amount) || !label(payment.status)) return;
  return { id:payment.id, amount:payment.amount, status:payment.status,
    ...(label(payment.method) && {method:payment.method}),
    ...(date(payment.createdAt) && {createdAt:payment.createdAt}),
    ...(instant(payment.paidAt) && {paidAt:payment.paidAt}) };
}
function verifiedTrace(proof, ticket) {
  const s = proof.settlement;
  if (!s || (ticket.settlementId && s.id && ticket.settlementId !== s.id) ||
      !money(s.gross) || !money(s.net) || !label(s.status)) return;
  const breakdown = {};
  for (const key of ["mdr","gst","refunds","chargebacks","holds","adjustment"]) {
    if (money(s[key])) breakdown[key] = s[key];
  }
  const id = reference(s.id) ? s.id : ticket.settlementId;
  const payment = paymentRecord(proof.payment, proof.reference, id);
  const bank = proof.bankCredit;
  // Receipt of a batch is distinct from receipt of a correction payment.
  const bankCredit = bank && id && bank.settlementId === id && money(bank.amount) && instant(bank.receivedAt) &&
    Date.parse(bank.receivedAt) <= Date.parse(proof.verifiedAt) ? {
      amount:bank.amount, receivedAt:bank.receivedAt,
      ...(reference(bank.utr) && {utr:bank.utr}), ...(label(bank.bankName) && {bankName:bank.bankName}),
      ...(typeof bank.accountLast4 === "string" && /^\d{4}$/.test(bank.accountLast4) && {accountLast4:bank.accountLast4})
    } : undefined;
  return { checkedAt:proof.verifiedAt, settlement:{id, gross:s.gross, net:s.net, status:s.status,
    ...(date(s.date) && {date:s.date}), breakdown}, payment, bankCredit };
}
module.exports = { paymentRecord, verifiedTrace };
