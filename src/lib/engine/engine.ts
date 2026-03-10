import type { ElectionCandidate, Vote } from "@/model/schema";

// ---------------------------
// Types
// ---------------------------
export type Tally = {
	candidate_id: ElectionCandidate["candidate_id"];
	count: number;
};

export type ElectionRound = {
	tallies: Tally[];
	runoff?: boolean;
};

export type ElectionResult = {
	winners: ElectionCandidate["candidate_id"][];
	rounds: ElectionRound[];
};

// ---------------------------
// Voting Rule Interface
// ---------------------------
export interface VotingRule {
	computeResult(
		candidates: ElectionCandidate[],
		votes: Vote[],
		config: {
			numWinners: number;
		},
	): ElectionResult;
}

// ---------------------------
// Utilities
// ---------------------------

// Seeded RNG for reproducible tie-breaking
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
	votes: Vote[],
	config: {
		numWinners: number;
	},
): ElectionResult {
	return strategy.computeResult(candidates, votes, config);
}
