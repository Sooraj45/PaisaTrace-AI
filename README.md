# PaisaTrace AI
Paytm Build for India, Mumbai. Payments track. Independent merchant settlement prototype using synthetic records only.

## Start
Use Node 22 or newer, npm and curl. From this directory run npm ci, then node setup.mjs, then node server.mjs. On Windows double-click Start.cmd. Setup downloads the pinned quantized Xenova/paraphrase-multilingual-MiniLM-L12-v2 model from Hugging Face (about 136 MB). Once installed it runs locally without a cloud API key.

- Live demo http://127.0.0.1:4189/
- Merchant portal http://127.0.0.1:4189/merchant
- Operations portal http://127.0.0.1:4189/operations

## Demo
Use Live demo to see both views together, or open Merchant and Operations in separate windows on one laptop. Ask “Mere ₹600 kaha gaye?” and open Money journey. Report the ₹250 gap. In Operations open the case and use Draft with AI. Save as in review. In Overview choose Match challenge and try duplicate credits. Review the case and check the bank evidence. Keep in review. Switch the challenge to the first scenario, review and confirm the unique match. Check Cases on the merchant portal and return Home. ₹350 remains scheduled. Reset from Operations between demos.

### Check the AI answer after resolution
Before resetting the demo, open Ask PaisaTrace AI again. The suggested question and input hint should now show ₹350. Try the suggestion, then type “Mere ₹600 kaha gaye?” again. Both answers should explain that ₹250 was credited and ₹350 is scheduled for 21 Dec. “Show proof P105” should return UTR 682104. After a demo reset, the suggested amount should return to ₹600.

## Hosted demo on Vercel
Open [Live demo](https://paisatrace-ai.vercel.app/) for both panels, or use [Merchant](https://paisatrace-ai.vercel.app/merchant) and [Operations](https://paisatrace-ai.vercel.app/operations) in two tabs in the same browser profile. Case updates and resets use local storage for that browser and site. Separate browsers, devices and the local Node app have separate ledgers. Questions and notes submitted for AI drafting go to the hosted MiniLM function. Use synthetic data only.

Run `vercel --prod` from this directory with the Vercel CLI linked to the paisatrace-ai project. The build downloads the pinned model for the function and generates the hosted client in dist/. The local state file and local HTTP server stay off Vercel.

## Architecture and limits
index.html contains the responsive client and synthetic ledger. server.mjs serves both routes, runs multilingual MiniLM sentence embeddings against intent examples and persists versioned case updates in state.json. Language support covers settlement Q&A in English, Hinglish, Hindi and Marathi. The interface and operations drafts use English. Responses use templates. Simulated evidence checks and operator confirmation determine outcomes. The server permits the P105 match only in the verified demo scenario. No live bank or Paytm integration, funds, authentication or role enforcement. Keep server.mjs on localhost. Use only simulated records in either version.

Artwork uses Paytm brand references for the hackathon concept. The merchant phone preview and mobile screens use embedded Inter and Noto Sans Devanagari. Desktop Operations uses Roboto. Font and Lucide license notices are included in index.html. Model https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2
