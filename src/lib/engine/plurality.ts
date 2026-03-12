import type { BallotVote, ElectionCandidate } from "@/generated/prisma/client";
import {
  type ElectionResult,
  type ElectionRound,
  seededRandom,
  type Tally,
  type VotingRule,
} from "./engine";

const DEFAULT_SEED = "default-seed";

function allocateVotes(
  candidates: ElectionCandidate[],
  votes: BallotVote[],
): Tally[] {
  const tallies = new Map<ElectionCandidate["userId"], number>();
  for (const { userId } of candidates) tallies.set(userId, 0);

  for (const vote of votes.filter((v) => v.preference === 1)) {
    const id = vote.candidateId;
    if (!tallies.has(id)) continue;
    tallies.set(id, (tallies.get(id) ?? 0) + 1);
  }

  return Array.from(tallies, ([candidateId, count]) => ({
    candidateId,
    count,
  })).toSorted((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.candidateId - b.candidateId;
  });
}

function resolveCountingRound(
  candidates: ElectionCandidate[],
  votes: BallotVote[],
  seats: number,
  rounds: ElectionRound[],
): ElectionCandidate["userId"][] {
  const leaderboard = allocateVotes(candidates, votes);
  const threshold = leaderboard[seats - 1]?.count ?? 0;

  const confirmedWinners = leaderboard
    .slice(0, seats)
    .filter((t) => t.count > threshold)
    .map((t) => t.candidateId);

  const contestedCandidates = leaderboard.filter((t) => t.count === threshold);
  const openSeats = seats - confirmedWinners.length;
  const isTie = contestedCandidates.length > openSeats;

  rounds.push({ tallies: leaderboard, eliminated: [], runoff: isTie });

  if (!isTie) {
    return [
      ...confirmedWinners,
      ...contestedCandidates.slice(0, openSeats).map((t) => t.candidateId),
    ];
  }

  const candidateSet = contestedCandidates
    .map((t) => t.candidateId)
    .sort()
    .join(",");

  const prevRound = rounds.at(-2);
  const isConsecutiveTie =
    !!prevRound?.runoff &&
    prevRound.tallies
      .filter((t) =>
        contestedCandidates.some((tc) => tc.candidateId === t.candidateId),
      )
      .map((t) => t.candidateId)
      .sort()
      .join(",") === candidateSet;

  if (isConsecutiveTie) {
    const rng = seededRandom(DEFAULT_SEED);
    return [
      ...confirmedWinners,
      ...contestedCandidates
        .map((t) => t.candidateId)
        .sort(() => rng() - 0.5)
        .slice(0, openSeats),
    ];
  }

  const runoffCandidates = candidates.filter((c) =>
    contestedCandidates.some((t) => t.candidateId === c.userId),
  );
  const runoffVotes = votes.filter((v) =>
    runoffCandidates.some((c) => c.userId === v.candidateId),
  );

  return [
    ...confirmedWinners,
    ...resolveCountingRound(runoffCandidates, runoffVotes, openSeats, rounds),
  ];
}

export const plurality: VotingRule = {
  computeResult(
    candidates: ElectionCandidate[],
    votes: BallotVote[],
    config: { numWinners: number },
  ): ElectionResult {
    if (votes.length === 0) {
      return { winners: [], rounds: [], exhaustedBallots: 0 };
    }

    const seats = config.numWinners ?? 1;
    const rounds: ElectionRound[] = [];
    const winners = resolveCountingRound(candidates, votes, seats, rounds);

    return { winners, rounds, exhaustedBallots: 0 };
  },
};