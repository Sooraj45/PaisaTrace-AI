# PaisaTrace AI
Paytm Build for India, Mumbai. Payments track. Independent merchant settlement prototype using synthetic records only.

**Live demo** · [Merchant](https://paisatrace-ai-mumbai.vercel.app/merchant) · [Operations](https://paisatrace-ai-mumbai.vercel.app/operations)

For a two-device demo, start in Operations on the laptop. Choose **Pair phone** → **Start session**. Scan the QR with your phone camera and open the link in PaisaTrace Mumbai or your browser. Look for **Live** under Sharma Stores and **Phone joined** in Operations. Share the public portal links with judges and keep each session QR private.

## Start
Use Node 22 or newer, npm and curl. From this directory run npm ci, then node setup.mjs, then node server.mjs. On Windows double-click Start.cmd. Setup downloads the pinned quantized Xenova/paraphrase-multilingual-MiniLM-L12-v2 model from Hugging Face (about 136 MB). Once installed it runs locally without a cloud API key.

- Merchant portal http://127.0.0.1:4189/ or http://127.0.0.1:4189/merchant
- Operations portal http://127.0.0.1:4189/operations

## Demo
Open Merchant and Operations in separate tabs or windows on one laptop. In Operations, **Home** shows the business dashboard and **Disputes** opens the settlement desk. The demo starts on the case list.

1. In Merchant, tap **Ask PaisaTrace** and ask “Mere ₹600 kaha gaye?” Open **Money journey** on the home screen and report the missing ₹250.
2. In Operations, open the case under **Disputes**, choose **Draft with AI** and **Save as in review**.
3. Choose **Match challenge** and try **Duplicate bank credits**. Open the case, check the bank evidence and keep it in review.
4. Switch to **Same amount, wrong payment**. Confirm the unique match for P105. In Merchant, check **Support** and return **Home**. ₹350 remains scheduled.
5. Check the AI answer below, then use **Reset** in Operations between demos.

### Check the AI answer after resolution
Before resetting the demo, open Ask PaisaTrace AI again. The suggested question and input hint should now show ₹350. Try the suggestion, then type “Mere ₹600 kaha gaye?” again. Both answers should explain that ₹250 was credited and ₹350 is scheduled for 21 Dec. “Show proof P105” should return UTR 682104. After a demo reset, the suggested amount should return to ₹600.

## Android Merchant
[Download PaisaTrace Mumbai for Android](https://paisatrace-ai-mumbai.vercel.app/PaisaTrace.apk) (version 1.1). This standalone demo installs alongside the original PaisaTrace app. It requires Android 8 or newer, a current Android System WebView and internet access.

Scan the pairing QR with the phone camera. If Chrome opens, tap **Live**, copy the private merchant link, then open **PaisaTrace Mumbai** and choose **Pair** → paste the link → **Join session**. You can also use **Copy merchant link** in Operations. The session ends when you choose **End session** on the laptop or after an hour.

The android directory is a standalone Android Studio project. The hosted APK and public certificate association are in hosted/. Keep signing keys outside the repository. For upgrades, increase the version code and use the same signing key. Update the assetlinks fingerprint if changing keys.

## Hosted demo on Vercel
Keep the [Operations](https://paisatrace-ai-mumbai.vercel.app/operations) tab open on the laptop. Use **Live session** to show the code again or end the demo.

Each session starts with fresh simulated records. Anyone with the link can use the merchant view for that session. Only use synthetic data. Visible tabs check for changes every 1.8 seconds and refresh on return. Access expires after one hour. End session deletes the shared record. Otherwise private Vercel Blob storage has a one-day expiry from the last write. A tab keeps its role on reload using session storage.

Without pairing, [Merchant](https://paisatrace-ai-mumbai.vercel.app/merchant) and Operations share only the current browser profile’s local storage. The local Node demo is separate. Questions and notes submitted for AI drafting go to the hosted MiniLM function.

Link a private Vercel Blob store with BLOB_READ_WRITE_TOKEN for production to enable pairing. Run `vercel --prod` from this directory with the Vercel CLI linked to the paisatrace-ai-mumbai project. The build downloads the pinned model for the function and generates the hosted client in dist/. The local state file and local HTTP server stay off Vercel.

## Architecture and limits
index.html contains the responsive client and synthetic ledger. server.mjs serves both routes, runs multilingual MiniLM sentence embeddings against intent examples and persists versioned case updates in state.json. Language support covers settlement Q&A in English, Hinglish, Hindi and Marathi. The interface and operations drafts use English. Responses use templates. Simulated evidence checks and operator confirmation determine outcomes. The server permits the P105 match only in the verified demo scenario. No live bank or Paytm integration, funds, authentication or role enforcement. Keep server.mjs on localhost. Use only simulated records in either version.

Artwork uses Paytm brand references for the hackathon concept. The merchant phone preview and mobile screens use embedded Inter and Noto Sans Devanagari. Desktop Operations uses Roboto. Font and Lucide license notices are included in index.html. Model https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2
