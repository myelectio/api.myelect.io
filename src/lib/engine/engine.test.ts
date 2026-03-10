import { describe, expect, test } from "vitest";
import type { ElectionCandidate, Vote } from "@/model/schema";
import { runElection } from "./engine";
import { plurality } from "./plurality";
import { rankedChoice } from "./preferential";

// Mock Data
const candidates: ElectionCandidate[] = [
	{ candidate_id: 1, name: "Alice", statement: "I'm Alice." },
	{ candidate_id: 2, name: "Bob", statement: "I'm Bob." },
	{ candidate_id: 3, name: "Charlie", statement: "I'm Charlie." },
	{ candidate_id: 4, name: "David", statement: "I'm David." },
];

describe("runElection", () => {
	test("should return correct winners for plurality", () => {
		const votes: Vote[] = [
			{ vote_id: 1, voter_id: "a", candidate_id: 1 },
			{ vote_id: 2, voter_id: "b", candidate_id: 1 },
			{ vote_id: 3, voter_id: "c", candidate_id: 2 },
			{ vote_id: 4, voter_id: "d", candidate_id: 3 },
		];
		const result = runElection(plurality, candidates, votes, { numWinners: 1 });
		expect(result.winners).toEqual([1]);
	});

	test("should return correct winners for ranked choice", () => {
		const votes: Vote[] = [
			{ vote_id: 1, voter_id: "a", candidate_ids: [1, 2, 3], currentIndex: 0 },
			{ vote_id: 2, voter_id: "b", candidate_ids: [1, 3, 2], currentIndex: 0 },
			{ vote_id: 3, voter_id: "c", candidate_ids: [2, 1, 3], currentIndex: 0 },
			{ vote_id: 4, voter_id: "d", candidate_ids: [3, 2, 1], currentIndex: 0 },
			{ vote_id: 5, voter_id: "e", candidate_ids: [3, 1, 2], currentIndex: 0 },
		];
		const result = runElection(
			rankedChoice,
			candidates,
			votes.map((v) => ({ ...v })),
			{
				numWinners: 1,
			},
		);
		expect(result.winners).toEqual([1]);
	});
});

describe("plurality", () => {
	test("should elect the candidate with the most votes", () => {
		const votes: Vote[] = [
			{ vote_id: 1, voter_id: "a", candidate_id: 1 },
			{ vote_id: 2, voter_id: "b", candidate_id: 1 },
			{ vote_id: 3, voter_id: "c", candidate_id: 2 },
			{ vote_id: 4, voter_id: "d", candidate_id: 3 },
		];
		const { winners } = plurality.computeResult(candidates, votes, {
			numWinners: 1,
		});
		expect(winners).toEqual([1]);
	});

	test("should handle multiple winners", () => {
		const votes: Vote[] = [
			{ vote_id: 1, voter_id: "a", candidate_id: 1 },
			{ vote_id: 2, voter_id: "b", candidate_id: 1 },
			{ vote_id: 3, voter_id: "c", candidate_id: 2 },
			{ vote_id: 4, voter_id: "d", candidate_id: 2 },
			{ vote_id: 5, voter_id: "e", candidate_id: 3 },
		];
		const { winners } = plurality.computeResult(candidates, votes, {
			numWinners: 2,
		});
		expect(winners.sort()).toEqual([1, 2]);
	});

	test("should handle ties by running a runoff", () => {
		const votes: Vote[] = [
			{ vote_id: 1, voter_id: "a", candidate_id: 1 },
			{ vote_id: 2, voter_id: "b", candidate_id: 2 },
		];
		const { winners, rounds } = plurality.computeResult(candidates, votes, {
			numWinners: 1,
		});
		expect(winners).toHaveLength(1);
		expect(rounds).toHaveLength(2); // Initial round + runoff
		expect(rounds[0].runoff).toBe(true);
	});

	test("should return no winners if there are no votes", () => {
		const { winners } = plurality.computeResult(candidates, [], {
			numWinners: 1,
		});
		expect(winners).toHaveLength(0);
	});
});

describe("rankedChoice", () => {
	test("should elect a winner with a majority in the first round", () => {
		const votes: Vote[] = [
			{ vote_id: 1, voter_id: "a", candidate_ids: [1, 2, 3], currentIndex: 0 },
			{ vote_id: 2, voter_id: "b", candidate_ids: [1, 3, 2], currentIndex: 0 },
			{ vote_id: 3, voter_id: "c", candidate_ids: [1, 2, 3], currentIndex: 0 },
			{ vote_id: 4, voter_id: "d", candidate_ids: [2, 3, 1], currentIndex: 0 },
			{ vote_id: 5, voter_id: "e", candidate_ids: [3, 1, 2], currentIndex: 0 },
		];
		const { winners } = rankedChoice.computeResult(
			candidates,
			votes.map((v) => ({ ...v })),
			{
				numWinners: 1,
			},
		);
		expect(winners).toEqual([1]);
	});

	test("should transfer votes from eliminated candidates", () => {
		const votes: Vote[] = [
			{ vote_id: 1, voter_id: "a", candidate_ids: [1, 3, 2], currentIndex: 0 }, // Alice -> Charlie
			{ vote_id: 2, voter_id: "b", candidate_ids: [1, 3, 2], currentIndex: 0 }, // Alice -> Charlie
			{ vote_id: 3, voter_id: "c", candidate_ids: [2, 1, 3], currentIndex: 0 }, // Bob -> Alice
			{ vote_id: 4, voter_id: "d", candidate_ids: [2, 1, 3], currentIndex: 0 }, // Bob -> Alice
			{ vote_id: 5, voter_id: "e", candidate_ids: [3, 2, 1], currentIndex: 0 }, // Charlie -> Bob
		];
		// Round 1: Alice: 2, Bob: 2, Charlie: 1. Charlie eliminated.
		// Round 2: Alice: 2, Bob: 3 (gets Charlie's vote). Bob wins.
		const { winners } = rankedChoice.computeResult(
			candidates,
			votes.map((v) => ({ ...v })),
			{
				numWinners: 1,
			},
		);
		expect(winners).toEqual([2]);
	});

	test("should handle STV with multiple winners and surplus redistribution", () => {
		// Example from Wikipedia: https://en.wikipedia.org/wiki/Single_transferable_vote
		const stvCandidates: ElectionCandidate[] = [
			{ candidate_id: 1, name: "Orange", statement: "" },
			{ candidate_id: 2, name: "Pear", statement: "" },
			{ candidate_id: 3, name: "Chocolate", statement: "" },
			{ candidate_id: 4, name: "Strawberry", statement: "" },
			{ candidate_id: 5, name: "Hamburger", statement: "" },
		];
		const votes: Vote[] = [
			...Array(4).fill({
				voter_id: "",
				candidate_ids: [1, 2],
				currentIndex: 0,
			}), // Orange > Pear
			...Array(2).fill({
				voter_id: "",
				candidate_ids: [2, 1],
				currentIndex: 0,
			}), // Pear > Orange
			...Array(8).fill({
				voter_id: "",
				candidate_ids: [3, 4],
				currentIndex: 0,
			}), // Chocolate > Strawberry
			...Array(4).fill({
				voter_id: "",
				candidate_ids: [4, 3],
				currentIndex: 0,
			}), // Strawberry > Chocolate
			...Array(1).fill({ voter_id: "", candidate_ids: [5], currentIndex: 0 }), // Hamburger
		].map((v, i) => ({ ...v, vote_id: i + 1 })); // Add vote_id

		// Total votes: 19, Seats: 3, Quota: floor(19 / (3 + 1)) + 1 = 5
		// Round 1: Chocolate: 8, Strawberry: 4, Orange: 4, Pear: 2, Hamburger: 1
		// Chocolate is elected. Surplus = 8 - 5 = 3.
		// 3 of Chocolate's votes transfer to Strawberry.
		// Round 2: Strawberry: 4 + 3 = 7, Orange: 4, Pear: 2, Hamburger: 1
		// Strawberry is elected. Surplus = 7 - 5 = 2.
		// 2 of Strawberry's votes would transfer, but Chocolate is the 2nd pref, who is already elected.
		// So we can't transfer.
		// In our implementation, we don't transfer surplus from the 2nd winner if the next pref is already a winner.
		// So we eliminate the lowest candidate, Hamburger.
		// Round 3: Orange: 4, Pear: 2. Eliminate Pear.
		// Round 4: Orange is elected.
		// Winners: Chocolate, Strawberry, Orange
		const { winners } = rankedChoice.computeResult(
			stvCandidates,
			votes.map((v) => ({ ...v })),
			{
				numWinners: 3,
			},
		);
		expect(winners.sort()).toEqual([1, 3, 4]); // Orange, Chocolate, Strawberry
	});
});
