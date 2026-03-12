import { describe, expect, test } from "vitest";
import type { BallotVote, ElectionCandidate } from "@/generated/prisma/client";
import { runElection, VotingError } from "./engine";
import { plurality } from "./plurality";
import { rankedChoice } from "./preferential";

// ---------------------------
// Mock Helpers
// ---------------------------

// For plurality, all votes are preference = 1
function makePluralityVotes(
  ballotVotes: { ballotId: number; candidateId: number }[],
  positionId = 1,
): BallotVote[] {
  return ballotVotes.map(({ ballotId, candidateId }) => ({
    ballotId,
    positionId,
    candidateId,
    preference: 1,
  }));
}

// For ranked choice, each ballot is an ordered array of candidateIds
function makeRankedVotes(
  ballots: { ballotId: number; candidateIds: number[] }[],
  positionId = 1,
): BallotVote[] {
  return ballots.flatMap(({ ballotId, candidateIds }) =>
    candidateIds.map((candidateId, i) => ({
      ballotId,
      positionId,
      candidateId,
      preference: i + 1,
    })),
  );
}

function makeCandidate(
  userId: number,
  overrides: Partial<ElectionCandidate> = {},
): ElectionCandidate {
  return {
    positionId: 1,
    userId,
    manifesto: "",
    ...overrides,
  };
}

// ---------------------------
// Shared Candidates
// ---------------------------
const alice = makeCandidate(1);
const bob = makeCandidate(2);
const charlie = makeCandidate(3);
const david = makeCandidate(4);
const candidates = [alice, bob, charlie, david];

// ---------------------------
// runElection
// ---------------------------
describe("runElection", () => {
  test("should throw if no candidates provided", () => {
    const votes = makePluralityVotes([{ ballotId: 1, candidateId: 1 }]);
    expect(() => runElection(plurality, [], votes, { numWinners: 1 })).toThrow(
      VotingError,
    );
  });

  test("should throw if numWinners is less than 1", () => {
    expect(() =>
      runElection(plurality, candidates, [], { numWinners: 0 }),
    ).toThrow(VotingError);
  });

  test("should throw if numWinners exceeds candidate count", () => {
    expect(() =>
      runElection(plurality, candidates, [], { numWinners: 5 }),
    ).toThrow(VotingError);
  });

  test("should return correct winner for plurality", () => {
    const votes = makePluralityVotes([
      { ballotId: 1, candidateId: 1 },
      { ballotId: 2, candidateId: 1 },
      { ballotId: 3, candidateId: 2 },
      { ballotId: 4, candidateId: 3 },
    ]);
    const result = runElection(plurality, candidates, votes, { numWinners: 1 });
    expect(result.winners).toEqual([1]);
  });

  test("should return correct winner for ranked choice", () => {
    const votes = makeRankedVotes([
      { ballotId: 1, candidateIds: [1, 2, 3] },
      { ballotId: 2, candidateIds: [1, 3, 2] },
      { ballotId: 3, candidateIds: [2, 1, 3] },
      { ballotId: 4, candidateIds: [3, 2, 1] },
      { ballotId: 5, candidateIds: [3, 1, 2] },
    ]);
    const result = runElection(rankedChoice, candidates, votes, {
      numWinners: 1,
    });
    expect(result.winners).toEqual([1]);
  });
});

// ---------------------------
// Plurality
// ---------------------------
describe("plurality", () => {
  test("should elect the candidate with the most votes", () => {
    const votes = makePluralityVotes([
      { ballotId: 1, candidateId: 1 },
      { ballotId: 2, candidateId: 1 },
      { ballotId: 3, candidateId: 2 },
      { ballotId: 4, candidateId: 3 },
    ]);
    const { winners } = plurality.computeResult(candidates, votes, {
      numWinners: 1,
    });
    expect(winners).toEqual([1]);
  });

  test("should handle multiple winners", () => {
    const votes = makePluralityVotes([
      { ballotId: 1, candidateId: 1 },
      { ballotId: 2, candidateId: 1 },
      { ballotId: 3, candidateId: 2 },
      { ballotId: 4, candidateId: 2 },
      { ballotId: 5, candidateId: 3 },
    ]);
    const { winners } = plurality.computeResult(candidates, votes, {
      numWinners: 2,
    });
    expect(winners.sort()).toEqual([1, 2]);
  });

  test("should handle ties by running a runoff", () => {
    const votes = makePluralityVotes([
      { ballotId: 1, candidateId: 1 },
      { ballotId: 2, candidateId: 2 },
    ]);
    const { winners, rounds } = plurality.computeResult(candidates, votes, {
      numWinners: 1,
    });
    expect(winners).toHaveLength(1);
    expect(rounds.length).toBeGreaterThanOrEqual(2);
    expect(rounds[0]!.runoff).toBe(true);
  });

  test("should handle three-way tie with 2 seats", () => {
    const votes = makePluralityVotes([
      { ballotId: 1, candidateId: 1 },
      { ballotId: 2, candidateId: 2 },
      { ballotId: 3, candidateId: 3 },
    ]);
    const { winners } = plurality.computeResult(candidates, votes, {
      numWinners: 2,
    });
    expect(winners).toHaveLength(2);
  });

  test("should return no winners if there are no votes", () => {
    const { winners } = plurality.computeResult(candidates, [], {
      numWinners: 1,
    });
    expect(winners).toHaveLength(0);
  });

  test("exhaustedBallots should always be 0 for plurality", () => {
    const votes = makePluralityVotes([
      { ballotId: 1, candidateId: 1 },
      { ballotId: 2, candidateId: 2 },
    ]);
    const { exhaustedBallots } = plurality.computeResult(candidates, votes, {
      numWinners: 1,
    });
    expect(exhaustedBallots).toBe(0);
  });
});

// ---------------------------
// Ranked Choice (IRV / STV)
// ---------------------------
describe("rankedChoice", () => {
  test("should elect a winner with majority in the first round", () => {
    const votes = makeRankedVotes([
      { ballotId: 1, candidateIds: [1, 2, 3] },
      { ballotId: 2, candidateIds: [1, 3, 2] },
      { ballotId: 3, candidateIds: [1, 2, 3] },
      { ballotId: 4, candidateIds: [2, 3, 1] },
      { ballotId: 5, candidateIds: [3, 1, 2] },
    ]);
    const { winners, rounds } = rankedChoice.computeResult(candidates, votes, {
      numWinners: 1,
    });
    expect(winners).toEqual([1]);
    expect(rounds).toHaveLength(1);
  });

  test("should transfer votes from eliminated candidates", () => {
    // Round 1: Alice: 2, Bob: 2, Charlie: 1 → Charlie eliminated
    // Round 2: Alice: 2, Bob: 3 (gets Charlie's vote) → Bob wins
    const votes = makeRankedVotes([
      { ballotId: 1, candidateIds: [1, 3, 2] },
      { ballotId: 2, candidateIds: [1, 3, 2] },
      { ballotId: 3, candidateIds: [2, 1, 3] },
      { ballotId: 4, candidateIds: [2, 1, 3] },
      { ballotId: 5, candidateIds: [3, 2, 1] },
    ]);
    const { winners } = rankedChoice.computeResult(candidates, votes, {
      numWinners: 1,
    });
    expect(winners).toEqual([2]);
  });

  test("should handle STV with multiple winners and surplus redistribution", () => {
    // Total: 19 votes, 3 seats, quota = floor(19/4) + 1 = 5
    // Round 1: Chocolate(3): 8 → elected, surplus 3 → transfer to Strawberry(4)
    // Round 2: Strawberry(4): 7 → elected, surplus 2 → next pref already elected
    // Eliminate Hamburger(5), then Pear(2), Orange(1) elected
    const stvCandidates = [
      makeCandidate(1, { manifesto: "Orange" }),
      makeCandidate(2, { manifesto: "Pear" }),
      makeCandidate(3, { manifesto: "Chocolate" }),
      makeCandidate(4, { manifesto: "Strawberry" }),
      makeCandidate(5, { manifesto: "Hamburger" }),
    ];
    const votes = makeRankedVotes([
      ...Array.from({ length: 4 }, (_, i) => ({
        ballotId: i + 1,
        candidateIds: [1, 2],
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        ballotId: i + 5,
        candidateIds: [2, 1],
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        ballotId: i + 7,
        candidateIds: [3, 4],
      })),
      ...Array.from({ length: 4 }, (_, i) => ({
        ballotId: i + 15,
        candidateIds: [4, 3],
      })),
      { ballotId: 19, candidateIds: [5] },
    ]);
    const { winners } = rankedChoice.computeResult(stvCandidates, votes, {
      numWinners: 3,
    });
    expect(winners.sort()).toEqual([1, 3, 4]);
  });

  test("should handle ballots that become exhausted", () => {
    // Charlie only votes for Charlie, ballot exhausts after Charlie is eliminated
    const votes = makeRankedVotes([
      { ballotId: 1, candidateIds: [1, 2] },
      { ballotId: 2, candidateIds: [1, 2] },
      { ballotId: 3, candidateIds: [2, 1] },
      { ballotId: 4, candidateIds: [3] }, // exhausts after Charlie eliminated
    ]);
    const { winners } = rankedChoice.computeResult(candidates, votes, {
      numWinners: 1,
    });
    expect(winners).toHaveLength(1);
  });

  test("rounds should record eliminated candidates", () => {
    const votes = makeRankedVotes([
      { ballotId: 1, candidateIds: [1, 2, 3] },
      { ballotId: 2, candidateIds: [1, 2, 3] },
      { ballotId: 3, candidateIds: [2, 1, 3] },
      { ballotId: 4, candidateIds: [3, 1, 2] },
    ]);
    const { rounds } = rankedChoice.computeResult(candidates, votes, {
      numWinners: 1,
    });
    const eliminatedPerRound = rounds.flatMap((r) => r.eliminated ?? []);
    expect(eliminatedPerRound.length).toBeGreaterThan(0);
  });

  test("should return no winners if there are no votes", () => {
    const { winners } = rankedChoice.computeResult(candidates, [], {
      numWinners: 1,
    });
    expect(winners).toHaveLength(0);
  });
});