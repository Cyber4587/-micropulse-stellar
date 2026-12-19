# MicroPulse — HTTP 402 Pay-Per-Use Micropayments on Stellar Soroban

> Built for **Stellar Hacks: Full Orbit** (December 2026)  
> **Live Demo:** [https://micropulse-stellar.vercel.app](https://micropulse-stellar.vercel.app)  
> **Demo Video:** [https://youtu.be/AqP2pZCAlIk](https://youtu.be/AqP2pZCAlIk)

![MicroPulse Cover](submission-images/00-cover-thumbnail.png)

### Visual Walkthrough
| HTTP 402 Paywall | Verified On-Chain 200 OK |
| :---: | :---: |
| ![HTTP 402 Challenge](submission-images/02-http-402-challenge.png) | ![Verified 200 OK](submission-images/03-verified-200-receipt.png) |

| Provider Studio | 4-Step Architecture |
| :---: | :---: |
| ![Provider Studio](submission-images/04-provider-studio.png) | ![Architecture](submission-images/05-architecture-flow.png) |

**MicroPulse** is a working **HTTP 402 ("Payment Required") micropayment protocol** for indie APIs and AI agents powered by **Stellar Soroban**.

Traditional payment rails (e.g., Stripe at `$0.30 + 2.9%`) make `$0.001–$0.01` per-request billing economically impossible. MicroPulse pairs standard HTTP `402` challenges with a non-custodial **Soroban Metering Vault** so any developer or AI agent can pay fractions of a cent per API call with ~5-second finality and verifiable on-chain receipts.

---

## Live Stellar Testnet Deployment (Verifiable On-Chain)

| Resource | Address / Hash | Explorer |
| :--- | :--- | :--- |
| **MicroPulseVault Contract** | `CAILTOKSSP2NKS3R64JQI3QT2MHPEPTMEF62KSOOSR5BHIYYVJJFLEGR` | [View Contract](https://stellar.expert/explorer/testnet/contract/CAILTOKSSP2NKS3R64JQI3QT2MHPEPTMEF62KSOOSR5BHIYYVJJFLEGR) |
| **Native XLM SAC (Testnet)** | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` | [View Asset Contract](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |
| **Admin / Seed Provider** | `GB5YZN4SM72CG373ASYFFXD26H33OWWT33P2AZXKZRK35E5SHGA5UAHX` | [View Account](https://stellar.expert/explorer/testnet/account/GB5YZN4SM72CG373ASYFFXD26H33OWWT33P2AZXKZRK35E5SHGA5UAHX) |
| **`init` Transaction** | `d7ce8c31f2a9b6235dc7f94f36d0d49e62918af6772eabc9c12174d075bd2fad` | [Stellar Expert](https://stellar.expert/explorer/testnet/tx/d7ce8c31f2a9b6235dc7f94f36d0d49e62918af6772eabc9c12174d075bd2fad) |
| **`register_service(ai_sum)`** | `d84b83ecdef50630a43e7fcc42f0b0783b23484679c0b1ef600cbc1d74eff479` | [Stellar Expert](https://stellar.expert/explorer/testnet/tx/d84b83ecdef50630a43e7fcc42f0b0783b23484679c0b1ef600cbc1d74eff479) |
| **`register_service(json_ext)`** | `3547155c85a7e09a42b75bb9a91fd742ef1a01cd9b1dfb07ea5bdfc00abdd3dd` | [Stellar Expert](https://stellar.expert/explorer/testnet/tx/3547155c85a7e09a42b75bb9a91fd742ef1a01cd9b1dfb07ea5bdfc00abdd3dd) |
| **`register_service(acct_scan)`** | `febc9433629e16349cb93ce31ea7ef2125d16290e6ed6a0c45cfd3184b72e02b` | [Stellar Expert](https://stellar.expert/explorer/testnet/tx/febc9433629e16349cb93ce31ea7ef2125d16290e6ed6a0c45cfd3184b72e02b) |
| **`deposit(1 XLM)`** | `c8e45d8865746144d4fa327023748a46044a784d814526d21ff5948aba25fae0` | [Stellar Expert](https://stellar.expert/explorer/testnet/tx/c8e45d8865746144d4fa327023748a46044a784d814526d21ff5948aba25fae0) |
| **`pay_call(ai_sum, 1)`** | `c121125b5593610747c6303c0783c67bcc8d40f8ab3808f20d6178b11bec9976` | [Stellar Expert](https://stellar.expert/explorer/testnet/tx/c121125b5593610747c6303c0783c67bcc8d40f8ab3808f20d6178b11bec9976) |

---

## Architecture

```
Client / AI Agent ──(1) POST /api/services/ai_sum──▶ Next.js HTTP 402 API
                  ◀──(2) HTTP 402 + Stellar Terms───
                  ──(3) pay_call() / pay_direct()──▶ Soroban MicroPulseVault (Testnet)
                  ◀──(4) Confirmed txHash (~5s)─────
                  ──(5) Retry + X-MicroPulse-Tx────▶ Next.js Verifier (Soroban RPC Event Check)
                  ◀──(6) HTTP 200 OK + Receipt──────
```

### Repository Layout

- `contracts/micropulse-vault/` — Soroban Rust smart contract (`soroban-sdk v30.1.0`) with unit tests:
  - Non-custodial prepaid vault (`deposit`, `withdraw_deposit`, `pay_call`)
  - Single-tx atomic settlement (`pay_direct`)
  - Provider registry & payouts (`register_service`, `withdraw_earnings`, `list_services`, `get_stats`)
- `web/` — Next.js 15 (App Router) + TypeScript + Tailwind CSS developer console & HTTP 402 API server:
  - `src/lib/micropulse-sdk.ts` — Drop-in `micropulseFetch()` HTTP 402 auto-payment client
  - `src/lib/stellar-server.ts` — Server-side Soroban RPC event proof verifier & replay protection
  - `src/lib/stellar-client.ts` — Dual wallet layer (**Freighter** + **1-Click Friendbot Testnet Wallet**)
  - `src/app/api/services/[serviceId]/route.ts` — 3 live metered endpoints (`ai_sum`, `json_ext`, `acct_scan`) + custom provider services
  - `src/app/api/protocol/route.ts` — Live on-chain stats & service registry endpoint

---

## Quick Start (3 Commands)

No external API keys required—works immediately against the deployed Stellar Testnet contract.

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000`:
1. Click **1-Click Testnet Wallet (Friendbot)** (or connect **Freighter**).
2. Click **Send Unpaid (Trigger 402)** to inspect the live HTTP `402 Payment Required` challenge.
3. Click **Auto-Pay & Run** (or deposit XLM to the vault first and switch to `Prepaid Vault`) to settle on Stellar Testnet and inspect the verified `200 OK` response + Stellar Expert transaction link.
4. Open **Provider Studio** to register your own metered service on-chain and withdraw earned XLM.

---

## Smart Contract Tests & Build

```bash
cd contracts/micropulse-vault
cargo test
stellar contract build
```

All 4 unit tests verify:
- Full vault lifecycle (`register_service` → `deposit` → `pay_call` → `get_stats` → `withdraw_earnings` → `withdraw_deposit`)
- Atomic single-tx `pay_direct`
- `InsufficientBalance` rejection
- Unauthorized service hijack rejection

---

## Security Highlights
- **Non-custodial:** Unused prepaid deposits can be withdrawn anytime via `withdraw_deposit`.
- **On-chain event verification:** API routes inspect real Soroban `("mpulse", "pay_call")` contract events directly via Stellar Testnet RPC.
- **Replay protection:** Consumed transaction hashes return `409 Conflict` on reuse.
- **Zero exposed secrets:** All Testnet config values are public identifiers; Freighter signs natively, and optional demo wallets stay ephemeral in browser `sessionStorage`.
