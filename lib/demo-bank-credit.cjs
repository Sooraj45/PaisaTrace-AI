// These fixed public walkthroughs have simulated receipts, never gateway evidence.
function example(suffix, receivedAt, note) {
  const referenceId = "DEMO-TX-8300" + suffix;
  const settlementId = "DEMO-SET-8300" + suffix;
  const paidAt = "2026-12-19T11:18:00+05:30";
  return {
    liveDemo:true, merchantId:"DEMO-BANK-WALKTHROUGH", merchant:"Sharma General Store (demo)", city:"Mumbai",
    reason:"Deduction unclear", note, referenceId,
    payment:{id:referenceId, settlementId, amount:650, method:"Card", status:"Success", paidAt},
    settlement:{id:settlementId, date:"2026-12-20", status:"Paid", gross:8450, expected:8450, net:8300,
      breakdown:{mdr:50, gst:0, refunds:100, chargebacks:0, holds:0, adjustment:0}},
    demoBankCredit:{settlementId, amount:8300, receivedAt,
      bankName:"Demo Bank", accountLast4:"2345", utr:"DEMO-UTR-8300-20261220" + suffix}
  };
}
const bankCreditExample = example("", "2026-12-20T08:03:00+05:30",
  "Demo walkthrough of a ₹650 card payment and the ₹8,300 batch credit. All bank receipt details are simulated.");
const bankCreditExamples = {
  "bank-credit-within-24h": bankCreditExample,
  "bank-credit-after-24h": example("-LATE", "2026-12-20T13:48:00+05:30",
    "Late bank credit demo. The simulated receipt shows ₹8,300 credited after the 24-hour window.")
};
module.exports = {bankCreditExample, bankCreditExamples};
