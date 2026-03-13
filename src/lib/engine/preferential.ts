import type { BallotVote, ElectionCandidate } from "@/generated/prisma/client";
import {
	type Result,
	type Round,
	seededRandom,
	type Tally,
	type VotingRule,
} from "./engine";

const DEFAULT_SEED = "default-seed";

// ---------------------------
// Types
// ---------------------------
type CandidateId = ElectionCandidate["userId"];

type ActiveBallot = {
	candidateIds: CandidateId[];
	currentIndex: number;
};

// ---------------------------
// Helpers
// ---------------------------
function computeQuota(totalVotes: number, seats: number): number {
	return Math.floor(totalVotes / (seats + 1)) + 1;
}

function buildActiveBallotsFromVotes(votes: BallotVote[]): ActiveBallot[] {
	const ballotMap = new Map<number, BallotVote[]>();
	for (const vote of votes) {
		const votesByBallotId = ballotMap.get(vote.ballotId) ?? [];
		if (!votesByBallotId.length) ballotMap.set(vote.ballotId, votesByBallotId);
		votesByBallotId.push(vote);
	}

	return Array.from(ballotMap.values()).map((ballotVotes) => ({
		candidateIds: ballotVotes
			.toSorted((a, b) => a.preference - b.preference)
			.map((v) => v.candidateId),
		currentIndex: 0,
	}));
}

function allocateVotes(
	candidates: Set<CandidateId>,
	ballots: ActiveBallot[],
): Map<CandidateId, ActiveBallot[]> {
	const allocation = new Map<CandidateId, ActiveBallot[]>();
	for (const c of candidates) allocation.set(c, []);

	for (const ballot of ballots) {
		while (ballot.currentIndex < ballot.candidateIds.length) {
			const current = ballot.candidateIds[ballot.currentIndex];
			if (current === undefined || candidates.has(current)) break;
			ballot.currentIndex++;
		}

		const candidate = ballot.candidateIds[ballot.currentIndex];
		if (candidate !== undefined) {
			allocation.get(candidate)?.push(ballot);
		}
	}

	return allocation;
}

// ---------------------------
// Core Round Resolver
// ---------------------------
function resolveCountingRound(
	candidates: Set<CandidateId>,
	ballots: ActiveBallot[],
	seats: number,
	rounds: Round[],
	confirmedWinners: CandidateId[] = [],
	exhaustedBallots: { count: number } = { count: 0 },
): CandidateId[] {
	if (confirmedWinners.length >= seats || candidates.size === 0)
		return confirmedWinners;

	// Elect all remaining if they fit exactly in remaining seats
	const remainingSeats = seats - confirmedWinners.length;
	if (candidates.size <= remainingSeats) {
		rounds.push({
			tallies: Array.from(candidates).map((c) => ({
				candidateId: c,
				count: 0,
			})),
			eliminated: [],
			runoff: false,
		});
		return [...confirmedWinners, ...Array.from(candidates)];
	}

	const allocation = allocateVotes(candidates, ballots);

	const tallies: Tally[] = Array.from(allocation.entries())
		.map(([candidateId, allocated]) => ({
			candidateId,
			count: allocated.length,
		}))
		.toSorted((a, b) => b.count - a.count);

	const totalVotes = tallies.reduce((sum, t) => sum + t.count, 0);
	const quota = computeQuota(totalVotes, seats);

	// ---------------------------
	// Election Phase
	// ---------------------------
	const newWinners = tallies.filter((t) => t.count >= quota);

	if (newWinners.length > 0) {
		rounds.push({ tallies, eliminated: [], runoff: false });

		const rng = seededRandom(DEFAULT_SEED);

		for (const winner of newWinners) {
			confirmedWinners.push(winner.candidateId);

			// biome-ignore lint/style/noNonNullAssertion: allocation always has a winner
			const winnerBallots = allocation.get(winner.candidateId)!;
			const surplus = winner.count - quota;

			if (surplus > 0) {
				const shuffled = [...winnerBallots].sort(() => rng() - 0.5);
				for (const ballot of shuffled.slice(0, surplus)) {
					ballot.currentIndex++;
				}
			}

			candidates.delete(winner.candidateId);
		}

		return resolveCountingRound(
			candidates,
			ballots,
			seats,
			rounds,
			confirmedWinners,
			exhaustedBallots,
		);
	}

	// ---------------------------
	// Elimination Phase
	// ---------------------------
	const lowestCount = tallies[tallies.length - 1]?.count ?? 0;
	const lowestCandidates = tallies.filter((t) => t.count === lowestCount);
	const isTie = lowestCandidates.length > 1;

	let eliminated: CandidateId;

	if (isTie) {
		const candidateSet = lowestCandidates
			.map((t) => t.candidateId)
			.sort()
			.join(",");

		const prevRound = rounds.at(-1);
		const isConsecutiveTie =
			!!prevRound?.runoff &&
			prevRound.tallies
				.filter((t) =>
					lowestCandidates.some((l) => l.candidateId === t.candidateId),
				)
				.map((t) => t.candidateId)
				.sort()
				.join(",") === candidateSet;

		if (isConsecutiveTie) {
			const rng = seededRandom(DEFAULT_SEED);
			// biome-ignore lint/style/noNonNullAssertion: lowestCandidates always has at least two candidates
			eliminated = lowestCandidates
				.map((t) => t.candidateId)
				.sort(() => rng() - 0.5)[0]!;

			rounds.push({ tallies, eliminated: [eliminated], runoff: false });
		} else {
			rounds.push({ tallies, eliminated: [], runoff: true });
			return resolveCountingRound(
				new Set(lowestCandidates.map((t) => t.candidateId)),
				ballots,
				confirmedWinners.length + 1,
				rounds,
				confirmedWinners,
				exhaustedBallots,
			);
		}
	} else {
		// biome-ignore lint/style/noNonNullAssertion: lowestCandidates always has at least two candidates
		eliminated = lowestCandidates[0]!.candidateId;
		rounds.push({ tallies, eliminated: [eliminated], runoff: false });
	}

	candidates.delete(eliminated);

	return resolveCountingRound(
		candidates,
		ballots,
		seats,
		rounds,
		confirmedWinners,
		exhaustedBallots,
	);
}

// ---------------------------
// Voting Rule
// ---------------------------
export const preferential: VotingRule = {
	computeResult(
		candidates: ElectionCandidate[],
		votes: BallotVote[],
		config: { numWinners: number },
	): Result {
		if (votes.length === 0) {
			return { winners: [], rounds: [], exhaustedBallots: 0 };
		}

		const seats = config.numWinners ?? 1;
		const rounds: Round[] = [];
		const exhaustedBallots = { count: 0 };

		const candidateSet = new Set(candidates.map((c) => c.userId));
		const ballots = buildActiveBallotsFromVotes(votes);

		const winners = resolveCountingRound(
			candidateSet,
			ballots,
			seats,
			rounds,
			[],
			exhaustedBallots,
		);

		return { winners, rounds, exhaustedBallots: exhaustedBallots.count };
	},
};

export const irv = preferential; // Instant-Runoff Voting (numWinners = 1)
export const stv = preferential; // Single Transferable Vote (numWinners > 1)
