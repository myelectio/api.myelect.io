import type {
	BallotVote,
	ElectionCandidate,
	ElectionPosition,
} from "@api.myelect.io/database-middleware";
import {
	type Result,
	type Round,
	seededRandom,
	type Tally,
	type VotingRule,
} from "./engine";

const DEFAULT_SEED = "default-seed";

function allocateVotes(
	candidates: ElectionCandidate[],
	votes: BallotVote[],
): Tally[] {
	const tallies = new Map<ElectionCandidate["userId"], Tally["count"]>();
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
	winnersCount: ElectionPosition["winnersCount"],
	rounds: Round[],
): ElectionCandidate["userId"][] {
	const leaderboard = allocateVotes(candidates, votes);
	const threshold = leaderboard[winnersCount - 1]?.count ?? 0;

	const confirmedWinners = leaderboard
		.slice(0, winnersCount)
		.filter((t) => t.count > threshold)
		.map((t) => t.candidateId);

	const contestedCandidates = leaderboard.filter((t) => t.count === threshold);
	const openSeats = winnersCount - confirmedWinners.length;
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
		config: { winnersCount: ElectionPosition["winnersCount"] },
	): Result {
		if (votes.length === 0) {
			return { winners: [], rounds: [] };
		}

		const winnersCount = config.winnersCount ?? 1;
		const rounds: Round[] = [];
		const winners = resolveCountingRound(
			candidates,
			votes,
			winnersCount,
			rounds,
		);

		return { winners, rounds };
	},
};
