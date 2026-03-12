import { BallotVote, ElectionCandidate } from "@/generated/prisma/client";

// ---------------------------
// Errors
// ---------------------------
export class VotingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VotingError";
  }
}

// ---------------------------
// Types
// ---------------------------
export type Tally = {
  candidateId: ElectionCandidate["userId"];
  count: number;
};

export type ElectionRound = {
  tallies: Tally[];
  eliminated?: ElectionCandidate["userId"][];
  runoff?: boolean;
};

export type ElectionResult = {
  winners: ElectionCandidate["userId"][];
  rounds: ElectionRound[];
  exhaustedBallots: number;
};

// ---------------------------
// Voting Rule Interface
// ---------------------------
export interface VotingRule {
  computeResult(
    candidates: ElectionCandidate[],
    votes: BallotVote[],
    config: {
      numWinners: number;
    },
  ): ElectionResult;
}

// ---------------------------
// Utilities
// ---------------------------
export function seededRandom(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(31, h) + seed.charCodeAt(i);
  }
  return () => {
    h = Math.imul(48271, h) % 0x7fffffff;
    return h / 0x7fffffff;
  };
}

// ---------------------------
// Core Runner
// ---------------------------
export function runElection(
  strategy: VotingRule,
  candidates: ElectionCandidate[],
  votes: BallotVote[],
  config: {
    numWinners: number;
  },
): ElectionResult {
  if (candidates.length === 0) throw new VotingError("No candidates provided");
  if (config.numWinners < 1) throw new VotingError("numWinners must be at least 1");
  if (config.numWinners > candidates.length) throw new VotingError("numWinners exceeds candidate count");

  return strategy.computeResult(candidates, votes, config);
}