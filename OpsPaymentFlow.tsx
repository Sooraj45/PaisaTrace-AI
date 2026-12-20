import React from "react";
import { ArrowDownLeft, CheckCircle2, CircleAlert, Clock3, Landmark, ReceiptText, Route } from "lucide-react";
import { checkSettlement } from "./settlementCheck";
import { useHandoffClock } from "./useHandoffDeadlines";

const formatMoney = new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",maximumFractionDigits:2,minimumFractionDigits:0});
const formatDay = new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
const formatTime = new Intl.DateTimeFormat("en-IN",{hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"});
const day = 86_400_000;
const items = [
  ["mdr","Processing fee (MDR)","Fee for processing digital payments"],
  ["gst","GST","Tax recorded on the processing fee"],
  ["refunds","Refunds","Money returned to customers"],
  ["chargebacks","Chargebacks","Payments reversed through a dispute"],
  ["holds","Holds","Funds held back from this settlement"],
] as const;
type LineItems = Partial<Record<typeof items[number][0] | "adjustment",number>>;
export type CaseSettlement = LineItems & {id?:string;merchantId?:string;date?:string;gross:number;net:number;status:string;breakdown?:LineItems};
export type CasePayment = {id:string;amount:number;method?:string;status:string;createdAt?:string;paidAt?:string};
export type VerifiedTrace = {checkedAt:string;settlement:CaseSettlement;payment?:CasePayment;
  bankCredit?:{amount:number;receivedAt:string;utr?:string;bankName?:string;accountLast4?:string}};
export type DemoBankCredit = NonNullable<VerifiedTrace["bankCredit"]> & {settlementId:string};
type Case = {id:string;merchant:string;amount:number;referenceId?:string;settlementId?:string;liveDemo?:boolean;
  adjusted?:number;payment?:CasePayment;verifiedTrace?:VerifiedTrace;demoBankCredit?:DemoBankCredit};
type Props = {ticket:Case;settlement?:CaseSettlement;payments:CasePayment[];shared:boolean;requestEvidence?:()=>void};
type Tone = "good"|"bad"|"wait";
const known = (n:unknown):n is number => typeof n === "number" && Number.isFinite(n);
const money = (n?:number) => known(n) ? formatMoney.format(n) : "Unknown";
function when(value?:string) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Unknown";
  return formatDay.format(new Date(value)) + (value.includes("T") ? " · "+formatTime.format(new Date(value))+" IST" : "");
}
const succeeded = (s?:string) => /^(success|successful|succeeded|captured|paid|settled|processed)$/i.test(s || "");
const failed = (s?:string) => /^(failed|declined|reversed|refunded|chargeback|cancelled)$/i.test(s || "");
function Marker({tone,children}:{tone:Tone;children:React.ReactNode}) {
  const Icon = tone === "good" ? CheckCircle2 : tone === "bad" ? CircleAlert : Clock3;
  return <span className={"oc-mark oc-"+tone}><Icon size={14}/>{children}</span>;
}
function Facts({rows}:{rows:[string,React.ReactNode][]}) {
  return <dl className="oc-trace-facts">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export default function OpsPaymentFlow({ticket,settlement,payments,shared,requestEvidence}:Props) {
  const verified = ticket.verifiedTrace;
  const s = verified?.settlement || settlement;
  const ref = ticket.referenceId;
  const payment = verified ? verified.payment : ticket.payment || payments.find(p=>p.id===ref) || (payments.length===1 ? payments[0] : undefined);
  const demoBank = shared && ticket.liveDemo && !verified && ticket.demoBankCredit && ticket.demoBankCredit.settlementId===s?.id
    ? ticket.demoBankCredit : undefined;
  const bank = verified?.bankCredit || demoBank;
  const source = demoBank ? "Demo walkthrough · Simulated bank receipt" : verified ? "Verified gateway and bank records" : shared ? ticket.liveDemo ? "Merchant-submitted demo records" : "Merchant-submitted records" : "Demo workspace records";
  const entries = verified || shared ? s?.breakdown : s;
  const complete = s && entries && known(s.gross) && known(s.net) && items.every(([key])=>known(entries[key])) &&
    (known(entries.adjustment) || (!shared && !verified && entries.adjustment === undefined));
  // Shared ticket credits change the current net. Compare the original snapshot
  // to its original fee lines and show the ticket credit separately.
  const credit = !verified && shared && settlement && known(ticket.adjusted) ? ticket.adjusted : 0;
  const originalNet = s && known(s.net) ? (Math.round(s.net*100)-Math.round(credit*100))/100 : undefined;
  const calc = complete && known(originalNet) ? checkSettlement({...s,...entries,id:s.id || "",net:originalNet},[]) : undefined;
  const paid = succeeded(payment?.status);
  const paidAt = paid && payment?.paidAt ? Date.parse(payment.paidAt) : NaN;
  const due = paidAt + day;
  const now = useHandoffClock(Number.isFinite(due) ? [due] : []);
  const bankAt = bank ? Date.parse(bank.receivedAt) : NaN;
  const elapsed = bankAt-paidAt;
  const timing = Number.isFinite(elapsed) && elapsed >= 0 ? (elapsed <= day ? "Credited within 24 hours" : "Credited after 24 hours") :
    Number.isFinite(elapsed) ? "Check the sequence of timestamps" :
    Number.isFinite(due) ? (now >= due ? "24 hours elapsed · credit unconfirmed" : "Within 24 hours · credit unconfirmed") : "Timing unconfirmed";
  const bankGap = bank && s ? (Math.round(s.net*100)-Math.round(bank.amount*100))/100 : undefined;
  const settlementGap = calc && !calc.pending ? calc.difference : 0;
  const needsEvidence = !s || !complete || !bank;
  return <section className="oc-card oc-trace" aria-label="Payment journey">
    <header><h2><Route size={19}/>Payment journey</h2><small>{source}</small></header>
    <ol className="oc-journey">
      <li><h3><ArrowDownLeft size={16}/>Customer payment</h3>
        <Marker tone={paid ? "good" : failed(payment?.status) ? "bad" : "wait"}>{payment?.status || (payments.length ? "Multiple payments" : "Awaiting payment record")}</Marker>
        <Facts rows={payment ? [["Payment ID",payment.id],["Payment amount",money(payment.amount)],["Method",payment.method || "Unknown"],["Payment date",when(payment.paidAt || payment.createdAt)]] :
          [["Payment reference",ref && ref!==ticket.settlementId ? ref : "Not supplied"],["Linked payments",payments.length || "None available"]]} />
      </li>
      <li><h3><ReceiptText size={16}/>Settlement</h3>
        <Marker tone={failed(s?.status) || settlementGap ? "bad" : succeeded(s?.status) ? "good" : "wait"}>{settlementGap>0 ? "Net below expected" : settlementGap<0 ? "Net above expected" : s?.status || "Awaiting settlement record"}</Marker>
        <Facts rows={[["Settlement ID",s?.id || ticket.settlementId || "Not supplied"],["Settlement date",when(s?.date)],["Batch gross",money(s?.gross)],["Batch net",money(s?.net)]]}/>
      </li>
      <li><h3><Landmark size={16}/>Merchant bank</h3>
        <Marker tone={bank ? bankGap ? "bad" : "good" : "wait"}>{bank ? bankGap ? "Credit differs from net" : demoBank ? "Demo credit confirmed" : "Credit confirmed" : "Credit unconfirmed"}</Marker>
        <Facts rows={[["Bank credit for batch",bank ? money(bank.amount) : "Unknown"],["Credited on",when(bank?.receivedAt)],["Destination",bank && (bank.bankName || bank.accountLast4) ? [bank.bankName,bank.accountLast4 && "•••• "+bank.accountLast4].filter(Boolean).join(" ") : "Not on record"],["Bank reference (UTR)",bank?.utr || "Not on record"]]}/>
        {bankGap!==undefined && bankGap!==0 && <p>Bank credit is {money(Math.abs(bankGap))} {bankGap>0 ? "below" : "above"} the settlement net.</p>}
      </li>
    </ol>
    <div className="oc-timing"><Clock3 size={16}/><strong>24-hour bank credit check</strong>
      <Marker tone={Number.isFinite(elapsed) ? elapsed>=0 && elapsed<=day ? "good" : "bad" : "wait"}>{timing}</Marker>
      <small>{Number.isFinite(due) ? "24 hours from the payment · "+when(new Date(due).toISOString()) : "An exact payment time and a bank credit timestamp are needed to check the 24-hour window."}</small>
    </div>
    <div className="oc-slip"><h3>Deduction breakdown</h3>
      {!s ? <p>{known(ticket.amount) && ticket.amount>0 ? money(ticket.amount)+" is the disputed amount on this ticket. " : ""}There is no matching settlement record for {ticket.merchant}. The reason for the deduction is unconfirmed.</p> :
        <>
          <div className="oc-ledger-row"><span>Gross settlement</span><strong>{money(s.gross)}</strong></div>
          {items.map(([key,label,description])=><div className="oc-ledger-row" key={key}><span>{label}<small>{description}</small></span><strong>{entries?.[key] ? "−" : ""}{money(entries?.[key])}</strong></div>)}
          <div className="oc-ledger-row"><span>Settlement adjustments<small>Credits recorded in the settlement calculation</small></span><strong>{entries?.adjustment ? "+" : ""}{money(!shared && !verified && entries?.adjustment===undefined ? 0 : entries?.adjustment)}</strong></div>
          <div className="oc-ledger-total"><Facts rows={[["Total deductions",money(calc?.deductions)],["Expected after deductions",money(calc?.expected)],[credit ? "Net before ticket credit" : "Net in settlement record",money(originalNet)]]}/></div>
          {credit>0 && <p>Ticket credit +{money(credit)} · Updated settlement net {money(s.net)}.</p>}
          <p className="oc-findings">{!calc ? "The record has incomplete deduction details. The difference cannot be reconciled yet." :
            calc.pending ? "The settlement is pending. A final difference can be checked once it settles." :
            calc.difference===0 ? "The recorded net matches the gross amount after deductions and adjustments." :
            "The recorded net is "+money(Math.abs(calc.difference))+(calc.difference>0 ? " below" : " above")+" the expected net after deductions."}</p>
        </>}
      {needsEvidence && requestEvidence && <button type="button" className="oc-soft" onClick={requestEvidence}>Request supporting records</button>}
    </div>
    {payments.length>0 && <details className="oc-evidence"><summary>Linked payments ({payments.length})</summary><ul>
      {payments.map(p=><li key={p.id}><span><b>{p.id}</b><small>{when(p.createdAt)} · {p.method}</small></span><span>{money(p.amount)}<small>{p.status}</small></span></li>)}
    </ul></details>}
  </section>;
}
