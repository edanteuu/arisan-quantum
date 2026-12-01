import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";

const CONTRIBUTION = 100000000000000000n; // 0.1 QOR

describe("ArisanQuantum", async () => {
  const { viem } = await network.create();
  const [creator, member2, member3, outsider] = await viem.getWalletClients();

  async function startedGroup() {
    const arisan = await viem.deployContract("ArisanQuantum");
    await arisan.write.createGroup([CONTRIBUTION, 3], { account: creator.account });
    await arisan.write.joinGroup([0n], { account: member2.account });
    await arisan.write.joinGroup([0n], { account: member3.account });
    return arisan;
  }

  it("creates a group with the creator as member 1", async () => {
    const arisan = await viem.deployContract("ArisanQuantum");
    await viem.assertions.emitWithArgs(
      arisan.write.createGroup([CONTRIBUTION, 3], { account: creator.account }),
      arisan,
      "GroupCreated",
      [0n, creator.account.address, CONTRIBUTION, 3],
    );
    const members = await arisan.read.getMembers([0n]);
    assert.deepEqual((members as string[]).map((m: string) => m.toLowerCase()), [creator.account.address.toLowerCase()]);
  });

  it("starts when the group fills and fixes payout order by join order", async () => {
    const arisan = await startedGroup();
    const group = (await arisan.read.groups([0n])) as unknown as readonly [string, bigint, number, number, number, number, boolean, boolean];
    assert.equal(group[6], true); // started
    assert.deepEqual(
      ((await arisan.read.getMembers([0n])) as string[]).map((m: string) => m.toLowerCase()),
      [creator, member2, member3].map((w) => w.account.address.toLowerCase()),
    );
    assert.equal(((await arisan.read.nextRecipient([0n])) as string).toLowerCase(), creator.account.address.toLowerCase());
  });

  it("credits the round 1 pot to member 1 and lets them withdraw", async () => {
    const arisan = await startedGroup();
    await arisan.write.contribute([0n], { account: creator.account, value: CONTRIBUTION });
    await arisan.write.contribute([0n], { account: member2.account, value: CONTRIBUTION });
    await viem.assertions.emitWithArgs(
      arisan.write.contribute([0n], { account: member3.account, value: CONTRIBUTION }),
      arisan,
      "PayoutCredited",
      [0n, 0, creator.account.address, CONTRIBUTION * 3n],
    );
    assert.equal(await arisan.read.pendingWithdrawal([creator.account.address]), CONTRIBUTION * 3n);
    assert.equal(((await arisan.read.nextRecipient([0n])) as string).toLowerCase(), member2.account.address.toLowerCase());
    await arisan.write.withdraw([], { account: creator.account });
    assert.equal(await arisan.read.pendingWithdrawal([creator.account.address]), 0n);
  });

  it("rotates the pot deterministically and finishes after the last round", async () => {
    const arisan = await startedGroup();
    const wallets = [creator, member2, member3];
    for (let round = 0; round < 3; round++) {
      for (const w of wallets) {
        await arisan.write.contribute([0n], { account: w.account, value: CONTRIBUTION });
      }
      assert.equal(await arisan.read.pendingWithdrawal([wallets[round].account.address]), CONTRIBUTION * 3n);
    }
    const group = (await arisan.read.groups([0n])) as unknown as readonly [string, bigint, number, number, number, number, boolean, boolean];
    assert.equal(group[7], true); // finished
    await viem.assertions.revertWithCustomError(
      arisan.write.contribute([0n], { account: creator.account, value: CONTRIBUTION }),
      arisan,
      "GroupFinished",
    );
  });

  it("rejects double contributions, wrong amounts and non-members", async () => {
    const arisan = await startedGroup();
    await arisan.write.contribute([0n], { account: creator.account, value: CONTRIBUTION });
    await viem.assertions.revertWithCustomError(
      arisan.write.contribute([0n], { account: creator.account, value: CONTRIBUTION }),
      arisan,
      "AlreadyContributed",
    );
    await viem.assertions.revertWithCustomError(
      arisan.write.contribute([0n], { account: member2.account, value: CONTRIBUTION - 1n }),
      arisan,
      "WrongAmount",
    );
    await viem.assertions.revertWithCustomError(
      arisan.write.contribute([0n], { account: outsider.account, value: CONTRIBUTION }),
      arisan,
      "NotMember",
    );
  });

  it("rejects joining twice and joining a started group", async () => {
    const arisan = await viem.deployContract("ArisanQuantum");
    await arisan.write.createGroup([CONTRIBUTION, 2], { account: creator.account });
    await viem.assertions.revertWithCustomError(
      arisan.write.joinGroup([0n], { account: creator.account }),
      arisan,
      "AlreadyMember",
    );
    await arisan.write.joinGroup([0n], { account: member2.account });
    await viem.assertions.revertWithCustomError(
      arisan.write.joinGroup([0n], { account: member3.account }),
      arisan,
      "GroupFull",
    );
  });
});
