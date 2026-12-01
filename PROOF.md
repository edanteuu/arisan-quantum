# PROOF — Arisan Quantum

Every claim in the README maps to a check you can run yourself. Testnet:
`qorechain-diana`, EVM chain ID 9800, REST `https://api-testnet.qore.host`,
explorer https://explore.qore.network (switch to Testnet).

## 1. Contract logic is correct (local, no chain needed)

```bash
cd contracts-scaffold
pnpm install
pnpm test
```

Expected: **8 passing** — 6 `ArisanQuantum` tests (create/join order,
deterministic pot rotation across 3 rounds, withdraw, double-contribution /
wrong-amount / non-member / double-join reverts) + 2 scaffold `Counter`
tests. Source: `contracts/Arisan.sol`, `test/Arisan.ts`.

## 2. Web app builds

```bash
pnpm install
pnpm build   # tsc --noEmit && vite build
```

Expected: build succeeds. The QoreX native-lane code is `src/qorex.ts`
(`window.qorex.native.signAndBroadcast`, EIP-6963 rdns `network.qore.qorex`,
REST read-back via the `/lcd-testnet` proxy in `vite.config.ts`).

## 3. Hybrid (post-quantum) transaction proof — deployer account

Deployer (throwaway testnet account, created for this project):

- Native: `qor1cyd9pkn0nzwez7q7qkmrx7vgk0sxyr2ju7zsa5`
- EVM: `0xC11A50DA6f989d91781e05b6337988B3E0620D52`

| Step | Tx hash | How to verify |
|---|---|---|
| Faucet funding | _pending user faucet claim (dashboard sign-in required)_ | `curl -s https://api-testnet.qore.host/cosmos/bank/v1beta1/balances/qor1cyd9pkn0nzwez7q7qkmrx7vgk0sxyr2ju7zsa5` |
| PQC key registration (`pnpm window register`) | _pending funding_ | `curl -s https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/<HASH>` → `code: 0` |
| EVM window open — hybrid-signed (`pnpm window open`) | _pending funding_ | same URL → extension `PQCHybridSignature`, event `pqc_hybrid_verify` status `verified` |
| ArisanQuantum deploy (chain 9800) | _pending funding_ | explorer testnet address page; address in `src/deployment.json` |

> Status at first public commit (1 Dec 2026, 23:40 WIB): the dashboard faucet
> requires a signed-in dashboard account, so funding the deployer is the one
> step waiting on the project owner's browser session. The deploy commands
> above are already wired (`pnpm window register/open`, `pnpm deploy:testnet`)
> and this file will be updated with the hashes immediately after deployment,
> before submission.

## 4. Hybrid check-in proof — in-app (QoreX)

Each contribution sends a hybrid-signed native check-in (memo
`ARISAN:<groupId>:<round>`) through QoreX `signAndBroadcast`, then reads it
back. Verify any such hash without a wallet:

```bash
curl -s https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/<HASH> | python3 -m json.tool
```

Look for: `code: 0`, memo `ARISAN:…`, the `PQCHybridSignature` extension, and
event `pqc_hybrid_verify` with attribute `status = verified`. The app's
public verifier panel performs exactly this check in the browser.

## 5. Scaffold provenance

```bash
npx create-qorechain-dapp@latest arisan-quantum -t viem-wagmi --network testnet --package-manager pnpm
npx create-qorechain-dapp@latest contracts-scaffold -t hardhat --network testnet --package-manager pnpm
```

Scaffold files preserved in-repo: `src/wagmi.ts`, `src/main.tsx`,
`vite.config.ts`, `README.scaffold-viem-wagmi.md`,
`contracts-scaffold/contracts/Counter.sol`, `contracts-scaffold/test/Counter.ts`,
`contracts-scaffold/scripts/window.ts`, `contracts-scaffold/README.md`.
