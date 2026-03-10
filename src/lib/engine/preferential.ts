import type { ElectionCandidate, OrdinalVote } from "@/model/schema";
import {
	type ElectionResult,
	type ElectionRound,
	seededRandom,
	type Tally,
	type VotingRule,
} from "./engine";

const DEFAULT_SEED = "default-seed";

function computeQuota(totalVotes: number, seats: number): number {
	return Math.floor(totalVotes / (seats + 1)) + 1;
}

function allocateVotes(
	candidates: Set<ElectionCandidate["candidate_id"]>,
	votes: OrdinalVote[],
): Map<ElectionCandidate["candidate_id"], OrdinalVote[]> {
	const allocation = new Map<
		ElectionCandidate["candidate_id"],
		OrdinalVote[]
	>();
	for (const c of candidates) allocation.set(c, []);

	for (const vote of votes) {
		while (
			vote.currentIndex < vote.candidate_ids.length &&
			!candidates.has(vote.candidate_ids[vote.currentIndex])
		) {
			vote.currentIndex++;
		}

		const candidate = vote.candidate_ids[vote.currentIndex];
		if (candidate !== undefined) {
			allocation.get(candidate)?.push(vote);
		}
	}

	return allocation;
}

function resolveCountingRound(
	candidates: Set<ElectionCandidate["candidate_id"]>,
	votes: OrdinalVote[],
	seats: number,
	rounds: ElectionRound[],
	confirmedWinners: ElectionCandidate["candidate_id"][] = [],
): ElectionCandidate["candidate_id"][] {
	if (confirmedWinners.length >= seats || candidates.size === 0)
		return confirmedWinners;

	const allocation = allocateVotes(candidates, votes);

	const tallies: Tally[] = Array.from(allocation.entries())
		.map(([candidate_id, votes]) => ({
			candidate_id,
			count: votes.length,
		}))
		.toSorted((a, b) => b.count - a.count);

	rounds.push({ tallies, runoff: false });

	const totalVotes = votes.length;
	const quota = computeQuota(totalVotes, seats);

	// 🔹 ELECTION PHASE WHEN QUOTA REACHED
	const winners = tallies.filter((t) => t.count >= quota);

	if (winners.length > 0) {
		const rng = seededRandom(DEFAULT_SEED);

		for (const winner of winners) {
			confirmedWinners.push(winner.candidate_id);

			const winnerVotes = allocation.get(winner.candidate_id)!;
			const surplusVote = winner.count - quota;

			if (surplusVote > 0) {
				const shuffledVote = [...winnerVotes].sort(() => rng() - 0.5);
				const transferVotes = shuffledVote.slice(0, surplusVote);

				for (const vote of transferVotes) {
					vote.currentIndex++;
				}
			}

			candidates.delete(winner.candidate_id);
		}

		return resolveCountingRound(
			candidates,
			votes,
			seats,
			rounds,
			confirmedWinners,
		);
	}

	// 🔹 ELIMINATION PHASE
	const lowestVoteCount = tallies[tallies.length - 1].count;
	const lowestRankedCandidates = tallies.filter(
		(t) => t.count === lowestVoteCount,
	);

	const candidateSet = lowestRankedCandidates
		.map((l) => l.candidate_id)
		.sort()
		.join(",");
	const consecutiveTie = rounds.slice(0, -1).some((r) => {
		if (!r.runoff) return false;
		const prevCandidateSet = r.tallies
			.filter((t) =>
				lowestRankedCandidates.some((l) => l.candidate_id === t.candidate_id),
			)
			.map((t) => t.candidate_id)
			.sort()
			.join(",");
		return prevCandidateSet === candidateSet;
	});

	let eliminated: ElectionCandidate["candidate_id"];

	if (lowestRankedCandidates.length > 1 && consecutiveTie) {
		// Secondary tiebreaker: deterministic seeded random
		const rng = seededRandom(DEFAULT_SEED);
		eliminated = lowestRankedCandidates
			.map((l) => l.candidate_id)
			.sort(() => rng() - 0.5)[0];
	} else if (lowestRankedCandidates.length > 1) {
		rounds[rounds.length - 1].runoff = true;
		return resolveCountingRound(
			new Set(lowestRankedCandidates.map((l) => l.candidate_id)),
			votes,
			1,
			rounds,
			confirmedWinners,
		);
	} else {
		eliminated = lowestRankedCandidates[0].candidate_id;
	}

	candidates.delete(eliminated);

	return resolveCountingRound(
		candidates,
		votes,
		seats,
		rounds,
		confirmedWinners,
	);
}

export const rankedChoice: VotingRule = {
	computeResult(
		candidates: ElectionCandidate[],
		votes: OrdinalVote[],
		config: { numWinners: number },
	): ElectionResult {
		const seats = config.numWinners ?? 1;
		const rounds: ElectionRound[] = [];

		const candidateSet = new Set(candidates.map((c) => c.candidate_id));

		const winners = resolveCountingRound(candidateSet, votes, seats, rounds);

		return { winners, rounds };
	},
};

export const irv = rankedChoice; //Instant-Runoff Voting
export const stv = rankedChoice; //Single Transferable Voting
