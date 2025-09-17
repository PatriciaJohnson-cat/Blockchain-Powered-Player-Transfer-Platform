import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_TRANSFER_FEE = 101;
const ERR_INVALID_TRANSFER_DURATION = 102;
const ERR_INVALID_BONUS_RATE = 103;
const ERR_INVALID_VOTING_THRESHOLD = 104;
const ERR_AGREEMENT_ALREADY_EXISTS = 105;
const ERR_AGREEMENT_NOT_FOUND = 106;
const ERR_INVALID_AGREEMENT_TYPE = 114;
const ERR_INVALID_INTEREST_RATE = 115;
const ERR_INVALID_GRACE_PERIOD = 116;
const ERR_INVALID_LOCATION = 117;
const ERR_INVALID_CURRENCY = 118;
const ERR_INVALID_MIN_FEE = 109;
const ERR_INVALID_MAX_FEE = 110;
const ERR_MAX_AGREEMENTS_EXCEEDED = 113;
const ERR_INVALID_UPDATE_PARAM = 112;
const ERR_AUTHORITY_NOT_VERIFIED = 108;

interface Agreement {
  player: string;
  fromClub: string;
  toClub: string;
  fee: number;
  duration: number;
  bonusRate: number;
  votingThreshold: number;
  timestamp: number;
  creator: string;
  agreementType: string;
  interestRate: number;
  gracePeriod: number;
  location: string;
  currency: string;
  status: string;
  minFee: number;
  maxFee: number;
}

interface AgreementUpdate {
  updateFee: number;
  updateDuration: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class TransferAgreementMock {
  state: {
    nextAgreementId: number;
    maxAgreements: number;
    creationFee: number;
    authorityContract: string | null;
    agreements: Map<number, Agreement>;
    agreementUpdates: Map<number, AgreementUpdate>;
    agreementsByPlayer: Map<string, number>;
  } = {
    nextAgreementId: 0,
    maxAgreements: 1000,
    creationFee: 1000,
    authorityContract: null,
    agreements: new Map(),
    agreementUpdates: new Map(),
    agreementsByPlayer: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextAgreementId: 0,
      maxAgreements: 1000,
      creationFee: 1000,
      authorityContract: null,
      agreements: new Map(),
      agreementUpdates: new Map(),
      agreementsByPlayer: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    this.authorities.add(contractPrincipal);
    return { ok: true, value: true };
  }

  setCreationFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.creationFee = newFee;
    return { ok: true, value: true };
  }

  createAgreement(
    player: string,
    fromClub: string,
    toClub: string,
    fee: number,
    duration: number,
    bonusRate: number,
    votingThreshold: number,
    agreementType: string,
    interestRate: number,
    gracePeriod: number,
    location: string,
    currency: string,
    minFee: number,
    maxFee: number
  ): Result<number> {
    if (this.state.nextAgreementId >= this.state.maxAgreements) return { ok: false, value: ERR_MAX_AGREEMENTS_EXCEEDED };
    if (fee <= 0) return { ok: false, value: ERR_INVALID_TRANSFER_FEE };
    if (duration <= 0) return { ok: false, value: ERR_INVALID_TRANSFER_DURATION };
    if (bonusRate > 100) return { ok: false, value: ERR_INVALID_BONUS_RATE };
    if (votingThreshold <= 0 || votingThreshold > 100) return { ok: false, value: ERR_INVALID_VOTING_THRESHOLD };
    if (!["permanent", "loan", "free"].includes(agreementType)) return { ok: false, value: ERR_INVALID_AGREEMENT_TYPE };
    if (interestRate > 20) return { ok: false, value: ERR_INVALID_INTEREST_RATE };
    if (gracePeriod > 30) return { ok: false, value: ERR_INVALID_GRACE_PERIOD };
    if (!location || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (!["STX", "USD", "BTC"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (minFee <= 0) return { ok: false, value: ERR_INVALID_MIN_FEE };
    if (maxFee <= 0) return { ok: false, value: ERR_INVALID_MAX_FEE };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    if (!this.isVerifiedAuthority(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.state.agreementsByPlayer.has(player)) return { ok: false, value: ERR_AGREEMENT_ALREADY_EXISTS };

    this.stxTransfers.push({ amount: this.state.creationFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextAgreementId;
    const agreement: Agreement = {
      player,
      fromClub,
      toClub,
      fee,
      duration,
      bonusRate,
      votingThreshold,
      timestamp: this.blockHeight,
      creator: this.caller,
      agreementType,
      interestRate,
      gracePeriod,
      location,
      currency,
      status: "pending",
      minFee,
      maxFee,
    };
    this.state.agreements.set(id, agreement);
    this.state.agreementsByPlayer.set(player, id);
    this.state.nextAgreementId++;
    return { ok: true, value: id };
  }

  getAgreement(id: number): Agreement | null {
    return this.state.agreements.get(id) || null;
  }

  updateAgreement(id: number, updateFee: number, updateDuration: number): Result<boolean> {
    const agreement = this.state.agreements.get(id);
    if (!agreement) return { ok: false, value: false };
    if (agreement.creator !== this.caller) return { ok: false, value: false };
    if (updateFee <= 0) return { ok: false, value: false };
    if (updateDuration <= 0) return { ok: false, value: false };

    const updated: Agreement = {
      ...agreement,
      fee: updateFee,
      duration: updateDuration,
      timestamp: this.blockHeight,
    };
    this.state.agreements.set(id, updated);
    this.state.agreementUpdates.set(id, {
      updateFee,
      updateDuration,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  signAgreement(id: number, signer: string): Result<boolean> {
    const agreement = this.state.agreements.get(id);
    if (!agreement) return { ok: false, value: false };
    if (agreement.status !== "pending") return { ok: false, value: false };
    if (![agreement.player, agreement.fromClub, agreement.toClub].includes(signer)) {
      return { ok: false, value: false };
    }
    agreement.status = "signed";
    this.state.agreements.set(id, agreement);
    return { ok: true, value: true };
  }

  completeTransfer(id: number): Result<boolean> {
    const agreement = this.state.agreements.get(id);
    if (!agreement) return { ok: false, value: false };
    if (agreement.status !== "signed") return { ok: false, value: false };
    agreement.status = "completed";
    this.state.agreements.set(id, agreement);
    return { ok: true, value: true };
  }

  getAgreementCount(): Result<number> {
    return { ok: true, value: this.state.nextAgreementId };
  }

  checkAgreementExistence(player: string): Result<boolean> {
    return { ok: true, value: this.state.agreementsByPlayer.has(player) };
  }
}

describe("TransferAgreement", () => {
  let contract: TransferAgreementMock;

  beforeEach(() => {
    contract = new TransferAgreementMock();
    contract.reset();
  });

  it("creates an agreement successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const agreement = contract.getAgreement(0);
    expect(agreement?.player).toBe("SPPLAYER");
    expect(agreement?.fromClub).toBe("SPFROMCLUB");
    expect(agreement?.toClub).toBe("SPTOCLUB");
    expect(agreement?.fee).toBe(5000);
    expect(agreement?.duration).toBe(365);
    expect(agreement?.bonusRate).toBe(10);
    expect(agreement?.votingThreshold).toBe(50);
    expect(agreement?.agreementType).toBe("permanent");
    expect(agreement?.interestRate).toBe(5);
    expect(agreement?.gracePeriod).toBe(14);
    expect(agreement?.location).toBe("Stadium A");
    expect(agreement?.currency).toBe("STX");
    expect(agreement?.minFee).toBe(1000);
    expect(agreement?.maxFee).toBe(10000);
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST2TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate player agreements", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    const result = contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB2",
      "SPTOCLUB2",
      6000,
      730,
      15,
      60,
      "loan",
      8,
      20,
      "Stadium B",
      "USD",
      2000,
      12000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AGREEMENT_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    const result = contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("parses agreement player with Clarity", () => {
    const cv = stringUtf8CV("SPPLAYER");
    expect(cv.value).toBe("SPPLAYER");
  });

  it("rejects agreement creation without authority contract", () => {
    contract.caller = "ST2TEST";
    const result = contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid fee", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      0,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TRANSFER_FEE);
  });

  it("rejects invalid agreement type", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "invalid",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AGREEMENT_TYPE);
  });

  it("updates an agreement successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    const result = contract.updateAgreement(0, 6000, 730);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const agreement = contract.getAgreement(0);
    expect(agreement?.fee).toBe(6000);
    expect(agreement?.duration).toBe(730);
    const update = contract.state.agreementUpdates.get(0);
    expect(update?.updateFee).toBe(6000);
    expect(update?.updateDuration).toBe(730);
    expect(update?.updater).toBe("ST2TEST");
  });

  it("rejects update for non-existent agreement", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.updateAgreement(99, 6000, 730);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-creator", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateAgreement(0, 6000, 730);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("signs an agreement successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    contract.caller = "SPPLAYER";
    const result = contract.signAgreement(0, "SPPLAYER");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const agreement = contract.getAgreement(0);
    expect(agreement?.status).toBe("signed");
  });

  it("rejects sign by unauthorized signer", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    const result = contract.signAgreement(0, "SPFAKE");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("completes a transfer successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    contract.caller = "SPPLAYER";
    contract.signAgreement(0, "SPPLAYER");
    const result = contract.completeTransfer(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const agreement = contract.getAgreement(0);
    expect(agreement?.status).toBe("completed");
  });

  it("rejects complete for non-signed agreement", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    const result = contract.completeTransfer(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets creation fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.setCreationFee(2000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.creationFee).toBe(2000);
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    expect(contract.stxTransfers).toEqual([{ amount: 2000, from: "ST2TEST", to: "ST2TEST" }]);
  });

  it("rejects creation fee change without authority contract", () => {
    contract.caller = "ST2TEST";
    const result = contract.setCreationFee(2000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct agreement count", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER1",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    contract.createAgreement(
      "SPPLAYER2",
      "SPFROMCLUB2",
      "SPTOCLUB2",
      6000,
      730,
      15,
      60,
      "loan",
      8,
      20,
      "Stadium B",
      "USD",
      2000,
      12000
    );
    const result = contract.getAgreementCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks agreement existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createAgreement(
      "SPPLAYER",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    const result = contract.checkAgreementExistence("SPPLAYER");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkAgreementExistence("SPFAKE");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses agreement parameters with Clarity types", () => {
    const player = stringUtf8CV("SPPLAYER");
    const fee = uintCV(5000);
    const duration = uintCV(365);
    expect(player.value).toBe("SPPLAYER");
    expect(fee.value).toEqual(BigInt(5000));
    expect(duration.value).toEqual(BigInt(365));
  });

  it("rejects agreement creation with max agreements exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.state.maxAgreements = 1;
    contract.createAgreement(
      "SPPLAYER1",
      "SPFROMCLUB",
      "SPTOCLUB",
      5000,
      365,
      10,
      50,
      "permanent",
      5,
      14,
      "Stadium A",
      "STX",
      1000,
      10000
    );
    const result = contract.createAgreement(
      "SPPLAYER2",
      "SPFROMCLUB2",
      "SPTOCLUB2",
      6000,
      730,
      15,
      60,
      "loan",
      8,
      20,
      "Stadium B",
      "USD",
      2000,
      12000
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_AGREEMENTS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    contract.caller = "ST2TEST";
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    contract.caller = "ST2TEST";
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});