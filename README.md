# Arisan Quantum — a quantum-safe Indonesian arisan on QoreChain

**Build Before Q-Day · Quantum Pass (solo beginner) · Diana testnet (EVM 9800)**

> Verify this project in 3 minutes: run the contract tests, open the app, paste
> any hybrid transaction hash into the public verifier, and watch the chain
> itself confirm the post-quantum signature. Every claim below has a hash or a
> command in [PROOF.md](./PROOF.md).

**Live demo:** https://edanteuu.github.io/arisan-quantum/ — open it in a
browser with the QoreX extension (testnet/diana), claim test QOR from the
[faucet](https://dashboard.qorechain.io/faucet), join demo group **1** as
member 3, send the hybrid check-in, contribute 0.1 QOR, and verify the
receipt in-app. Contract: `0x1b32F71D2d52D3a7aeDC9b57Bf81F873C8b469D5`
(Diana, chain 9800).

## The problem

An *arisan* is Indonesia's rotating savings circle: a group of neighbours,
coworkers, or family members each contribute the same amount every round, and
the pot rotates to one member at a time. Millions of Indonesians run arisan
informally — on paper notebooks and WhatsApp screenshots. The pain points are
trust ("did everyone really pay this round?"), proof ("show me the receipt"),
and fairness ("who gets the pot next?").

## Who it is for

Arisan groups in Indonesia and across APAC who want contributions and payout
order they can prove, without trusting a notebook keeper — and without the
records becoming forgeable in a post-quantum future.

## How it works

1. **Create a group** — contribution per round (test QOR) and member count
   (2–20). The creator is member 1.
2. **Members join** — payout order is the join order, fixed and public before
   the first contribution. No lottery, no randomness to manipulate.
3. **Contribute each round** — every contribution is preceded by a *hybrid
   check-in* through the QoreX wallet: a native-lane `MsgSend` (1 uqor,
   memo `ARISAN:<groupId>:<round>`) signed with **both** secp256k1 and
   ML-DSA-87 (NIST FIPS 204). The chain verifies both signatures and emits
   `pqc_hybrid_verify = verified`.
4. **Quantum-safe receipt** — the app reads the check-in transaction back from
   the public REST API and shows a receipt: tx hash, memo, `shield` status,
   and the validator's `pqc_hybrid_verify` verdict. Anyone can re-verify it
   with one click — no wallet needed.
5. **Pot rotates deterministically** — when everyone has contributed, the pot
   is credited to that round's member (pull pattern: `withdraw()`), and the
   next round begins.

### Distinctive feature: proof a classical key theft cannot forge

The built-in **mini Q-Day Drill** simulates a stolen classical key: an
attacker holding only secp256k1 still cannot forge a contribution, because
QoreChain validators require the ML-DSA-87 second signature (4,627 bytes)
that only the real member's QoreX wallet holds. Contributions stay safe even
if a classical key leaks — that is the whole point of building an arisan on a
post-quantum chain.

## Built with the official scaffold (create-qorechain-dapp)

This repo keeps the official scaffolder output intact, in two folders:

```bash
# Web app (repo root) — Vite + React + wagmi + RainbowKit + QoreX
npx create-qorechain-dapp@latest arisan-quantum -t viem-wagmi --network testnet --package-manager pnpm

# Contracts (contracts-scaffold/) — Hardhat 3 + viem + EVM window helper
npx create-qorechain-dapp@latest contracts-scaffold -t hardhat --network testnet --package-manager pnpm
```

The scaffold's original files are preserved (`src/wagmi.ts`, `src/main.tsx`,
`vite.config.ts` with the `/lcd-testnet` REST proxy,
`contracts-scaffold/contracts/Counter.sol` and its tests,
`contracts-scaffold/scripts/window.ts`). The original scaffold README is kept
as [README.scaffold-viem-wagmi.md](./README.scaffold-viem-wagmi.md); the
Hardhat scaffold README is untouched in `contracts-scaffold/README.md`.
Arisan Quantum adds: `contracts-scaffold/contracts/Arisan.sol` + tests, the
QoreX native-lane helpers in `src/qorex.ts`, and the bilingual (ID/EN) app UI
in `src/App.tsx`. The `viem-wagmi` template was chosen because it ships the
official `@qorechain/qorex-rainbowkit` QoreX connector and the REST proxy the
receipt read-back needs.

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm build        # typecheck + production build

cd contracts-scaffold
pnpm install
pnpm test         # 8 passing: 6 ArisanQuantum + 2 scaffold Counter
```

## Deploy (Diana testnet)

```bash
cd contracts-scaffold
# .env: PRIVATE_KEY + QORE_PQC_RECOVERY_CODE for a throwaway testnet account
pnpm window recovery-code   # once, store the QRC1 code in .env
pnpm window status          # shows qor1 + 0x addresses
# fund the qor1 address: https://dashboard.qorechain.io/faucet (100 QOR/day)
pnpm window register        # registers the ML-DSA-87 key (hybrid proof tx)
pnpm window open            # opens the EVM authorisation window (hybrid tx)
pnpm deploy:testnet         # Ignition deploy of ArisanQuantum to chain 9800
```

Deployment addresses and transaction hashes live in
[`src/deployment.json`](./src/deployment.json) and [PROOF.md](./PROOF.md).

## Using the app with QoreX

1. Install the official QoreX extension, create a **new testnet-only wallet**,
   tap the version number 7 times, choose **Switch to testnet (diana)**.
2. Claim test QOR from the faucet to your `qor1…` address.
3. In the app: connect the wallet (QoreX is listed first), connect the native
   lane in the readiness panel, and open an EVM authorisation window **inside
   the QoreX extension** (Any contract, ~3,600 blocks) — a dApp cannot open
   that window for you; the readiness panel reads its live status.
4. Create or join a group, then contribute: approve the hybrid check-in in
   QoreX, approve the EVM contribution, and read your quantum-safe receipt.

## Security notes

- `Arisan.sol`: checks-effects-interactions, reentrancy guard on value-moving
  functions, pull-pattern payouts, exact-amount contributions, one
  contribution per member per round, deterministic payout order.
- No keys, seeds, or `.env` files are committed. The deployer is a throwaway
  testnet account; the linked QoreX wallet is testnet-only.
- Testnet QOR has no value. This is a hackathon demo, not financial advice.

## License

MIT — see [LICENSE](./LICENSE).
