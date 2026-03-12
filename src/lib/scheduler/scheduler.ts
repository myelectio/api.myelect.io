import { PrismaClient } from "@/generated/prisma/client";
import { runElection, VotingError } from "../engine/engine";
import { plurality } from "../engine/plurality"; 
import { preferential } from "../engine/preferential"; 

const CHECK_INTERVAL_MS = 30 * 1000;

// ---------------------------
// Status Helper
// ---------------------------
export type ElectionStatus = "pending" | "active" | "ended";

export function getElectionStatus(election: {
  startedAt: Date | null;
  endedAt: Date | null;
}): ElectionStatus {
  if (!election.startedAt) return "pending";
  if (!election.endedAt) return "active";
  return "ended";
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
// Election Transitions
// ---------------------------
async function startElection(prisma: PrismaClient, electionId: number) {
  await prisma.election.update({
    where: { id: electionId },
    data: { startedAt: new Date() },
  });
  console.log(`[scheduler] Election ${electionId} started`);
  // TODO: notify voters
}

async function endElection(prisma: PrismaClient, electionId: number) {
  await prisma.election.update({
    where: { id: electionId },
    data: { endedAt: new Date() },
  });
  console.log(`[scheduler] Election ${electionId} ended`);
  await computeElectionResults(prisma, electionId);
}

// ---------------------------
// Result Computation
// ---------------------------
async function computeElectionResults(
  prisma: PrismaClient,
  electionId: number,
) {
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
      console.log(
        `[scheduler] Position ${position.id} winners: ${result.winners}`,
      );
      // TODO: persist result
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
async function checkElections(prisma: PrismaClient) {
  if (checkElections.running) {
    console.warn("[scheduler] Previous check still running, skipping");
    return;
  }
  checkElections.running = true;

  try {
    const now = new Date();

    const [toStart, toEnd] = await Promise.all([
      prisma.election.findMany({
        where: {
          startedAt: null,
          scheduledStartAt: { lte: now },
        },
      }),
      prisma.election.findMany({
        where: {
          startedAt: { not: null },
          endedAt: null,
          scheduledEndAt: { lte: now },
        },
      }),
    ]);

    await Promise.allSettled([
      ...toStart.map((e) =>
        startElection(prisma, e.id).catch((err) =>
          console.error(`[scheduler] Failed to start election ${e.id}:`, err),
        ),
      ),
      ...toEnd.map((e) =>
        endElection(prisma, e.id).catch((err) =>
          console.error(`[scheduler] Failed to end election ${e.id}:`, err),
        ),
      ),
    ]);
  } finally {
    checkElections.running = false;
  }
}

checkElections.running = false;

// ---------------------------
// Lifecycle
// ---------------------------
export function startScheduler(prisma: PrismaClient): () => void {
  console.log("[scheduler] Started");
  const interval = setInterval(() => checkElections(prisma), CHECK_INTERVAL_MS);

  return () => {
    clearInterval(interval);
    console.log("[scheduler] Stopped");
  };
}

// ---------------------------
// Cloudflare Workers Handler
// ---------------------------
export async function scheduledHandler(prisma: PrismaClient): Promise<void> {
  await checkElections(prisma);
}