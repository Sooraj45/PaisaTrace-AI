# Saathi Operations

The separate Vercel project is [saathi-operations](https://saathi-operations.vercel.app/). Its production branch is `main`. Set the project root to the repository root so the build can access the shared app and API. The Ops project uses `SAATHI_APP=ops`.

- [Portal entry page](index.html) preserves deep links to the customer directory and ticket queues.
- [Login page](../public/saathi-login.html) is served at `/saathi-login.html`. Operator and demo sessions enter through the protected `/operations` route.
- [Portal UI](../OpsPortal.tsx) and [customer directory](../OpsClients.tsx) render the operator workspace.
- [Customer API](../api/clients.js) stores customer details, uploaded photos and assigned products.
- [Production verification](verify-storefronts.cjs) reads each city and writes a PNG with the verified customer profiles.

From the repository root, run these commands to build and stage the Ops project locally.

```sh
npm ci --legacy-peer-deps
npm run build
node stage-vercel.mjs ops
```

After deployment, run the following command with a local output directory and an installed Playwright Chromium browser. Set `SAATHI_OPERATOR_PASSWORD` in the process environment for the live directory check. Set `SAATHI_OPERATOR_EMAIL` if the operator email differs from `ops@demo`. To use Microsoft Edge, set `BROWSER_CHANNEL=msedge` first.

```sh
node operations/verify-storefronts.cjs ./city-screenshots
```

The check reads the separate production Ops directory, verifies each storefront image, UPI Sticker and Sound Box, and saves one screenshot per city. Keep the generated customer screenshots out of the public repository.
