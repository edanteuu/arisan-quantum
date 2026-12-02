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
| Faucet funding | User QoreX faucet claim `D98FD413138EEFEE81F004889093C5E5EACB5657A4AF344A50B407DA92DD0C1E` (100 QOR), then 20 QOR sent to the deployer | `curl -s https://api-testnet.qore.host/cosmos/bank/v1beta1/balances/qor1cyd9pkn0nzwez7q7qkmrx7vgk0sxyr2ju7zsa5` |
| PQC key registration (`pnpm window register`) | `5D8C7DF8913D4788494B030B3AF3EE324E8BDFFAE2E571B07D5FAAFDA6FFC430` | `curl -s https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/5D8C7DF8913D4788494B030B3AF3EE324E8BDFFAE2E571B07D5FAAFDA6FFC430` → `code: 0` |
| EVM window open — hybrid-signed (`pnpm window open`) | `4E283973928809BCE3D0E6EDA36253B03B21F68300C5BE3A73992A52DE1B4479` (7200 blocks / 20 txs; an earlier 600-block window `D975251928E9B5802771451439B318E614054949BB834EBD767C3F47D99500F2` expired unused) | same URL pattern → extension `PQCHybridSignature`, event `pqc_hybrid_verify` status `verified`, event `pqc_evm_window_opened` expiry_height 11129988 |
| ArisanQuantum deploy (chain 9800) | Contract `0x1b32F71D2d52D3a7aeDC9b57Bf81F873C8b469D5`, deploy tx `0x3cc175db06be1cc39cc0811581272d3fe0f2144f841a1e1663121df79ce891bf` | explorer testnet address page; address in `src/deployment.json`; `eth_getCode` returns 3610 bytes |
| Demo group seeded (`seed-demo.ts`) | Group **1** (0.1 QOR/round, 3 members): deployer is member 1, seed member `0xBE3A1E91B858f200b98EBDE1d569b6556360E893` joined in tx `0xfd9e00609cfee4e13f4dcbf3cae35d8bf86344c0f91a788931c9013e5ecc0e86`; seat 3 is open for the QoreX demo account | `groups(1)` → memberCount 2, started false |

> Status 2 Dec 2026: deployed. The deployer was funded with 20 QOR from the
> project owner's QoreX testnet account (faucet claim above); registration,
> window opening and deployment were then executed with the commands in this
> repo (`window register`, `window open`, Hardhat Ignition `ArisanModule`).

### Demo seed groups (live on Diana)

`scripts/seed-demo.ts` prepared demo groups **0** and **1** (0.1 QOR/round,
3 members each; two seeding runs overlapped, both groups are identically
seeded): the deployer created them and a generated seed member joined; the
third seat of each is open for the QoreX user in the app. **Group 1 is the
primary demo group** for the live demo and video.

| Step | Tx hash |
|---|---|
| Seed member funding — hybrid MsgSend 5 QOR, memo `ARISAN:seed-fund` | `C815D326BF1DFEC523D51425C38D295CA7FCA6B22DA233A0104DF7CA1578604F` |
| Seed member PQC registration | `1F50309379A694348DB3EB7E99906C44A320D0C31285FDFE4AD84A9C3FA6E1E3` |
| Seed member EVM window open (hybrid) | `1054A098A6145F050184A8337C1AEC7DFC656FA6AB57486A397F3119E265569F` |
| `createGroup(0.1 QOR, 3)` → group 0 | `0x4ba8adc7ea7df50b0a0a3d9656cddb2751c374725bc8706806c45ef8c16a664a` |
| Seed member `joinGroup(0)` | `0x7f2ec6942c7a954bc145d95116216472c6b5ca79bfb1c5e617a3a38f3f980a29` |
| Seed member `joinGroup(1)` | `0xfd9e00609cfee4e13f4dcbf3cae35d8bf86344c0f91a788931c9013e5ecc0e86` |

Members of groups 0 and 1: deployer `0xC11A50DA6f989d91781e05b6337988B3E0620D52`,
seed member `0xBE3A1E91B858f200b98EBDE1d569b6556360E893`
(native `qor1hcapaydctreqpwvwhhsa26dk243kp6ynjqzfzl`). Verify with
`groupCount()` (= 2) / `groups(1)` / `getMembers(1)` on the contract, or
the explorer.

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
