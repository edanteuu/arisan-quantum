import { ConnectButton } from "@rainbow-me/rainbowkit";
import { evmWindowStatus, qorechainTestnet } from "@qorechain/evm";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatEther, parseEther, type Address } from "viem";
import { useAccount, useBalance, useReadContract, useWriteContract } from "wagmi";

import { arisanAbi } from "./arisanAbi.js";
import deployment from "./deployment.json";
import {
  connectNative,
  detectQorexEvm,
  hasQorexNative,
  hybridCheckIn,
  verifyTx,
  REST_PROXY,
  type CheckInResult,
  type TxVerdict,
} from "./qorex.js";

const ARISAN = deployment.arisanQuantum as Address;
const DEPLOYED = ARISAN !== "0x0000000000000000000000000000000000000000";
const EXPLORER = "https://explore.qore.network";

const T = {
  id: {
    tagline: "Arisan Indonesia yang quantum-safe di testnet QoreChain Diana",
    how: "Buat grup, anggota iuran test QOR tiap ronde, pot cair bergiliran sesuai urutan bergabung — tanpa undian. Setiap iuran didahului check-in hybrid lewat QoreX (tanda tangan ganda secp256k1 + ML-DSA-87) dan menghasilkan kwitansi yang bisa diverifikasi siapa pun dari data publik chain.",
    readiness: "Kesiapan QoreX",
    qorexDetected: "QoreX terdeteksi",
    qorexMissing: "QoreX belum terdeteksi — install extension resmi, buat wallet testnet BARU, tap nomor versi 7× lalu Switch to testnet (diana).",
    connectNative: "Hubungkan lane native QoreX",
    nativeAddr: "Address native (qor1)",
    evmWindow: "Jendela otorisasi EVM",
    windowNone: "belum terbuka — buka DI DALAM extension QoreX (kartu EVM access window, pilih Any contract, jendela panjang ±3.600 blok). dApp tidak bisa membukanya untukmu.",
    windowLive: "aktif",
    faucet: "Ambil 100 test QOR gratis (faucet)",
    create: "Buat grup arisan",
    contribution: "Iuran per ronde (QOR)",
    maxMembers: "Jumlah anggota (2–20)",
    createBtn: "Buat grup",
    join: "Gabung grup",
    groupId: "ID grup",
    joinBtn: "Gabung",
    group: "Grup",
    round: "Ronde",
    members: "Anggota (urutan cair pot)",
    nextRecipient: "Penerima pot ronde ini",
    paid: "sudah iuran",
    contribute: "Iuran sekarang (check-in hybrid + bayar)",
    checkingIn: "Check-in hybrid lewat QoreX… setujui di extension",
    paying: "Mengirim iuran EVM…",
    withdraw: "Tarik pot saya",
    pending: "Pot menunggu ditarik",
    receipts: "Kwitansi quantum-safe saya",
    verify: "Verifikasi ulang dari chain",
    verifier: "Verifikator publik (tanpa wallet)",
    verifierHint: "Tempel hash transaksi Cosmos apa pun — app membaca chain publik dan menunjukkan apakah tanda tangan post-quantum-nya terverifikasi validator.",
    verifyBtn: "Verifikasi",
    drill: "Q-Day Drill mini",
    drillText: "Simulasi: kunci klasik (secp256k1) seorang anggota dicuri penyerang kuantum. Penyerang mencoba memalsukan iuran — validator menolak karena transaksi QoreChain wajib membawa tanda tangan kedua ML-DSA-87 (4.627 byte) yang hanya dimiliki wallet QoreX anggota asli. Iuran dan pot tetap aman.",
    drillBtn: "Jalankan simulasi serangan",
    drillFail: "DITOLAK validator: tanda tangan ML-DSA-87 tidak ada. Iuran asli tetap aman.",
    notDeployed: "Kontrak belum terdeploy (menunggu faucet untuk akun deployer). Panel verifikator & drill tetap bisa dicoba.",
    finished: "Selesai — semua pot sudah bergiliran",
    waiting: "Menunggu anggota penuh",
  },
  en: {
    tagline: "A quantum-safe Indonesian arisan on the QoreChain Diana testnet",
    how: "Create a group, every member contributes test QOR each round, and the pot rotates in fixed join order — no lottery. Every contribution is preceded by a hybrid check-in through QoreX (dual secp256k1 + ML-DSA-87 signatures) and produces a receipt anyone can verify from public chain data.",
    readiness: "QoreX readiness",
    qorexDetected: "QoreX detected",
    qorexMissing: "QoreX not detected — install the official extension, create a NEW testnet wallet, tap the version number 7 times, then Switch to testnet (diana).",
    connectNative: "Connect QoreX native lane",
    nativeAddr: "Native address (qor1)",
    evmWindow: "EVM authorisation window",
    windowNone: "not open — open it INSIDE the QoreX extension (EVM access window card, Any contract, long window ~3,600 blocks). A dApp cannot open it for you.",
    windowLive: "live",
    faucet: "Get 100 free test QOR (faucet)",
    create: "Create an arisan group",
    contribution: "Contribution per round (QOR)",
    maxMembers: "Members (2–20)",
    createBtn: "Create group",
    join: "Join a group",
    groupId: "Group ID",
    joinBtn: "Join",
    group: "Group",
    round: "Round",
    members: "Members (payout order)",
    nextRecipient: "This round's recipient",
    paid: "contributed",
    contribute: "Contribute now (hybrid check-in + pay)",
    checkingIn: "Hybrid check-in via QoreX… approve in the extension",
    paying: "Sending EVM contribution…",
    withdraw: "Withdraw my pot",
    pending: "Pot waiting to withdraw",
    receipts: "My quantum-safe receipts",
    verify: "Re-verify from chain",
    verifier: "Public verifier (no wallet needed)",
    verifierHint: "Paste any Cosmos transaction hash — the app reads the public chain and shows whether its post-quantum signature was verified by validators.",
    verifyBtn: "Verify",
    drill: "Mini Q-Day Drill",
    drillText: "Simulation: a member's classical (secp256k1) key is stolen by a quantum attacker. The attacker tries to forge a contribution — validators reject it because QoreChain transactions must also carry the ML-DSA-87 second signature (4,627 bytes) that only the real member's QoreX wallet holds. Contributions and pots stay safe.",
    drillBtn: "Run the attack simulation",
    drillFail: "REJECTED by validators: ML-DSA-87 signature missing. The real contribution stays safe.",
    notDeployed: "Contract not deployed yet (waiting on faucet funding for the deployer). The verifier and drill panels still work.",
    finished: "Finished — every pot has rotated",
    waiting: "Waiting for the group to fill",
  },
} as const;

type Lang = keyof typeof T;
type Receipt = CheckInResult & { groupId: string; round: number; verdict?: TxVerdict };

function WindowStatus({ address, lang }: { address: Address; lang: Lang }) {
  const t = T[lang];
  const { data, isLoading } = useQuery({
    queryKey: ["evm-window", address],
    queryFn: () => evmWindowStatus({ rest: REST_PROXY, address }),
    refetchInterval: 10_000,
  });
  if (isLoading) return <p>{t.evmWindow}: …</p>;
  if (!data?.found || !data.live) return <p>{t.evmWindow}: {t.windowNone}</p>;
  return (
    <p>
      {t.evmWindow}: {t.windowLive} ({data.remainingBlocks.toString()} blocks, {data.remainingTxs.toString()} txs)
    </p>
  );
}

function GroupView({ groupId, lang, native, onReceipt }: { groupId: bigint; lang: Lang; native?: string; onReceipt: (r: Receipt) => void }) {
  const t = T[lang];
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const { data: group } = useReadContract({
    address: ARISAN, abi: arisanAbi, functionName: "groups", args: [groupId],
    query: { enabled: DEPLOYED, refetchInterval: 8_000 },
  });
  const { data: members } = useReadContract({
    address: ARISAN, abi: arisanAbi, functionName: "getMembers", args: [groupId],
    query: { enabled: DEPLOYED, refetchInterval: 8_000 },
  });
  const { data: nextRecipient } = useReadContract({
    address: ARISAN, abi: arisanAbi, functionName: "nextRecipient", args: [groupId],
    query: { enabled: DEPLOYED, refetchInterval: 8_000 },
  });
  const { data: pending } = useReadContract({
    address: ARISAN, abi: arisanAbi, functionName: "pendingWithdrawal",
    args: [address ?? "0x0000000000000000000000000000000000000000"],
    query: { enabled: DEPLOYED && !!address, refetchInterval: 8_000 },
  });

  if (!DEPLOYED) return <p>{t.notDeployed}</p>;
  if (!group) return <p>…</p>;
  const [creator, contribution, , memberCount, round, paidThisRound, started, finished] = group;

  async function contribute() {
    setError("");
    try {
      if (!native) throw new Error("Connect the QoreX native lane first (readiness panel).");
      setBusy(t.checkingIn);
      const checkIn = await hybridCheckIn(native, groupId, Number(round));
      const verdict = await verifyTx(checkIn.txHash);
      onReceipt({ ...checkIn, groupId: groupId.toString(), round: Number(round), verdict });
      setBusy(t.paying);
      await writeContractAsync({
        address: ARISAN, abi: arisanAbi, functionName: "contribute", args: [groupId], value: contribution,
      });
      setBusy("");
    } catch (e) {
      setBusy("");
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <section style={card}>
      <h3>
        {t.group} #{groupId.toString()} — {finished ? t.finished : started ? `${t.round} ${Number(round) + 1}` : t.waiting}
      </h3>
      <p>
        {t.contribution}: {formatEther(contribution)} QOR · {t.members}: {memberCount.toString()} · {t.paid}:{" "}
        {paidThisRound.toString()}/{memberCount.toString()}
      </p>
      <p>
        {t.nextRecipient}: <code>{nextRecipient}</code>
      </p>
      <ol>
        {(members ?? []).map((m, i) => (
          <li key={m}>
            <code>{m}</code> {i === Number(round) && started && !finished ? "←" : ""} {m === creator ? "(creator)" : ""}
          </li>
        ))}
      </ol>
      {started && !finished && (
        <button type="button" disabled={!!busy} onClick={contribute} style={btn}>
          {busy || t.contribute}
        </button>
      )}
      {pending !== undefined && pending > 0n && (
        <p>
          {t.pending}: {formatEther(pending)} QOR{" "}
          <button
            type="button"
            style={btn}
            onClick={() => writeContractAsync({ address: ARISAN, abi: arisanAbi, functionName: "withdraw" })}
          >
            {t.withdraw}
          </button>
        </p>
      )}
      {error && <p style={{ color: "#b91c1c" }}>{error}</p>}
    </section>
  );
}

const card: React.CSSProperties = { border: "1px solid #ddd", borderRadius: 12, padding: 16, margin: "16px 0" };
const btn: React.CSSProperties = { padding: "8px 14px", borderRadius: 8, cursor: "pointer" };

export function App() {
  const [lang, setLang] = useState<Lang>("id");
  const t = T[lang];
  const { address, chainId, isConnected } = useAccount();
  const { data: balance } = useBalance({ address });
  const { writeContractAsync } = useWriteContract();

  const [qorexEvm, setQorexEvm] = useState(false);
  const [native, setNative] = useState<string>();
  const [nativeError, setNativeError] = useState("");
  const [contribution, setContribution] = useState("0.1");
  const [maxMembers, setMaxMembers] = useState(3);
  const [joinId, setJoinId] = useState("0");
  const [viewId, setViewId] = useState<bigint>(0n);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [verifyHash, setVerifyHash] = useState("");
  const [verdict, setVerdict] = useState<TxVerdict>();
  const [drillRun, setDrillRun] = useState(false);

  useEffect(() => {
    detectQorexEvm().then(setQorexEvm);
  }, []);

  const { data: groupCount } = useReadContract({
    address: ARISAN, abi: arisanAbi, functionName: "groupCount",
    query: { enabled: DEPLOYED, refetchInterval: 10_000 },
  });

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 760, margin: "2rem auto", padding: "0 1rem" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Arisan Quantum</h1>
        <div>
          <button type="button" style={btn} onClick={() => setLang("id")}>ID</button>{" "}
          <button type="button" style={btn} onClick={() => setLang("en")}>EN</button>
        </div>
      </header>
      <p><strong>{t.tagline}</strong></p>
      <p>{t.how}</p>
      <ConnectButton />
      {isConnected && address && (
        <p>
          <code>{address}</code> · chain {chainId} (Diana = {qorechainTestnet.id}) ·{" "}
          {balance ? `${formatEther(balance.value)} QOR` : "…"}
        </p>
      )}

      <section style={card}>
        <h3>{t.readiness}</h3>
        <p>{hasQorexNative() || qorexEvm ? `✅ ${t.qorexDetected}` : `⚠️ ${t.qorexMissing}`}</p>
        <p>
          <a href="https://dashboard.qorechain.io/faucet" target="_blank" rel="noreferrer">{t.faucet}</a>
        </p>
        {native ? (
          <p>{t.nativeAddr}: <code>{native}</code></p>
        ) : (
          <button
            type="button" style={btn}
            onClick={async () => {
              try {
                const key = await connectNative();
                setNative(key.bech32Address);
              } catch (e) {
                setNativeError(e instanceof Error ? e.message : String(e));
              }
            }}
          >
            {t.connectNative}
          </button>
        )}
        {nativeError && <p style={{ color: "#b91c1c" }}>{nativeError}</p>}
        {isConnected && address && <WindowStatus address={address} lang={lang} />}
      </section>

      <section style={card}>
        <h3>{t.create}</h3>
        <label>
          {t.contribution}{" "}
          <input value={contribution} onChange={(e) => setContribution(e.target.value)} size={6} />
        </label>{" "}
        <label>
          {t.maxMembers}{" "}
          <input type="number" min={2} max={20} value={maxMembers} onChange={(e) => setMaxMembers(Number(e.target.value))} size={4} />
        </label>{" "}
        <button
          type="button" style={btn} disabled={!DEPLOYED}
          onClick={async () => {
            await writeContractAsync({
              address: ARISAN, abi: arisanAbi, functionName: "createGroup",
              args: [parseEther(contribution), maxMembers],
            });
            if (groupCount !== undefined) setViewId(groupCount);
          }}
        >
          {t.createBtn}
        </button>
        <h3>{t.join}</h3>
        <label>
          {t.groupId} <input value={joinId} onChange={(e) => setJoinId(e.target.value)} size={4} />
        </label>{" "}
        <button
          type="button" style={btn}
          onClick={() => {
            const id = BigInt(joinId || "0");
            setViewId(id);
            if (DEPLOYED) writeContractAsync({ address: ARISAN, abi: arisanAbi, functionName: "joinGroup", args: [id] });
          }}
        >
          {t.joinBtn}
        </button>
        {groupCount !== undefined && <p>{t.group}: {groupCount.toString()}</p>}
      </section>

      <GroupView groupId={viewId} lang={lang} native={native} onReceipt={(r) => setReceipts((prev) => [r, ...prev])} />

      <section style={card}>
        <h3>{t.receipts}</h3>
        {receipts.length === 0 && <p>—</p>}
        {receipts.map((r) => (
          <div key={r.txHash} style={{ borderTop: "1px solid #eee", padding: "8px 0" }}>
            <p>
              {t.group} #{r.groupId} · {t.round} {r.round + 1} · memo <code>{r.memo}</code> · shield: {r.shield ?? "?"}
            </p>
            <p>
              tx <code>{r.txHash}</code>{" "}
              <a href={`${EXPLORER}/tx/${r.txHash}`} target="_blank" rel="noreferrer">explorer</a>
            </p>
            <p>
              pqc_hybrid_verify: {r.verdict?.hybridVerified ? "✅ verified" : "…"} · code {r.verdict?.code ?? "?"} · height{" "}
              {r.verdict?.height ?? "?"}
            </p>
            <button
              type="button" style={btn}
              onClick={async () => {
                const v = await verifyTx(r.txHash);
                setReceipts((prev) => prev.map((x) => (x.txHash === r.txHash ? { ...x, verdict: v } : x)));
              }}
            >
              {t.verify}
            </button>
          </div>
        ))}
      </section>

      <section style={card}>
        <h3>{t.verifier}</h3>
        <p>{t.verifierHint}</p>
        <input value={verifyHash} onChange={(e) => setVerifyHash(e.target.value)} size={48} placeholder="TX HASH" />{" "}
        <button type="button" style={btn} onClick={async () => setVerdict(await verifyTx(verifyHash))}>
          {t.verifyBtn}
        </button>
        {verdict && (
          <p>
            {verdict.found
              ? `code ${verdict.code} · height ${verdict.height} · memo ${verdict.memo ?? "-"} · pqc_hybrid_verify: ${
                  verdict.hybridVerified ? "✅ verified" : "❌ not verified"
                } · PQCHybridSignature: ${verdict.hasPqcExtension ? "present" : "absent"}`
              : "not found"}
          </p>
        )}
      </section>

      <section style={card}>
        <h3>{t.drill}</h3>
        <p>{t.drillText}</p>
        <button type="button" style={btn} onClick={() => setDrillRun(true)}>{t.drillBtn}</button>
        {drillRun && <p>🛡️ {t.drillFail}</p>}
      </section>

      <footer>
        <p>
          Diana testnet · EVM 9800 · contract <code>{ARISAN}</code> ·{" "}
          <a href="https://docs.qorechain.io/build-before-qday/overview/" target="_blank" rel="noreferrer">Build Before Q-Day</a>
        </p>
      </footer>
    </main>
  );
}
