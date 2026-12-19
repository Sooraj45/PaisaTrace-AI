# Saathi merchant and personal demo

Open [Saathi in the iPhone mockup](https://sooraj45.github.io/PaisaTrace-AI/) or [start the interactive judge walkthrough](https://sooraj45.github.io/PaisaTrace-AI/dist/index.html?judge#/paymentmix). The walkthrough follows a merchant’s payment mix, Asha’s first electricity bill, and the week-four results in Ops. All pilot figures are demo data. Hosted chat uses the built-in demo replies. The local server supports Ollama.

[Watch the three-minute recording with Indian-English narration and subtitles](https://sooraj45.github.io/PaisaTrace-AI/Saathi-judge-Indian-English.mp4) · [Download the English captions](https://sooraj45.github.io/PaisaTrace-AI/Saathi-judge-Indian-English.srt) · [Recording source and instructions](recording/README.md)

Open [the phone preview](http://127.0.0.1:4817/) while the local server is running. Use a current Edge or Chrome browser. The phone frame is an iPhone concept. For the no-server version, open dist/index.html directly. The standalone file embeds the fonts, media, scripts and styles and uses prewritten replies.

## Run locally

Run `node server.mjs` from this folder using Node 22 or later. The server listens only on 127.0.0.1 port 4817. The local model option needs Ollama running with qwen3:1.7b installed. No cloud model key is needed. The server sends a question and permitted summary data to Ollama on localhost. Qwen selects a topic and phrasing, while templates and code supply the financial facts. Unsupported responses and timeouts use a local rule-based fallback. Open Saathi settings to switch to Instant, select reply length, adjust speed, mute audio or change languages. Browser speech recognition can depend on network access or installed language packs. Use Instant and typed questions for an offline presentation.

For development, run `npm ci --legacy-peer-deps`, then `npm run dev`. Run `npm run build` to replace the production HTML. The local model adapter is available via server.mjs after building. The app uses hash routes such as /app#/home, /app#/saathi and /app#/ops. Desktop buttons around the phone are demo controls. Click inside the app and press D outside text fields for reset, screen selection, sample records, a simulated payment and ticket advancement.

## Three-minute run

1. Choose Onboarding, then Start and Marathi. Use a fictional ten-digit number and 1234. Choose Shop and review all three permissions. Select Just paying bills for the personal experience on a separate run.
2. Tap the ₹150 difference, inspect ₹50 in processing fees and a ₹100 return. Dispute the deduction. Note the new ticket ID. Open Home and check the status card that replaces the ad.
3. In Saathi ask “Aaj kitna bika?” Review ₹8,450 from 23 payments. In Khata open a customer, add a credit entry and mark it paid.
4. In Bills choose electricity and enter any four demo digits. In Savings add ₹500 to the fridge goal and confirm. In Credit open details and accept. In Reports play the summary and review a reminder.
5. Open Operations in a second tab on the same origin. Sign in with ops@demo and demo. Open the new ticket. Approve the ₹150 demo return, confirm, then Resolve with a reason and note. Return to Home and open the update. Check Saathi before closing the ticket.
6. After the sales demo, use Demo +₹250 to show an incoming receipt. This intentionally changes the seeded totals. Reset before repeating.

## Boundaries

All identities, payments, QR codes, bank references, device requests, credit applications, support actions, PINs and reminders are simulated. No transaction is submitted. Demo data persists in browser localStorage. This is not production authentication or a regulated payment service. Avoid personal data. A reset removes your changes. The admin and merchant experiences share a test store. Operations is in English. Some labels, terms and support messages still use English in other languages. The mockups are original Saathi interfaces informed by the public Paytm for Business site and screenshots. See Pitch.md for the merchant story and the proposed 45-day pilot.
