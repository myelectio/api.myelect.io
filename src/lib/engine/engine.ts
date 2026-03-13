import {
  BallotVote,
  ElectionCandidate,
  ElectionPosition,
  ElectionResult,
  ElectionRound,
  ElectionRoundTally,
  VotingMethod,
} from "@api.myelect.io/database";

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

// Tally maps directly to ElectionRoundTally, omitting DB-specific fields
export type Tally = Pick<ElectionRoundTally, "candidateId" | "count">;

// Round maps to ElectionRound, omitting DB-specific fields
export type Round = Pick<ElectionRound, "runoff"> & {
  tallies: Tally[];
  eliminated: ElectionCandidate["userId"][];
};

// Result maps to ElectionResult, omitting DB-specific fields
export type Result = {
  winners: ElectionCandidate["userId"][];
  rounds: Round[];
};

export type ContestedPosition = {
  id: ElectionPosition["id"];
  method: VotingMethod;
  candidates: { userId: ElectionCandidate["userId"] }[];
};

// ---------------------------
// Voting Rule Interface
// ---------------------------
export interface VotingRule {
  computeResult(
    candidates: ElectionCandidate[],
    votes: BallotVote[],
    config: {
      winnersCount: ElectionPosition["winnersCount"];
    },
  ): Result;
}

// ---------------------------
// Ballot Validation
// ---------------------------
export function validateBallots(
  positions: ContestedPosition[],
  votes: BallotVote[],
): void {
  for (const position of positions) {
    const positionVotes = votes.filter((v) => v.positionId === position.id);
    const candidateIds = new Set(position.candidates.map((c) => c.userId));

    // Validate all candidates exist in this position
    for (const vote of positionVotes) {
      if (!candidateIds.has(vote.candidateId)) {
        throw new VotingError(
          `Candidate ${vote.candidateId} does not belong to position ${position.id}`,
        );
      }
    }

    if (position.method === VotingMethod.PLURALITY) {
      // No duplicate candidates per position per ballot
      const ballotGroups = new Map<BallotVote["ballotId"], BallotVote[]>();
      for (const vote of positionVotes) {
        if (!ballotGroups.has(vote.ballotId))
          ballotGroups.set(vote.ballotId, []);
        ballotGroups.get(vote.ballotId)!.push(vote);
      }

      for (const [ballotId, ballotVotes] of ballotGroups) {
        if (ballotVotes.length !== 1) {
          throw new VotingError(
            `Ballot ${ballotId} position ${position.id} must have exactly one vote for plurality`,
          );
        }
        if (ballotVotes[0]!.preference !== 1) {
          throw new VotingError(
            `Ballot ${ballotId} position ${position.id} preference must be 1 for plurality`,
          );
        }
      }
    }

    if (position.method === VotingMethod.PREFERENTIAL) {
      // Preferences must be sequential starting from 1 with no gaps per ballot
      const ballotGroups = new Map<BallotVote["ballotId"], BallotVote[]>();
      for (const vote of positionVotes) {
        if (!ballotGroups.has(vote.ballotId))
          ballotGroups.set(vote.ballotId, []);
        ballotGroups.get(vote.ballotId)!.push(vote);
      }

      for (const [ballotId, ballotVotes] of ballotGroups) {
        const preferences = ballotVotes
          .map((v) => v.preference)
          .sort((a, b) => a - b);
        for (let i = 0; i < preferences.length; i++) {
          if (preferences[i] !== i + 1) {
            throw new VotingError(
              `Ballot ${ballotId} position ${position.id} has non-sequential preferences`,
            );
          }
        }
      }
    }
  }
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
    winnersCount: ElectionPosition["winnersCount"];
  },
): Result {
  if (candidates.length === 0) throw new VotingError("No candidates provided");
  if (config.winnersCount < 1)
    throw new VotingError("winnersCount must be at least 1");
  if (config.winnersCount > candidates.length)
    throw new VotingError("winnersCount exceeds candidate count");

  return strategy.computeResult(candidates, votes, config);
}
