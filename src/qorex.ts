import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";

/**
 * QoreX native-lane helpers (docs.qorechain.io/qorex/dapp-integration).
 * The page never holds the ML-DSA-87 key: QoreX adds the post-quantum
 * signature layer inside signAndBroadcast.
 */

export const DIANA_CHAIN_ID = "qorechain-diana";
// Dev/preview reach the REST API through the vite proxy (/lcd-testnet);
// production builds (GitHub Pages demo) call the public REST directly —
// api-testnet.qore.host sends Access-Control-Allow-Origin: * (verified).
export const REST_PROXY = import.meta.env.PROD ? "https://api-testnet.qore.host" : "/lcd-testnet";

type NativeProvider = {
  capabilities?: string[];
  enable: (chainId: string) => Promise<void>;
  getKey: (chainId: string) => Promise<{ bech32Address: string; algo: string }>;
  signAndBroadcast: (args: {
    chainId: string;
    messages: { typeUrl: string; value: Uint8Array }[];
    memo?: string;
    gasLimit?: number;
  }) => Promise<{ txHash: string; code: number; height?: number; shield?: string }>;
};

declare global {
  interface Window {
    qorex?: { native?: NativeProvider; evm?: unknown };
  }
}

export function nativeProvider(): NativeProvider | undefined {
  return typeof window === "undefined" ? undefined : window.qorex?.native;
}

export function hasQorexNative(): boolean {
  return nativeProvider() !== undefined;
}

/** EIP-6963 detection: QoreX announces rdns "network.qore.qorex". */
export function detectQorexEvm(timeoutMs = 600): Promise<boolean> {
  return new Promise((resolve) => {
    let found = false;
    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<{ info?: { rdns?: string } }>).detail;
      if (detail?.info?.rdns === "network.qore.qorex") found = true;
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      resolve(found);
    }, timeoutMs);
  });
}

export async function connectNative(): Promise<{ bech32Address: string; algo: string }> {
  const provider = nativeProvider();
  if (!provider) throw new Error("QoreX not detected. Install the QoreX extension first.");
  await provider.enable(DIANA_CHAIN_ID);
  return provider.getKey(DIANA_CHAIN_ID);
}

export type CheckInResult = { txHash: string; code: number; shield?: string; memo: string };

/**
 * Hybrid check-in: a 1-uqor self-transfer with memo ARISAN:<groupId>:<round>,
 * signed hybrid (secp256k1 + ML-DSA-87) by QoreX. The chain emits
 * pqc_hybrid_verify=verified, which the receipt panel reads back.
 */
export async function hybridCheckIn(from: string, groupId: bigint, round: number): Promise<CheckInResult> {
  const provider = nativeProvider();
  if (!provider) throw new Error("QoreX not detected.");
  if (provider.capabilities && !provider.capabilities.includes("signAndBroadcast")) {
    throw new Error("Please update QoreX (signAndBroadcast capability missing).");
  }
  await provider.enable(DIANA_CHAIN_ID);
  const memo = `ARISAN:${groupId.toString()}:${round}`;
  const msg = MsgSend.fromPartial({
    fromAddress: from,
    toAddress: from,
    amount: [{ denom: "uqor", amount: "1" }],
  });
  const res = await provider.signAndBroadcast({
    chainId: DIANA_CHAIN_ID,
    messages: [{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: MsgSend.encode(msg).finish() }],
    memo,
    gasLimit: 400000,
  });
  return { txHash: res.txHash, code: res.code, shield: res.shield, memo };
}

export type TxVerdict = {
  found: boolean;
  code?: number;
  height?: string;
  memo?: string;
  hybridVerified: boolean;
  hasPqcExtension: boolean;
  sender?: string;
  raw?: string;
};

/** Read a transaction back from the public REST API and check its hybrid proof. */
export async function verifyTx(txHash: string): Promise<TxVerdict> {
  const hash = txHash.trim().toUpperCase().replace(/^0X/, "");
  const res = await fetch(`${REST_PROXY}/cosmos/tx/v1beta1/txs/${hash}`);
  if (!res.ok) return { found: false, hybridVerified: false, hasPqcExtension: false, raw: `HTTP ${res.status}` };
  const body = (await res.json()) as {
    tx?: { body?: { memo?: string; messages?: { from_address?: string }[] } };
    tx_response?: {
      code?: number;
      height?: string;
      events?: { type: string; attributes?: { key: string; value: string }[] }[];
      tx?: { auth_info?: { extension_options?: { "@type"?: string }[] } };
    };
  };
  const events = body.tx_response?.events ?? [];
  const hybridVerified = events.some(
    (e) =>
      e.type === "pqc_hybrid_verify" &&
      (e.attributes ?? []).some((a) => a.key === "status" && a.value === "verified"),
  );
  const ext = body.tx_response?.tx?.auth_info?.extension_options ?? [];
  const hasPqcExtension = JSON.stringify(body).includes("PQCHybridSignature") || ext.length > 0;
  return {
    found: true,
    code: body.tx_response?.code,
    height: body.tx_response?.height,
    memo: body.tx?.body?.memo,
    hybridVerified,
    hasPqcExtension,
    sender: body.tx?.body?.messages?.[0]?.from_address,
  };
}
