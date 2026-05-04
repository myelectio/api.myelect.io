import { VotingMethod } from "@api.myelect.io/database-middleware";
import type { ContestedPosition } from "../schemas";

export type VoteInput = {
	positionId: number;
	candidateId: number;
	preference: number;
};

export function validateVotesForPosition(
	position: ContestedPosition,
	votes: VoteInput[],
): string | null {
	const positionVotes = votes.filter((v) => v.positionId === position.id);
	const candidateIds = new Set(position.candidates.map((c) => c.userId));

	if (positionVotes.length === 0) {
		return `Position ${position.id} has no votes`;
	}

	for (const vote of positionVotes) {
		if (!candidateIds.has(vote.candidateId)) {
			return `Candidate ${vote.candidateId} does not belong to position ${position.id}`;
		}
	}

	const uniqueCandidates = new Set(positionVotes.map((v) => v.candidateId));
	if (uniqueCandidates.size !== positionVotes.length) {
		return `Position ${position.id} has duplicate candidates`;
	}

	if (position.method === VotingMethod.PLURALITY) {
		if (!positionVotes[0] || positionVotes[1]) {
			return `Position ${position.id} must have exactly one vote for plurality`;
		}
		if (positionVotes[0].preference !== 1) {
			return `Position ${position.id} preference must be 1 for plurality`;
		}
	}

	if (position.method === VotingMethod.PREFERENTIAL) {
		const preferences = positionVotes.map((v) => v.preference).sort();
		for (let i = 0; i < preferences.length; i++) {
			if (preferences[i] !== i + 1) {
				return `Position ${position.id} preferences must be sequential starting from 1`;
			}
		}
	}

	return null;
}

export function validateVotes(
	positions: ContestedPosition[],
	votes: VoteInput[],
	mode: "DRAFT" | "COMPLETE",
): string[] {
	const errors: string[] = [];
	for (const position of positions) {
		const hasVotes = votes.some((v) => v.positionId === position.id);
		if (mode === "DRAFT" && !hasVotes) continue;
		const error = validateVotesForPosition(position, votes);
		if (error) errors.push(error);
	}
	return errors;
}
