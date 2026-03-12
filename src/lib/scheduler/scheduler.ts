import { PrismaClient } from "@/generated/prisma/client";
import { runElection, VotingError } from "../engine/engine";
import { plurality } from "../engine/plurality";
import { preferential } from "../engine/preferential";

// ---------------------------
// Status Helper
// ---------------------------
export type ElectionStatus = "pending" | "active" | "ended";

export function getElectionStatus(election: {
  status: string;
}): ElectionStatus {
  return election.status as ElectionStatus;
}

// ---------------------------
// Strategy Selection
// ---------------------------
function getVotingStrategy(votingType: string) {
  switch (votingType) {
    case "ranked_choice": return preferential;
    case "plurality": return plurality;
    default: throw new VotingError(`Unknown voting type: ${votingType}`);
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
      exhaustedBallots: result.exhaustedBallots,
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
      const strategy = getVotingStrategy(position.votingType);
      const result = runElection(
        strategy,
        position.candidates,
        position.ballotVotes,
        { numWinners: position.winnersCount },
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
}

// ---------------------------
// Check Loop
// ---------------------------
async function checkElections(prisma: PrismaClient): Promise<void> {
  // Find ended elections that have no results persisted yet
  const unprocessed = await prisma.election.findMany({
    where: {
      status: "ended",
      positions: {
        every: {
          result: null,
        },
      },
    },
  });

  await Promise.allSettled(
    unprocessed.map((e) =>
      computeElectionResults(prisma, e.id).catch((err) =>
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
export async function scheduledHandler(prisma: PrismaClient): Promise<void> {
  await checkElections(prisma);
}