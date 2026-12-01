import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys ArisanQuantum. On QoreChain the deployer needs a registered
 * ML-DSA-87 key and a live EVM authorisation window first (see README:
 * pnpm window register, then pnpm window open).
 */
export default buildModule("ArisanModule", (m) => {
  const arisan = m.contract("ArisanQuantum", []);
  return { arisan };
});
