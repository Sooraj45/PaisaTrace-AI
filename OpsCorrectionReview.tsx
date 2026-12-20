import React, {useState} from "react";
import {ClipboardCheck} from "lucide-react";
import policy from "./support-review.json";
import {automationPaymentState, type TicketAutomation} from "./ticketAutomation";

type Props = {
  ticketId:string; settlementId?:string; payment:NonNullable<TicketAutomation["payment"]>;
  demo:boolean; editable:boolean; pending:boolean;
  submit:(decision:Record<string,unknown>, note:string)=>Promise<boolean>;
  requestRecords:()=>void;
};
export default function OpsCorrectionReview({ticketId,settlementId,payment,demo,editable,pending,submit,requestRecords}:Props) {
  const [checks,setChecks]=useState<string[]>([]);
  const [receipt,setReceipt]=useState(demo ? "DEMO-CORR-"+ticketId.slice(-8) : "");
  const [receiptChecked,setReceiptChecked]=useState(false);
  const amount = (payment.amountPaise/100).toLocaleString("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:0,maximumFractionDigits:2});
  const reference = settlementId || ticketId;
  const completing = payment.status==="support_approved";
  const deciding = payment.status==="needs_approval";
  const completedNote = demo ? "We recorded a simulated correction of "+amount+" for "+reference+" in this walkthrough." :
    "Support matched the correction receipt for "+amount+" to "+reference+". Please confirm the credit in your bank statement.";
  const [decision,setDecision]=useState(completing ? "complete" : "");
  const [reply,setReply]=useState(completing ? completedNote : "");
  const canSubmit = reply.trim() && !reply.includes("[explain the evidence]") && (completing ? receiptChecked && /^[A-Za-z0-9:_-]{1,80}$/.test(receipt.trim()) :
    decision && checks.length===policy.checks.length);
  function choose(value:string) {
    setDecision(value);
    setReply(value==="approve" ? "We reviewed "+reference+" and approved a correction of "+amount+". We will update this ticket when the correction receipt is available." :
      value==="decline" ? "We reviewed "+reference+" and declined the "+amount+" correction because [explain the evidence]." : "");
  }
  return <section className="oc-card oc-review" aria-label="High-value approval">
    <h2><ClipboardCheck size={19}/>High-value approval · {amount}</h2>
    <p>{automationPaymentState(payment.status)} · {reference}{demo ? " · Demo case" : ""}</p>
    {payment.reviewReceipt && <p>Correction receipt · <strong>{payment.reviewReceipt}</strong></p>}
    {editable && (deciding || completing) && <form onSubmit={async e=>{
      e.preventDefault();
      if (!canSubmit || pending) return;
      await submit(completing ? {decision:"complete",receipt:receipt.trim(),receiptChecked} : {decision,checks},reply.trim());
    }}>
      {completing ? <>
        <label>{demo ? "Simulated correction receipt" : "Correction receipt reference"}<input value={receipt} onChange={e=>setReceipt(e.target.value)} maxLength={80} required/></label>
        <label className="oc-review-check"><input type="checkbox" checked={receiptChecked} onChange={e=>setReceiptChecked(e.target.checked)}/>I matched the correction receipt to this merchant and amount.</label>
      </> : <>
        <fieldset><legend>Review checklist</legend>{policy.checks.map(c=><label key={c.id} className="oc-review-check"><input type="checkbox" checked={checks.includes(c.id)}
          onChange={e=>setChecks(e.target.checked ? [...checks,c.id] : checks.filter(key=>key!==c.id))}/>{c.label}</label>)}</fieldset>
        <label>Review decision<select value={decision} onChange={e=>choose(e.target.value)}><option value="">Choose a decision</option><option value="approve">Approve correction</option><option value="decline">Decline correction</option></select></label>
      </>}
      {(completing || decision) && <label>Merchant reply<textarea required maxLength={1000} rows={3} value={reply}
        placeholder="Explain which record supports your decision and why the correction was declined."
        onChange={e=>setReply(e.target.value)}/></label>}
      <div className="oc-actions">
        <button className="oc-primary" disabled={pending || !canSubmit}>{completing ? "Record receipt and resolve" : decision==="decline" ? "Decline and resolve" : "Record approval"}</button>
        <button className="oc-soft" type="button" disabled={pending} onClick={requestRecords}>Request more evidence</button>
      </div>
      <p>{completing ? "Recording a receipt sends your reply to the merchant and resolves the support case." : "Approval records the decision. The case stays open until support records the correction receipt."}</p>
    </form>}
  </section>;
}
