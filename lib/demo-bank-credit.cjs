// A fixed public walkthrough. Never use its receipt as gateway evidence.
const referenceId = "DEMO-TX-8300";
const settlementId = "DEMO-SET-8300";
const paidAt = "2026-12-19T11:18:00+05:30";
const bankCreditExample = {
  liveDemo:true, merchantId:"DEMO-BANK-WALKTHROUGH", merchant:"Sharma General Store (demo)", city:"Mumbai",
  reason:"Deduction unclear", note:"Demo walkthrough of a ₹650 card payment and the ₹8,300 batch credit. All bank receipt details are simulated.",
  referenceId, payment:{id:referenceId, settlementId, amount:650, method:"Card", status:"Success", paidAt},
  settlement:{id:settlementId, date:"2026-12-20", status:"Paid", gross:8450, expected:8450, net:8300,
    breakdown:{mdr:50, gst:0, refunds:100, chargebacks:0, holds:0, adjustment:0}},
  demoBankCredit:{settlementId, amount:8300, receivedAt:"2026-12-20T08:03:00+05:30",
    bankName:"Demo Bank", accountLast4:"2345", utr:"DEMO-UTR-8300-20261220"}
};
module.exports = {bankCreditExample};
