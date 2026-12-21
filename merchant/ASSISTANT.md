# Saathi merchant and customer assistant

The merchant conversation opens at [Ask Saathi](https://saathi-merchant.netlify.app/?chat). The [customer conversation](https://saathi-merchant.netlify.app/dist/index.html?preview#/customer) runs in the same application. Use the private link returned for an order when inviting its customer.

## Activate AI

In the [Merchant Netlify environment settings](https://app.netlify.com/projects/saathi-merchant/configuration/env), save secret values with Functions scope in the production context, then deploy. The key belongs to the merchant site.

| Setting | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Google Gemini key from [AI Studio](https://aistudio.google.com/apikey). Gemini is preferred when this key is present. `SAATHI_GEMINI_MODEL` optionally overrides `gemini-3.5-flash-lite`. |
| `OPENAI_API_KEY` | OpenAI API project key used by the backend. Set `SAATHI_AI_PROVIDER=openai` to explicitly select it. |
| `ANTHROPIC_API_KEY` | Alternative Claude API key. Set `SAATHI_AI_PROVIDER=anthropic` to select it explicitly when both keys exist. |
| `SAATHI_OPENAI_MODEL` / `SAATHI_CLAUDE_MODEL` | Optional model overrides supporting structured responses. Defaults are `gpt-5.4-mini` and `claude-haiku-4-5`. |
| `SAATHI_AI_DAILY_LIMIT` | Daily provider-call allowance across the site, default 500 per UTC day. Failed provider attempts also count. |
| `SAATHI_COMMERCE_SYNC_TOKEN` | A separate high-entropy secret for the seller's server to create orders, record events and read customer requests. Generate one using a password manager. |

`GET /api/assistant` reports whether the selected key is configured. A successful conversational reply verifies provider access and billing. The server sends the current question and up to six recent exchanges to the selected provider. The Merchant app omits previous ledger-answer text. New chats and customer sessions have separate histories.

Tap the microphone, speak, then pause or tap again to finish. The Merchant site sends up to 25 seconds of audio and recent chat context to Gemini through `/api/voice`. Gemini detects the language on each turn. Saathi uses the same record lookups as typed chat. For spoken replies, `/api/speech` sends the reply text and language to Gemini, including any record details in that reply. Mute skips automatic playback. If Gemini speech is busy or unavailable, the server uses eSpeak NG in the same language. Only the audio is sent to the browser. A matching device voice can also play the answer if the server is unavailable. The app keeps the transcript and holds the latest spoken reply in memory for replay until you leave the chat. Open /voice to use the microphone outside the phone preview. Each Gemini request counts towards the shared daily limit.

## Create an order and issue its private receipt

The customer service backend uses persistent Netlify Blobs. From a **trusted server**, send `PUT /api/customer-records?sync=1` with `Authorization: Bearer <SAATHI_COMMERCE_SYNC_TOKEN>` and `Content-Type: application/json`. A customer checkout can call this after it commits its order. Keep the sync credential on that server.

Example request shape, using placeholders for actual records:

```js
const order = {
  access: crypto.randomUUID(), // Generate once per order and retain privately for snapshot retries.
  orderId: checkout.id,
  totalPaise: checkout.totalPaise,
  receivedPaise: checkout.receivedPaise,
  paymentStatus: checkout.paymentStatus,
  deliveryStatus: checkout.deliveryStatus,
  updatedAt: checkout.updatedAt // ISO 8601 timestamp including timezone from the system of record.
};
```

Use integer INR paise. A successful response includes `receiptUrl`. Deliver it privately to the customer with the confirmation or receipt. Possession of the link grants read access to this one order. The app removes its token from the URL when opened and keeps the conversation in this tab's session storage. **End session** clears that access on the device. The backend stores a digest of the token. Customer chat never receives a list of merchant orders.

## Record verified updates

Send `PATCH /api/customer-records?sync=1` with the same server credential.

| Event type | Required fields | Optional fields |
| --- | --- | --- |
| `payment` | `orderId`, `updatedAt`, `paymentStatus`, `receivedPaise` | |
| `delivery` | `orderId`, `updatedAt`, `deliveryStatus` | `carrier`, `trackingId`, `expectedDelivery` |

Valid payment statuses are `pending`, `partially_paid`, `paid`, `failed`, and `refunded`. Delivery statuses are `processing`, `packed`, `shipped`, `out_for_delivery`, `delivered`, and `cancelled`. Updates use the event's actual timestamp. Repeated identical events are safe to retry. Older events cannot replace newer events in their stream. Conflicting events at an identical timestamp return HTTP 409. A full order snapshot must be at least as recent as the most recent event.

Forward payment and courier events **after verifying them with the respective provider**. These endpoints record what happened. Charging, refunding, promising stock, and booking a courier require the seller's checkout or fulfilment system. The assistant can take a new order request and return a reference for shop confirmation.

## Customer requests

A complaint or order request is persisted before Saathi gives the customer a reference. In authenticated seller integrations, `GET /api/customer-records?sync=1` lists requests, with a continuation `cursor` for the next page. Poll the queue and deduplicate by the request `id`. Send `PATCH` with `{ "key": "<queue entry key>", "status": "checking" }` to update it. Supported states are `received`, `checking`, and `resolved`. A customer can ask for progress in the same session or through the original receipt link. `GET /api/customer-records?sync=1&order=<orderId>` reads the current order for an authenticated seller.

Merchant complaints raised in the merchant workspace use its existing support-ticket workflow. Customer requests and receipts are stored separately from the demonstration ledger and Operations demo tickets.
