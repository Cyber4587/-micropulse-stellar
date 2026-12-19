# MicroPulse — DoraHacks BUIDL Submission Package
**Hackathon:** Stellar Hacks: Full Orbit (December 14–29, 2026)

---

## Project Name
**MicroPulse**

## Short Tagline (One-Liner)
HTTP 402 pay-per-use micropayments for indie APIs & AI agents, settled in ~5 seconds on Stellar Soroban.

## Links to Fill In After Push / Deploy
- **GitHub Repository:** `https://github.com/Cyber4587/-micropulse-stellar`
- **Live Demo (Vercel):** `https://micropulse-stellar.vercel.app`
- **Demo Video (YouTube):** `https://youtu.be/AqP2pZCAlIk`
- **Stellar Testnet Contract:** `https://stellar.expert/explorer/testnet/contract/CAILTOKSSP2NKS3R64JQI3QT2MHPEPTMEF62KSOOSR5BHIYYVJJFLEGR`

---

## Full BUIDL Description (Copy-Paste Ready)

### The Problem
Stripe and credit cards charge **$0.30 + 2.9%** per transaction. That makes `$0.001–$0.01` per-request billing for indie APIs, developer tools, and autonomous AI agents economically impossible—forcing developers into clunky monthly subscriptions, API key gates, and credit-card walls.

### The Solution
**MicroPulse** revives the web's native **HTTP `402 Payment Required`** status code using **Stellar Soroban**:
1. A client or AI agent calls a metered API endpoint without payment → the server returns **`HTTP 402 Payment Required`** with `WWW-Authenticate: Stellar-MicroPulse` and exact on-chain payment terms.
2. The drop-in **`micropulseFetch()`** TypeScript SDK automatically settles the exact fee (e.g., `0.01 XLM`) against the **MicroPulseVault Soroban contract**—either from a non-custodial prepaid vault (`pay_call`) or in a single atomic transaction (`pay_direct`).
3. The SDK retries the request with `X-MicroPulse-Tx: <txHash>`.
4. The API server queries **Stellar Testnet Soroban RPC**, verifies the emitted `("mpulse", "pay_call")` contract event from our exact contract ID, enforces single-use replay protection (`409 Conflict` on reuse), and returns **`200 OK`** + the verified Stellar Expert receipt.

### Why Stellar?
MicroPulse only works because of Stellar's ~5-second finality, sub-cent transaction fees, and native XLM Stellar Asset Contract (SAC) on Soroban.

### What Judges Can Verify Right Now (Rubric Mapping)
- **Working Product (30 pts):**
  - Open the live app (or run `cd web && npm install && npm run dev` with **zero external API keys required**).
  - Click **1-Click Testnet Wallet (Friendbot)** (or connect **Freighter**) to get a live funded Testnet wallet in seconds.
  - Test **Send Unpaid (Trigger 402)** → **Auto-Pay & Run** across 3 live metered endpoints (*AI Text Summarizer*, *Structured JSON Extractor*, and *Live Stellar Account Analyzer*).
  - Open **Provider Studio** to register your own metered service on-chain (`register_service`) and withdraw earned XLM (`withdraw_earnings`).
- **Innovation (25 pts):**
  - End-to-end HTTP `402` challenge/response protocol + drop-in `micropulseFetch()` SDK + dual settlement modes (prepaid vault & single-tx direct atomic pay) + cryptographic on-chain event proof verification.
- **Market Fit (25 pts):**
  - Directly unlocks monetization for indie API developers, data providers, and autonomous AI agents needing sub-cent pay-as-you-go rails without subscriptions or credit cards.
- **Code Quality (20 pts):**
  - Idiomatic Soroban Rust smart contract (`soroban-sdk v30.1.0`, `10,966 bytes` optimized WASM) with 4 passing unit tests (`cargo test`).
  - Strict TypeScript Next.js 15 App Router app with Zod input validation, security headers, zero hardcoded secrets, and clean separation of contract/server/client/SDK layers.

### On-Chain Verification (Stellar Testnet)
- **Contract ID:** `CAILTOKSSP2NKS3R64JQI3QT2MHPEPTMEF62KSOOSR5BHIYYVJJFLEGR`
- **Native XLM SAC:** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`
- **Admin / Seed Provider:** `GB5YZN4SM72CG373ASYFFXD26H33OWWT33P2AZXKZRK35E5SHGA5UAHX`
- **Verified `init` tx:** `https://stellar.expert/explorer/testnet/tx/d7ce8c31f2a9b6235dc7f94f36d0d49e62918af6772eabc9c12174d075bd2fad`
- **Verified `register_service(ai_sum)` tx:** `https://stellar.expert/explorer/testnet/tx/d84b83ecdef50630a43e7fcc42f0b0783b23484679c0b1ef600cbc1d74eff479`
- **Verified `register_service(json_ext)` tx:** `https://stellar.expert/explorer/testnet/tx/3547155c85a7e09a42b75bb9a91fd742ef1a01cd9b1dfb07ea5bdfc00abdd3dd`
- **Verified `register_service(acct_scan)` tx:** `https://stellar.expert/explorer/testnet/tx/febc9433629e16349cb93ce31ea7ef2125d16290e6ed6a0c45cfd3184b72e02b`
- **Verified `deposit(1 XLM)` tx:** `https://stellar.expert/explorer/testnet/tx/c8e45d8865746144d4fa327023748a46044a784d814526d21ff5948aba25fae0`
- **Verified `pay_call(ai_sum, 1)` tx:** `https://stellar.expert/explorer/testnet/tx/c121125b5593610747c6303c0783c67bcc8d40f8ab3808f20d6178b11bec9976`

---

## Optional 2-Minute Demo Video Script
- **0:00–0:15 (Hook):** "Credit cards charge 30 cents per transaction, so charging half a cent per API or AI agent call is impossible. This is MicroPulse—HTTP 402 pay-per-use micropayments on Stellar Soroban."
- **0:15–0:35 (Trigger 402):** Open the **HTTP 402 Playground**, click **Send Unpaid (Trigger 402)** → zoom in on the amber **`HTTP 402`** badge and JSON payment terms (`0.01 XLM`, contract ID).
- **0:35–1:15 (Live On-Chain Settlement):** Click **1-Click Testnet Wallet (Friendbot)** (shows funded wallet), deposit 2 XLM to the vault, then click **Auto-Pay & Run** → watch the 3-step live settlement complete in ~5 seconds → **`HTTP 200 OK`** + summary output → click the **Stellar Expert** transaction link to show the live `("mpulse", "pay_call")` event on Stellar Testnet.
- **1:15–1:40 (Provider Studio):** Switch to **Provider Studio**, show the live on-chain service registry updating in real time, register a custom API service on-chain, and point out 1-click `withdraw_earnings`.
- **1:40–2:00 (SDK & Close):** Flash the **SDK & On-Chain Docs** tab (`micropulseFetch()` in 5 lines of TypeScript), mention 4/4 passing Soroban Rust unit tests and replay protection (`409 Conflict`), and end on the live URL.
