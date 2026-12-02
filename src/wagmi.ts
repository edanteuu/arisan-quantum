import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { qorechain, qorechainTestnet } from "@qorechain/evm";
import { qorexWallet } from "@qorechain/qorex-rainbowkit";
import { createConfig, http } from "wagmi";

// QoreX first, then any other injected (EIP-1193) wallet. Neither uses
// WalletConnect, so the project id is only a placeholder unless you add a
// WalletConnect-based wallet.
//
// Fix (Arisan Quantum): qorexWallet() snapshots its `installed` flag when
// this config is built, which can race QoreX's EIP-6963 announcement right
// after a page refresh and leave the modal stuck on "Get QoreX". Ask for
// announcements up front and mark the wallet installed: the connector
// resolves its provider lazily at connect time, so the click still lands
// on the real QoreX provider (and errors cleanly if it truly is absent).
if (typeof window !== "undefined") {
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}
const qorexWalletAlwaysOffered = () => ({
  ...qorexWallet({ pollAccountsOnFocus: true }),
  installed: true,
});
const connectors = connectorsForWallets(
  [
    {
      groupName: "Recommended",
      wallets: [qorexWalletAlwaysOffered, injectedWallet],
    },
  ],
  {
    appName: "Arisan Quantum",
    projectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? "unused",
  },
);

// The testnet is listed first, so a fresh connection lands there.
export const config = createConfig({
  chains: [qorechainTestnet, qorechain],
  connectors,
  transports: {
    [qorechainTestnet.id]: http(),
    [qorechain.id]: http(),
  },
});

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
