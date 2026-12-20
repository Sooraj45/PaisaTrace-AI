# Saathi merchant and personal demo

## Automatic merchant support

New merchant tickets receive a Saathi reply automatically. Complete shared demo deduction breakdowns and supported help questions can be answered immediately. Missing or disputed evidence goes to an assigned agent. Private financial tickets can use a backend evidence connection and the scheduled worker. Merchants can confirm an answer or choose **Still need help** to reopen it. The Operations **AI automation** page shows each check and its source. These checks use recorded arithmetic and help guides. See [setup, scope and limitations](SUPPORT-AUTOMATION.md). Eligible payment corrections up to ₹1,000 can be approved automatically. Public demo credits are simulated. Real execution requires an authorised payment provider and its confirmation. Larger or disputed corrections go to support review.

## Live ticket demo

1. Open the [Merchant App](https://saathi-operations.netlify.app/merchant/#/tickets) and [Operations](https://saathi-operations.netlify.app/) in separate tabs or on different devices. In Operations, select **Open super admin demo**, then **Live tickets**.
2. In the Merchant App choose **Raise ticket**. Leave **Share with the live Operations demo** checked for the sample shop, add a fictional note and submit. The ticket appears in Operations with the same ID. The demo is public, so only use fictional details.
3. Open the newest case in Operations and **Send reply**. Check the same ticket in the originating merchant browser. Resolve the case in Operations and confirm it in the Merchant App. The ticket should show **Closed** on both screens.

Visible ticket screens check for changes every three seconds and refresh on focus. The demo can only see tickets shared with it. Unchecked tickets go to the private operator workspace. Existing private tickets stay private. Only the originating merchant browser has the key to its inbox. Internal notes stay in Operations. Run `node --test live-tickets.test.cjs` for the offline API regression suite.

## Other demos

Open [Saathi in the iPhone mockup](https://paisatrace-ai.vercel.app/) or [start the interactive judge walkthrough](https://paisatrace-ai.vercel.app/dist/index.html?judge#/paymentmix). The walkthrough follows a merchant’s payment mix, Asha’s first electricity bill, and the week-four results in Ops. All pilot figures are demo data. Select **Ask Saathi** on the final Ops screen to ask about that session’s results.

[Ask Saathi about the demo records](https://sooraj45.github.io/PaisaTrace-AI/?chat). Type in English, Hindi or Marathi. For example, try “How much came in by card today?”, “मेरा बिजली का बिल कितना है?” or “माझ्या दुकानात आज किती विक्री झाली?” Use **Demo +₹250** as the merchant and ask about today's sales again to see the total change.

[Open the operations portal](https://saathi-operations.netlify.app/) and select **Open super admin demo**. Start with an overdue case on the overview, or search **Ticket queue** by merchant or ticket ID. Open a case to assign an agent, add an internal note, reply to the merchant, or resolve a dispute. Refund approvals apply to the linked merchant settlement when the operator confirms resolution. **Team** shows each agent’s workload. **Activity log** records changes. **Pilot results** shows before-and-after payment share, first-bill completion and week-four returns.

In the ticket queue, use **Saved views** to keep a search, filters and sort order in this browser. In an open case, **Reply templates** offers editable English, Hindi and Marathi messages for acknowledging a ticket, asking for payment details or checking a deposit. Select **Send reply** to share the draft with the merchant.

The [refund register](https://saathi-operations.netlify.app/#/ops/refunds) shows approvals and posted settlement credits by case. Filter by refund status or by shared demo versus sample records, open the linked case, or choose **Export CSV** to download the filtered results.

New tickets raised in the live merchant app appear in the separate Operations portal. Use fictional details because the demo queue is open to judges and visitors. Merchant-visible replies and resolved refund amounts sync back to the originating merchant browser. Internal notes stay in Operations. Refunds change the simulated settlement balance only. Seeded examples, the judge walkthrough and the static GitHub Pages edition use local demo records.

**Support dashboard.** Named support agents land on **Dashboard** after sign-in. It shows their open and overdue cases, incoming handoffs, cases completed today in IST, recent messages and a seven-day chart of currently assigned cases by date raised. Each summary opens the matching **My tickets** view. The handoff desk includes incoming acceptance and overdue outgoing handoffs. **Ask Saathi** opens the agent’s assistant. The supervisor keeps the existing Operations overview. Run `node support-dashboard-smoke.mjs` for isolated calculation, rendering and role-scope checks.

**My tickets and live alerts.** Choose a named agent under **Demo sign-in IDs**, then open [My tickets](https://saathi-operations.netlify.app/#/ops/my-tickets). Each tab remembers its selected demo agent. Use **Awaiting acceptance** for incoming handoffs and **Completed** to review finished work. While Ops is visible it checks the shared queue every three seconds and checks again when the tab regains focus. New merchant tickets appear in the bell. Incoming handoff alerts go to the selected recipient, including pending work when they return.

**Overdue handoffs.** As the assigned agent, open an overdue ticket and choose **Escalate overdue ticket**. Pick another agent and enter a team-only reason. The recipient opens the alert, selects **Accept handoff**, then replies or resolves the high-priority case. The case timeline and Activity log record the transfer and acceptance. The merchant sees the public resolution and can confirm it. Open merchant tickets normally have a 24-hour response deadline. For a short rehearsal, expand **Demo timing** when raising a new ticket and select **Use a 1-minute demo deadline**.

Run `node ops-alerts-escalation-smoke.cjs https://paisatrace-ai.vercel.app/ https://saathi-operations.vercel.app/` to exercise the complete handoff across separate browser sessions. It creates one labelled demo ticket, waits for its deadline, escalates it and closes it after the merchant confirms the resolution.

**Unaccepted handoffs.** Each recipient has 30 minutes to accept. When the window expires, the sender gets an in-app alert and can open **My tickets → Needs follow-up**. Choose **Reassign handoff**, select another agent and enter a team-only reason. That agent receives a fresh alert and acceptance window. The original recipient can still accept until the reassignment is confirmed. Acceptance clears the sender’s reminder.

**Automatic backup.** On **Escalate overdue ticket**, select a primary recipient and optionally choose **Backup agent**. The live service schedules a delayed job for that handoff. If the primary accepts in time, the job finishes without changing the ticket. Otherwise the backup becomes the new owner, receives a fresh acceptance window, and the sender sees **Backup assigned** in their bell. The transfer runs even when every demo tab is closed. Leaving the backup empty preserves the manual follow-up flow. If the backup also misses their acceptance window, the ticket returns to the original sender. Open **Ticket returned to you** in the alert bell and choose **Take ticket back** or **Reassign handoff**. The sender has 30 minutes to decide (one minute in demo timing). If the sender misses this deadline, choose **Supervisor** in the demo agent selector, open **Supervisor assignment needed** in the bell, and select **Assign ticket**. The selected agent receives a handoff to accept. If they miss the deadline, the supervisor receives a private **Handoff overdue** alert. Open it, choose **Reassign handoff**, then select another agent and enter a team-only reason. Each new assignee gets a fresh acceptance window. Both transfers are recorded privately in Operations.

The one-minute demo setting applies separately to the ticket response and each handoff. Run `node ops-handoff-timeout-smoke.cjs https://paisatrace-ai.vercel.app/ https://saathi-operations.vercel.app/` to rehearse a missed acceptance across merchant, Neha, Amit and Diya sessions.

Run `node ops-backup-handoff-smoke.cjs https://paisatrace-ai.vercel.app/ https://saathi-operations.vercel.app/` to test automatic coverage. The test takes all four clients off the app before the deadline and verifies the scheduled transfer before checking the two notifications, Diya’s resolution and merchant closure.

Both Vercel projects run `api/tickets.js` and connect to the same private Vercel Blob store in Production. The merchant project uses the default app mode. The operator project sets `SAATHI_APP=ops`. The Blob connection supplies server-side credentials. Changes to either binding take effect on redeployment.

With Microsoft Edge installed, run `node cross-project-smoke.cjs https://paisatrace-ai.vercel.app/ https://saathi-operations.vercel.app/` to raise and close one labelled synthetic ticket. The check uses separate browser profiles and verifies the reply and settlement adjustment after reload. To exercise the isolated seeded Operations examples, run `node ops-smoke.cjs https://saathi-operations.vercel.app/`.

The hosted app runs a compact multilingual intent model in the browser. It matches phrasing to supported questions, then calculates the answer from the session’s records and identifies the source. Chat respects the active persona and consent settings. The browser needs no API key, and typed questions stay on the device. Questions outside the available demo data receive a clarification.

[Watch the three-minute recording with Indian-English narration and subtitles](https://sooraj45.github.io/PaisaTrace-AI/Saathi-judge-Indian-English.mp4) · [Download the English captions](https://sooraj45.github.io/PaisaTrace-AI/Saathi-judge-Indian-English.srt) · [Recording source and instructions](recording/README.md)

Open [the phone preview](http://127.0.0.1:4817/) while the local server is running. Use a current Edge or Chrome browser. The phone frame is an iPhone concept. The standalone dist/index.html embeds the app, model, fonts and media.

See [how the multilingual model works](semantic-model.md). Run `node chat-smoke.cjs` to check the public chat and judge flow in an isolated Edge session.

## Using the redesigned app

The [GitHub Pages preview](https://sooraj45.github.io/PaisaTrace-AI/) and the standalone app show the Saathi symbol, then animate the name. The transition to Home takes 2.5 seconds. Tap the logo to go straight to Home. With reduced motion enabled, a brief static logo appears instead.

Choose **Onboarding** in the demo controls to explore multilingual questions, bank deposits and Khata reminders. Swipe or use **Next** and **Back**. Both **Skip** and **Get started** lead to language selection and demo sign-in. Direct links to chat, Operations and the judge walkthrough open their intended screens.

Open the **Saathi** tab to type a question or tap the microphone for speech input. Tap a payment method in **Payment mix** to see its total, then tap it again to return to all methods.

In **Payments**, each bar shows the amount received, with the number of successful payments below the weekday. Select a day to see exact totals and its receipts. Use the arrows or calendar for other dates. **Show more** expands the selected day and **View all** opens the searchable transaction history.

Tap the bank row in **Payments** or **Bank Settlements**, select a masked demo account and tap **Save changes**. The app remembers that selection in this browser. It has no connection to real accounts or money transfers.

**Profile → Dark mode** saves the appearance on this browser. The app follows the device’s reduced motion setting. Drag a sheet down by its handle, select **Close**, or press Escape to dismiss it.

The interface uses custom React components and CSS inspired by [ExpoKit’s gallery](https://expokit.in/components). The built app includes its own assets and runs without an Expo installation.

## Run locally

Run `node server.mjs` from this folder using Node 22 or later. The server listens on 127.0.0.1 port 4817. Local AI mode also consults Ollama when qwen3:1.7b is installed. Instant mode uses the bundled on-device model. Both modes calculate financial facts from demo records. Saathi settings control reply length, speech speed, audio and language. Browser speech recognition can depend on network access or installed language packs. Typed questions work offline after the app loads.

### Operations sign-in

Open `http://127.0.0.1:4817/operations` when running the Node server. Set `SAATHI_OPERATOR_PASSWORD` in the server environment to a generated password of at least 16 characters to enable operator sign-in. Set `SAATHI_OPERATOR_EMAIL` to override the default operator address `ops@demo`. The local server generates a session signing key at startup unless you set `SAATHI_SESSION_SECRET` to a secret of at least 32 bytes.

On the Vercel Operations project, keep `SAATHI_APP=ops` and configure `SAATHI_OPERATOR_PASSWORD` and `SAATHI_SESSION_SECRET` as sensitive environment variables before deploying. Use the same signing secret across function instances. Set `SAATHI_OPERATOR_EMAIL` if you use a different operator address. Use separate credentials for local and hosted environments.

**Open demo workspace** issues a one-hour session for isolated sample records. Shared ticket access requires an operator session on Vercel. The GitHub Pages edition and judge walkthrough continue to use bundled sample records. The cross-project smoke test requires the operator credentials in its process environment.

For development, run `npm ci --legacy-peer-deps`, then `npm run dev`. Run `npm run build` to replace the production HTML. The local model adapter is available via server.mjs after building. The app uses hash routes such as /app#/home, /app#/saathi and /app#/ops. Desktop buttons around the phone are demo controls. Click inside the app and press D outside text fields for reset, screen selection, sample records, a simulated payment and ticket advancement.

## Three-minute run

1. Choose Onboarding, then Skip and Marathi. Use a fictional ten-digit number and 1234. Choose Shop and review all three permissions. Select Just paying bills for the personal experience on a separate run.
2. Tap the ₹150 difference, inspect ₹50 in processing fees and a ₹100 return. Dispute the deduction. Note the new ticket ID. Open Home and check the status card that replaces the ad.
3. In Saathi ask “Aaj kitna bika?” Review ₹8,450 from 23 payments. In Khata open a customer, add a credit entry and mark it paid.
4. In Bills choose electricity and enter any four demo digits. In Savings add ₹500 to the fridge goal and confirm. In Credit open details and accept. In Reports play the summary and review a reminder.
5. Open Operations in a second tab on the same origin. Sign in with ops@demo and demo. Open the new ticket. Approve the ₹150 demo return, confirm, then Resolve with a reason and note. Return to Home and open the update. Check Saathi before closing the ticket.
6. After the sales demo, use Demo +₹250 to show an incoming receipt. This intentionally changes the seeded totals. Reset before repeating.

## Boundaries

All identities, payments, QR codes, bank references, device requests, credit applications, support actions, PINs and reminders are simulated. No transaction is submitted. Demo data persists in browser localStorage. This is not production authentication or a regulated payment service. Avoid personal data. A reset removes your changes. The admin and merchant experiences share a test store. Operations is in English. Some labels, terms and support messages still use English in other languages. The mockups are original Saathi interfaces informed by the public Paytm for Business site and screenshots. See Pitch.md for the merchant story and the proposed 45-day pilot.
