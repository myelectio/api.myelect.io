import type { CategoricalVote, ElectionCandidate } from "@/model/schema";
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
	votes: CategoricalVote[],
): Tally[] {
	const tallies = new Map<ElectionCandidate["candidate_id"], number>();
	for (const { candidate_id } of candidates) tallies.set(candidate_id, 0);

	for (const vote of votes) {
		const id = vote.candidate_id;
		if (!tallies.has(id)) continue;
		tallies.set(id, (tallies.get(id) ?? 0) + 1);
	}

	return Array.from(tallies, ([candidate_id, count]) => ({
		candidate_id,
		count,
	})).toSorted((a, b) => {
		if (b.count !== a.count) return b.count - a.count;
		return a.candidate_id - b.candidate_id;
	});
}

function resolveCountingRound(
	candidates: ElectionCandidate[],
	votes: CategoricalVote[],
	seats: number,
	rounds: ElectionRound[],
): ElectionCandidate["candidate_id"][] {
	const leaderboard = allocateVotes(candidates, votes);
	const leadingCandidates = leaderboard.slice(0, seats);
	const threshold = leadingCandidates[leadingCandidates.length - 1]?.count ?? 0;

	const confirmedWinners = leadingCandidates
		.filter((t) => t.count > threshold)
		.map((t) => t.candidate_id);

	const contestedCandidates = leaderboard.filter((t) => t.count === threshold);
	const openSeats = seats - confirmedWinners.length;

	const tiebreakerCondition = contestedCandidates.length > openSeats;

	rounds.push({ tallies: leaderboard, runoff: tiebreakerCondition });

	if (!tiebreakerCondition) {
		return [
			...confirmedWinners,
			...contestedCandidates.slice(0, openSeats).map((t) => t.candidate_id),
		];
	}

	const candidateSet = contestedCandidates
		.map((t) => t.candidate_id)
		.sort()
		.join(",");

	const consecutiveTie = rounds.slice(0, -1).some((r) => {
		if (!r.runoff) return false;
		const prevCandidateSet = r.tallies
			.filter((t) =>
				contestedCandidates.some((tc) => tc.candidate_id === t.candidate_id),
			)
			.map((t) => t.candidate_id)
			.sort()
			.join(",");
		return prevCandidateSet === candidateSet;
	});

	if (consecutiveTie) {
		// Secondary tiebreaker: deterministic seeded random
		const rng = seededRandom(DEFAULT_SEED);
		return [
			...confirmedWinners,
			...contestedCandidates
				.map((t) => t.candidate_id)
				.sort(() => rng() - 0.5)
				.slice(0, openSeats),
		];
	}

	const runoffCandidates = candidates.filter((c) =>
		contestedCandidates.some((t) => t.candidate_id === c.candidate_id),
	);

	const runoffVotes = votes.filter((v) =>
		runoffCandidates.some((c) => c.candidate_id === v.candidate_id),
	);

	const runoffWinners = resolveCountingRound(
		runoffCandidates,
		runoffVotes,
		openSeats,
		rounds,
	);

	return [...confirmedWinners, ...runoffWinners];
}

export const plurality: VotingRule = {
	computeResult(
		candidates: ElectionCandidate[],
		votes: CategoricalVote[],
		config: { numWinners: number },
	): ElectionResult {
		if (votes.length === 0) {
			return { winners: [], rounds: [] };
		}
		const seats = config.numWinners ?? 1;
		const rounds: ElectionRound[] = [];

		const winners = resolveCountingRound(candidates, votes, seats, rounds);

		return { winners, rounds };
	},
};
