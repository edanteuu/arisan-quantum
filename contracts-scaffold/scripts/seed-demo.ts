/**
 * seed-demo.ts - prepare a live arisan demo group on Diana testnet.
 *
 * Phase 1 (default): deployer creates a 3-member group (0.1 QOR/round),
 * a generated seed member joins, and both contribute round 1. The third
 * seat stays open for the QoreX user, who joins + contributes in the app
 * (that final contribution credits the round-1 pot).
 * Phase 2 (--round): deployer + seed member contribute the current round,
 * so the QoreX user's contribution completes it again.
 *
 * Every CLI account gets a registered ML-DSA-87 key and an EVM window via
 * the same SDK flow as scripts/window.ts. Secrets stay in .env files
 * (gitignored). Requires: deployer funded (faucet), ArisanQuantum deployed
 * (ARISAN_ADDRESS in .env), deployer window open.
 *
 * Usage: pnpm tsx --env-file=.env scripts/seed-demo.ts [--round]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

import { StargateClient } from "@cosmjs/stargate";
import {
  EthNativeSigner,
  buildRegisterPqcKeyMsg,
  fetchPqcStatus,
  generatePqcRecoveryCode,
  isValidRecoveryCode,
  openEvmWindowMsg,
  signProofOfPossession,
  unifiedAccountFromSeed,
  type UnifiedAccount,
} from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";
import { createPublicClient, createWalletClient, http, parseEther, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const REST = "https://api-testnet.qore.host";
const RPC = "https://rpc-testnet.qore.host";
const EVM_RPC = "https://evm-testnet.qore.host";
const CHAIN_ID = "qorechain-diana";
const FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };
const CONTRIBUTION = parseEther("0.1");

const arisanAbi = [
  { type: "function", name: "createGroup", stateMutability: "nonpayable", inputs: [{ name: "contribution", type: "uint256" }, { name: "maxMembers", type: "uint8" }], outputs: [{ name: "groupId", type: "uint256" }] },
  { type: "function", name: "joinGroup", stateMutability: "nonpayable", inputs: [{ name: "groupId", type: "uint256" }], outputs: [] },
  { type: "function", name: "contribute", stateMutability: "payable", inputs: [{ name: "groupId", type: "uint256" }], outputs: [] },
  { type: "function", name: "groupCount", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "isMember", stateMutability: "view", inputs: [{ name: "", type: "uint256" }, { name: "", type: "address" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "groups", stateMutability: "view", inputs: [{ name: "", type: "uint256" }], outputs: [{ name: "creator", type: "address" }, { name: "contribution", type: "uint256" }, { name: "maxMembers", type: "uint8" }, { name: "memberCount", type: "uint8" }, { name: "round", type: "uint8" }, { name: "paidThisRound", type: "uint8" }, { name: "started", type: "bool" }, { name: "finished", type: "bool" }] },
] as const;

function accountFromEnv(keyVar: string, codeVar: string): UnifiedAccount {
  const key = process.env[keyVar]?.trim();
  const code = process.env[codeVar]?.trim();
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key) || !code || !isValidRecoveryCode(code)) {
    throw new Error(`Set ${keyVar} and ${codeVar} in .env`);
  }
  return unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.slice(2), "hex")), { recoveryCode: code });
}

function seedMember(): { acc: UnifiedAccount; key: Hex } {
  const file = ".env.demo-members";
  if (existsSync(file)) {
    const env = Object.fromEntries(
      readFileSync(file, "utf8").split("\n").filter((l) => l.includes("=")).map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i), l.slice(i + 1)];
      }),
    );
    process.env.MEMBER1_KEY = env.MEMBER1_KEY;
    process.env.MEMBER1_CODE = env.MEMBER1_CODE;
    return { acc: accountFromEnv("MEMBER1_KEY", "MEMBER1_CODE"), key: env.MEMBER1_KEY as Hex };
  }
  const key = `0x${randomBytes(32).toString("hex")}` as Hex;
  const code = generatePqcRecoveryCode();
  writeFileSync(file, `MEMBER1_KEY=${key}\nMEMBER1_CODE=${code}\n`, { mode: 0o600 });
  process.env.MEMBER1_KEY = key;
  process.env.MEMBER1_CODE = code;
  return { acc: accountFromEnv("MEMBER1_KEY", "MEMBER1_CODE"), key };
}

async function sequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${address}`);
  if (!res.ok) throw new Error(`account ${address} query failed: HTTP ${res.status} (fund it first)`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

async function broadcast(acc: UnifiedAccount, mode: "hybrid" | "classical", messages: unknown[], memo = ""): Promise<string> {
  const { accountNumber, sequence: seq } = await sequence(acc.cosmos);
  const signer = new EthNativeSigner(acc, { signMode: mode, rest: REST });
  const transport = await StargateClient.connect(RPC);
  try {
    const res = await signer.signAndBroadcast(transport, {
      chainId: CHAIN_ID, accountNumber, sequence: seq, fee: FEE,
      messages: messages as Parameters<EthNativeSigner["sign"]>[0]["messages"], memo,
    });
    return res.transactionHash;
  } finally {
    transport.disconnect();
  }
}

async function ensureWindow(acc: UnifiedAccount): Promise<void> {
  const pqc = await fetchPqcStatus({ rest: REST, address: acc.cosmos });
  if (!pqc.registered) {
    const proof = signProofOfPossession({ chainId: CHAIN_ID, account: acc.cosmos, keypair: acc.pqc });
    const hash = await broadcast(acc, "classical", [buildRegisterPqcKeyMsg(acc.cosmos, { pqcKeypair: acc.pqc, proofOfPossession: proof })]);
    console.log(`registered PQC key for ${acc.cosmos}: ${hash}`);
  }
  const perTx = evmWindowCost({ gas: 3_000_000n, maxFeePerGas: 250_000_000_000n });
  const hash = await broadcast(acc, "hybrid", [
    openEvmWindowMsg({ sender: acc.cosmos, blocks: 3600n, maxTxs: 20n, maxValue: perTx * 20n }),
  ]);
  console.log(`opened EVM window for ${acc.cosmos}: ${hash}`);
}

function evmWallet(key: Hex) {
  const chain = { id: 9800, name: "QoreChain Testnet", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [EVM_RPC] } } } as const;
  return createWalletClient({ account: privateKeyToAccount(key), chain, transport: http() });
}

async function main(): Promise<void> {
  const arisan = process.env.ARISAN_ADDRESS as Address | undefined;
  if (!arisan) throw new Error("Set ARISAN_ADDRESS in .env (deployed ArisanQuantum address)");
  const deployerKey = process.env.PRIVATE_KEY as Hex;
  const deployer = accountFromEnv("PRIVATE_KEY", "QORE_PQC_RECOVERY_CODE");
  const member = seedMember();
  console.log(`deployer: ${deployer.evm} (${deployer.cosmos})`);
  console.log(`seed member: ${member.acc.evm} (${member.acc.cosmos})`);

  // Fund the seed member with 5 QOR from the deployer (hybrid MsgSend).
  const balRes = await fetch(`${REST}/cosmos/bank/v1beta1/balances/${member.acc.cosmos}`);
  const bal = (await balRes.json()) as { balances?: { denom: string; amount: string }[] };
  const uqor = BigInt(bal.balances?.find((b) => b.denom === "uqor")?.amount ?? "0");
  if (uqor < 1_000_000n) {
    const { MsgSend } = await import("cosmjs-types/cosmos/bank/v1beta1/tx");
    const msg = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: MsgSend.fromPartial({ fromAddress: deployer.cosmos, toAddress: member.acc.cosmos, amount: [{ denom: "uqor", amount: "5000000" }] }) };
    console.log(`funded seed member: ${await broadcast(deployer, "hybrid", [msg], "ARISAN:seed-fund")}`);
  }
  await ensureWindow(member.acc);

  const pub = createPublicClient({ transport: http(EVM_RPC) });
  const dWallet = evmWallet(deployerKey);
  const mWallet = evmWallet(member.key);
  const groupCount = await pub.readContract({ address: arisan, abi: arisanAbi, functionName: "groupCount" });

  if (process.argv.includes("--round")) {
    const groupId = groupCount - 1n;
    const group = await pub.readContract({ address: arisan, abi: arisanAbi, functionName: "groups", args: [groupId] });
    console.log(`group ${groupId}: round ${group[4]}, started=${group[6]}`);
    for (const [name, wallet] of [["deployer", dWallet], ["seed member", mWallet]] as const) {
      const hash = await wallet.writeContract({ address: arisan, abi: arisanAbi, functionName: "contribute", args: [groupId], value: CONTRIBUTION });
      await pub.waitForTransactionReceipt({ hash });
      console.log(`${name} contributed: ${hash}`);
    }
    console.log("Now the QoreX user contributes in the app to complete the round.");
    return;
  }

  // Reuse the latest open group if one exists (idempotent re-runs); create
  // only when there is no group still waiting for members.
  let groupId: bigint | null = null;
  if (groupCount > 0n) {
    const last = await pub.readContract({ address: arisan, abi: arisanAbi, functionName: "groups", args: [groupCount - 1n] });
    if (!last[6] && !last[7] && last[3] < last[2]) groupId = groupCount - 1n;
  }
  if (groupId === null) {
    const createHash = await dWallet.writeContract({ address: arisan, abi: arisanAbi, functionName: "createGroup", args: [CONTRIBUTION, 3] });
    await pub.waitForTransactionReceipt({ hash: createHash });
    groupId = groupCount;
    console.log(`created group ${groupId}: ${createHash}`);
  } else {
    console.log(`reusing open group ${groupId}`);
  }
  const joined = await pub.readContract({ address: arisan, abi: arisanAbi, functionName: "isMember", args: [groupId, member.acc.evm] });
  if (!joined) {
    const joinHash = await mWallet.writeContract({ address: arisan, abi: arisanAbi, functionName: "joinGroup", args: [groupId] });
    await pub.waitForTransactionReceipt({ hash: joinHash });
    console.log(`seed member joined: ${joinHash}`);
  }
  console.log(`Demo group ready: ID ${groupId}. QoreX user joins as member 3 in the app, then everyone contributes (run with --round for the CLI members).`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
