import {
	type Election,
	ElectionStatus,
	type PrismaClient,
	type VotingMethod,
} from "@api.myelect.io/database-middleware";
import {
	NotificationService,
	type Resend,
} from "@api.myelect.io/notification-middleware";
import { runElection, VotingError, type VotingRule } from "../engine/engine";
import { plurality } from "../engine/plurality";
import { preferential } from "../engine/preferential";

// ---------------------------
// Status Helper
// ---------------------------
export function getElectionStatus(election: {
	status: string;
}): ElectionStatus {
	return election.status as ElectionStatus;
}

// ---------------------------
// Strategy Selection
// ---------------------------
function getVotingStrategy(method: VotingMethod) {
	const methodMap: Record<VotingMethod, VotingRule> = {
		PREFERENTIAL: preferential,
		PLURALITY: plurality,
	};

	const methodImpl = methodMap[method];
	if (!methodImpl) throw new VotingError(`Unknown voting method: ${method}`);
	return methodImpl;
}

// ---------------------------
// Election Start
// ---------------------------
async function startElections(
	prisma: PrismaClient,
	resend: Resend,
): Promise<void> {
	const now = new Date();

	try {
		const elections = await prisma.election.updateManyAndReturn({
			where: {
				status: ElectionStatus.PENDING,
				startedAt: { lte: now },
			},
			data: {
				status: ElectionStatus.ACTIVE,
				startedAt: now,
			},
		});

		const notificationService = new NotificationService(prisma, resend);
		await Promise.all(
			elections.map((e) => {
				console.log(`[scheduler] Election ${e.id} started`);
				return notificationService.notifyElectionStarted(
					e.id,
					e.title,
					e.clubId,
				);
			}),
		);
	} catch (error) {
		console.error(`[scheduler] Failed to start elections:`, error);
	}
}

// ---------------------------
// Election End
// ---------------------------
async function endElections(prisma: PrismaClient): Promise<void> {
	const now = new Date();

	try {
		const elections = await prisma.election.updateManyAndReturn({
			where: {
				status: ElectionStatus.ACTIVE,
				endedAt: { lte: now },
			},
			data: {
				status: ElectionStatus.ENDED,
				endedAt: now,
			},
		});

		elections.forEach((e) => {
			console.log(`[scheduler] Election ${e.id} started`);
		});
	} catch (error) {
		console.error(`[scheduler] Failed to end elections:`, error);
	}
}

// ---------------------------
// Result Computation
// ---------------------------
async function persistElectionResults(
	prisma: PrismaClient,
	positionId: number,
	result: Awaited<ReturnType<typeof runElection>>,
): Promise<void> {
	const existing = await prisma.electionResult.findUnique({
		where: { positionId },
	});

	if (existing) {
		console.warn(
			`[scheduler] Result for position ${positionId} already exists, skipping`,
		);
		return;
	}

	await prisma.electionResult.create({
		data: {
			positionId,
			winners: {
				create: result.winners.map((candidateId, i) => ({
					positionId,
					candidateId,
					rank: i + 1,
				})),
			},
			rounds: {
				create: result.rounds.map((round, i) => ({
					roundNumber: i + 1,
					runoff: round.runoff ?? false,
					tallies: {
						create: round.tallies.map((tally) => ({
							positionId,
							candidateId: tally.candidateId,
							count: tally.count,
						})),
					},
					eliminated: {
						create: round.eliminated.map((candidateId) => ({
							positionId,
							candidateId,
						})),
					},
				})),
			},
		},
	});

	console.log(`[scheduler] Results persisted for position ${positionId}`);
}

async function computeElectionResults(
	prisma: PrismaClient,
	resend: Resend,
	electionId: number,
): Promise<void> {
	const election = await prisma.election.findUnique({
		where: { id: electionId },
		include: {
			positions: {
				include: {
					candidates: true,
					ballotVotes: true,
				},
			},
		},
	});

	if (!election) {
		console.error(`[scheduler] Election ${electionId} not found`);
		return;
	}

	for (const position of election.positions) {
		try {
			const strategy = getVotingStrategy(position.method);
			const result = runElection(
				strategy,
				position.candidates,
				position.ballotVotes,
				{ winnersCount: position.winnersCount },
			);
			await persistElectionResults(prisma, position.id, result);
		} catch (err) {
			if (err instanceof VotingError) {
				console.error(
					`[scheduler] Voting error for position ${position.id}: ${err.message}`,
				);
			} else {
				console.error(
					`[scheduler] Unexpected error for position ${position.id}:`,
					err,
				);
			}
		}
	}

	await prisma.election.update({
		where: { id: electionId },
		data: { computedAt: new Date() },
	});

	// Notify once after all positions are processed, not per position
	const notificationService = new NotificationService(prisma, resend);
	await notificationService.notifyResultsAvailable(
		electionId,
		election.title,
		election.clubId,
	);
}

// ---------------------------
// Check Loop
// ---------------------------
async function checkElections(prisma: PrismaClient, resend: Resend) {
	await Promise.allSettled([
		startElections(prisma, resend),
		endElections(prisma),
	]);

	// Find ended elections that have no results persisted yet
	const toCompute = await prisma.election.findMany({
		where: {
			status: ElectionStatus.ENDED,
			computedAt: null,
		},
	});

	await Promise.allSettled(
		toCompute.map((e: Election) =>
			computeElectionResults(prisma, resend, e.id).catch((err) =>
				console.error(
					`[scheduler] Failed to compute results for election ${e.id}:`,
					err,
				),
			),
		),
	);
}

// ---------------------------
// Cloudflare Workers Handler
// ---------------------------
export async function scheduledHandler(prisma: PrismaClient, resend: Resend) {
	await checkElections(prisma, resend);
}
