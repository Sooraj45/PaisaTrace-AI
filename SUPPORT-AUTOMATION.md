# Automatic merchant support

This feature is integrated into the existing Merchant App and Operations portal. The public demo uses sample records. Private financial cases require the authorised evidence API described below. Replies use deterministic arithmetic and supported help guides. No language model invents a financial explanation.

## What happens automatically

1. A merchant submits a new ticket. The server records the case and the first Saathi reply in the same conditional ledger write.
2. For a shared demo settlement, Saathi checks the complete submitted deduction breakdown. The expected gross, recorded net and deduction arithmetic must match exactly. The answer names the source as a demo settlement.
3. Supported ticket-tracking and bank-selection help questions receive a help-guide reply. Other questions are referred to support with a request for relevant details.
4. New private financial tickets with a reference ID are queued when the evidence service is configured. The scheduled function checks these tickets every minute, including while all browser tabs are closed.
5. A complete, current, merchant-scoped gateway and bank response can resolve a straightforward deduction explanation. Missing evidence, mismatches, holds, chargebacks and disputed payments remain with support.
6. The merchant receives the answer in the ticket conversation. A resolved case offers **Confirm** and **Still need help**. The latter reopens the case for a person to review. Support can also choose **Reopen for review**.

The **AI automation** navigation item shows checked cases, automatic answers, queued checks and support reviews. Case details show the source and the automated messages. Each agent sees the same assigned or handed-off cases they are already authorised to view. The supervisor sees their existing workspace scope.

Existing historical cases are not processed retroactively. A human update stops a queued automatic resolution. An automatic answer leaves the case resolved for merchant confirmation and does not close it on their behalf. Payment corrections follow the approval policy below. Bank-account changes remain manual.

## Automatic payment approval

The inclusive limit is **₹1,000 per eligible correction**. The amount is the unexplained shortfall after recorded fees, GST, refunds and other deductions. Legitimate fees do not qualify for a repayment. Holds, chargebacks, disputed charges and incomplete evidence go to support review.

- A shared demo case can receive a simulated settlement credit up to ₹1,000. Its answer and payment state say that this is a demo credit. No real money is sent by the public demo.
- A private correction requires the scoped gateway and bank evidence service to authorise that specific correction ID and amount. The amount must match the independently calculated shortfall.
- An eligible correction at or below ₹1,000 is approved automatically. Actual payment waits for the owner's authorised correction-payment connection.
- Saathi explains corrections above ₹1,000 and connects the merchant to the assigned expert. The ticket appears under **My tickets → Received** with the merchant’s original question, the AI reply and the inbox receipt. **Start review** moves it to **Checking**.
- For a calculated correction above ₹10,000, open **High-value approval** and check the merchant references, deduction arithmetic and prior bank credits. Approve or decline using the editable merchant reply. Approval keeps the case open. Once the correction is fulfilled separately, match its receipt, enter the reference and select **Record receipt and resolve**. These staff actions record decisions and notify the merchant. Payment execution and the original bank statement are separate.
- Approval commits to storage before any provider request. The provider receives one stable idempotency key per merchant scope and correction ID. It must use that key durably and never create a second transfer on retries.
- Payment remains pending until a provider response confirms the same merchant scope, correction ID, amount, currency and idempotency key. A pending response is checked again using that same request. A failed result or three unconfirmed attempts goes to support review.
- A successful provider receipt does not rewrite the original bank settlement. Its reference and status are shown in the ticket. The merchant can confirm or request further help.

The current deployment has no real correction-payment credentials. The real-payment path therefore cannot send funds until the owner configures the provider.

## Backend configuration

Configure these values in the production Operations site's environment. Keep secret values out of the frontend, repository and public demo. No new deployment dependency is required.

| Variable | Purpose |
| --- | --- |
| `SAATHI_TICKET_AUTOMATION` | Defaults to enabled. Set to `false` to pause new automatic checks and the worker. |
| `SAATHI_SUPPORT_EVIDENCE_URL` | Optional HTTPS GET endpoint for authorised payment and settlement verification. |
| `SAATHI_SUPPORT_EVIDENCE_TOKEN` | Backend bearer credential for that endpoint. |
| `SAATHI_MERCHANT_CORRECTION_URL` | Optional HTTPS POST endpoint authorised to execute merchant corrections. |
| `SAATHI_MERCHANT_CORRECTION_TOKEN` | Backend bearer credential for the correction-payment provider. |

When the evidence connection is absent, shared demo breakdowns and supported help-guide replies still work. Private payment cases receive an acknowledgement and are sent to support. Their merchant-submitted amounts are never treated as verified payment records.

The evidence API must be connected by the business owner to the actual gateway, reconciliation and bank records. The current repository contains no production gateway or bank credentials, so this integration remains unconnected until those backend settings and the account mapping are supplied.

## Evidence API contract

The worker sends a GET request to the configured URL with the ticket's `reference` query parameter. The `Authorization` header contains the configured bearer token. `X-Saathi-Merchant-Scope` contains the SHA-256 digest of the case's existing merchant capability.

The provider must map that scope to an independently authorised merchant account. It must query only that account and verify the reference against its gateway, settlement and bank evidence. Echoing the scope or copying the ticket's submitted amounts does not constitute verification. Never expose a route that searches all businesses by reference alone.

The endpoint returns this shape. Values below describe the schema, not a production payload.

```ts
type Evidence = {
  scope: string;                 // Must match the authorised merchant scope.
  reference: string;             // Must match the requested reference.
  currency: "INR";
  complete: true;
  bankVerified: true;
  source: "gateway_and_settlement";
  verifiedAt: string;            // ISO date. Current check of the relevant records.
  payment?: {
    id: string; settlementId?: string; amount: number; status: string; method?: string;
    createdAt?: string; paidAt?: string; // Capture time with an explicit timezone.
  };
  bankCredit?: {
    settlementId: string; amount: number; receivedAt: string;
    utr?: string; bankName?: string; accountLast4?: string;
  };
  settlement: {
    id?: string; date?: string;
    gross: number; net: number;  // INR, with at most two decimal places.
    mdr: number;                // Processing fees excluding separately listed GST.
    gst: number;
    refunds: number;
    chargebacks: number;
    holds: number;
    adjustment: number;         // A positive credit, not a deduction.
    status: "Paid" | "processed" | "settled";
  };
  correction?: {
    eligible: true;
    id: string;                 // Stable ID for this specific eligible correction.
    amountPaise: number;        // Must equal the independently calculated shortfall.
  };
};
```

Saathi validates the scope, reference, INR currency, completeness flags, timestamp and exact paise arithmetic. A stale or invalid response, timeout or unavailable provider routes the case to support. Holds and chargebacks require review even if the arithmetic matches. The response is not sent directly to a language model or exposed as raw provider data.

The Operations case screen traces the identified customer payment through its settlement batch to the merchant bank. Send bankCredit only for a posted, confirmed credit for that settlement. A settlement marked Paid does not establish a bank credit. Only masked account digits are retained. The 24-hour comparison uses the successful payment capture time and the confirmed batch credit time. It cannot be calculated from a date-only record or a support deadline. Historical tickets without bank evidence show the credit as unconfirmed.

## Correction-payment API contract

The provider receives the backend bearer credential and an `Idempotency-Key` header. The POST body contains `operation: "merchant_correction"`, `merchantScope`, the ticket's `reference`, `correctionId`, `amountPaise`, `currency: "INR"` and `idempotencyKey`.

The provider must resolve the recipient from its own authorised merchant mapping, verify that the correction is still eligible, enforce the amount and prevent duplicate transfers. It must persist the idempotency key before creating a financial operation. Repeating a request must return the existing operation and its current status.

The response echoes `merchantScope`, `correctionId`, `amountPaise`, `currency` and `idempotencyKey`, and includes an `operationId` and `status` of `pending`, `succeeded` or `failed`. Only `succeeded` is treated as provider-confirmed. Never return success before the actual provider result is known. The backend stores the operation reference in the ticket's audit history.

## Checks

Run `node --test ticket-automation.test.cjs live-tickets.test.cjs` to verify automatic replies, source separation, the inclusive ₹1,000 approval boundary, simulated credits, duplicate-payment prevention, provider confirmation, merchant reopening, multilingual guides and concurrent human updates. These tests use an in-memory ledger and synthetic records, with no live financial writes.

Run the normal Vite production build and TypeScript check. The Netlify build bundles the assistant with the existing private ticket API. `netlify/functions/ticket-assistant.mjs` is a production scheduled function and requires the same existing ticket-store configuration.
