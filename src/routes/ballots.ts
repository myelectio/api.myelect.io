import type { Context } from "hono";
import * as z from "zod";
import { ElectionStatus } from "@api.myelect.io/database";
import type { ContestedPosition } from "@/lib/engine/engine";
import { getElectionStatus } from "@/lib/scheduler/scheduler";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";
import { VotingMethod } from "@api.myelect.io/database";

// ---------------------------
// Election Function Helpers
// ---------------------------
function parseElectionId(c: Context): number | null {
  const param = c.req.param("electionId");
  if (!param) return null;
  const id = parseInt(param, 10);
  return isNaN(id) ? null : id;
}

// ---------------------------
// Ballot Schemas
// ---------------------------
export const ValidationModeSchema = z.enum(["DRAFT", "COMPLETE"]);
export type ValidationMode = z.infer<typeof ValidationModeSchema>;

export const BallotVoteSchema = z.object({
  positionId: z.number().int().positive(),
  candidateId: z.number().int().positive(),
  preference: z.number().int().min(1),
});

export const BallotUpdateSchema = z.object({
  votes: z.array(BallotVoteSchema).min(1),
});

export type VoteInput = z.infer<typeof BallotVoteSchema>;

// ---------------------------
// Validation Helpers
// ---------------------------
function validateVotesForPosition(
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
    if (positionVotes.length !== 1) {
      return `Position ${position.id} must have exactly one vote for plurality`;
    }
    if (positionVotes[0]!.preference !== 1) {
      return `Position ${position.id} preference must be 1 for plurality`;
    }
  }

  if (position.method === VotingMethod.PREFERENTIAL) {
    const preferences = positionVotes
      .map((v) => v.preference)
      .sort((a, b) => a - b);
    for (let i = 0; i < preferences.length; i++) {
      if (preferences[i] !== i + 1) {
        return `Position ${position.id} preferences must be sequential starting from 1`;
      }
    }
  }

  return null;
}

function validateVotes(
  positions: ContestedPosition[],
  votes: VoteInput[],
  mode: ValidationMode,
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

// ---------------------------
// Route Handlers
// ---------------------------

/**
 * GET /elections/:electionId/ballots
 * Returns the authenticated user's ballot with all votes.
 * Votes ordered by positionId and preference for consistent display.
 */
export async function getBallot(c: Context<AuthEnv & PrismaEnv>) {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseElectionId(c);
  if (!electionId) return c.json({ error: "Invalid election ID" }, 400);


  const ballot = await prisma.ballot.findFirst({
    where: { electionId, voterId: user.id },
    include: {
      votes: {
        orderBy: [{ positionId: "asc" }, { preference: "asc" }],
      },
    },
  });

  if (!ballot) return c.notFound();
  return c.json(ballot);
}

/**
 * POST /elections/:electionId/ballots
 * Creates an empty draft ballot for the authenticated user.
 * User must be a club member to vote.
 * Only one ballot allowed per voter per election.
 * Blocked if election is not ACTIVE.
 */
export async function createBallot(c: Context<AuthEnv & PrismaEnv>) {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseElectionId(c);
  if (!electionId) return c.json({ error: "Invalid election ID" }, 400);


  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: {
      positions: true,
      club: {
        include: {
          memberships: { where: { studentId: user.id } },
        },
      },
    },
  });
  if (!election) return c.notFound();

  if (election.club.memberships.length === 0) {
    return c.json({ error: "You are not a member of this club" }, 403);
  }

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.ACTIVE) {
    return c.json({ error: "Election is not active" }, 400);
  }

  const existing = await prisma.ballot.findFirst({
    where: { electionId, voterId: user.id },
  });
  if (existing) {
    return c.json({ error: "Ballot already exists" }, 409);
  }

  try {
    const ballot = await prisma.ballot.create({
      data: { electionId, voterId: user.id },
      include: { votes: true },
    });
    return c.json(ballot, 201);
  } catch {
    return c.json({ error: "Failed to create ballot" }, 400);
  }
}

/**
 * PUT /elections/:electionId/ballots
 * Updates votes on a draft ballot using DRAFT validation mode.
 * Only positions included in the request are validated and replaced.
 * Body: { votes: VoteInput[] }
 * Blocked if ballot is already submitted or election is not ACTIVE.
 */
export async function updateBallot(c: Context<AuthEnv & PrismaEnv>) {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseElectionId(c);
  if (!electionId) return c.json({ error: "Invalid election ID" }, 400);


  const body = await c.req.json();
  const parsed = BallotUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: z.treeifyError(parsed.error) }, 400);
  }

  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: { positions: { include: { candidates: true } } },
  });
  if (!election) return c.notFound();

  if (getElectionStatus(election) !== ElectionStatus.ACTIVE) {
    return c.json({ error: "Election is not active" }, 400);
  }

  const ballot = await prisma.ballot.findFirst({
    where: { electionId, voterId: user.id },
  });
  if (!ballot) return c.notFound();

  if (ballot.submittedAt) {
    return c.json({ error: "Ballot has already been submitted" }, 400);
  }

  const errors = validateVotes(election.positions, parsed.data.votes, "DRAFT");
  if (errors.length > 0) {
    return c.json({ error: "Invalid votes", details: errors }, 400);
  }

  try {
    const updatedPositionIds = [
      ...new Set<number>(parsed.data.votes.map((v) => v.positionId)),
    ];
    const updated = await prisma.$transaction([
      prisma.ballotVote.deleteMany({
        where: {
          ballotId: ballot.id,
          positionId: { in: updatedPositionIds },
        },
      }),
      prisma.ballotVote.createMany({
        data: parsed.data.votes.map((v) => ({
          ballotId: ballot.id,
          positionId: v.positionId,
          candidateId: v.candidateId,
          preference: v.preference,
        })),
      }),
    ]);
    return c.json({ deleted: updated[0].count, created: updated[1].count });
  } catch {
    return c.json({ error: "Failed to update ballot" }, 400);
  }
}

/**
 * POST /elections/:electionId/ballots/submit
 * Submits and locks the authenticated user's ballot.
 * COMPLETE validation — all positions must have valid votes.
 * Once submitted the ballot cannot be modified.
 * Blocked if ballot is already submitted, empty, or election is not ACTIVE.
 */
export async function submitBallot(c: Context<AuthEnv & PrismaEnv>) {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseElectionId(c);
  if (!electionId) return c.json({ error: "Invalid election ID" }, 400);


  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: { positions: { include: { candidates: true } } },
  });
  if (!election) return c.notFound();

  if (getElectionStatus(election) !== ElectionStatus.ACTIVE) {
    return c.json({ error: "Election is not active" }, 400);
  }

  const ballot = await prisma.ballot.findFirst({
    where: { electionId, voterId: user.id },
    include: {
      votes: { orderBy: [{ positionId: "asc" }, { preference: "asc" }] },
    },
  });
  if (!ballot) return c.notFound();

  if (ballot.submittedAt) {
    return c.json({ error: "Ballot has already been submitted" }, 400);
  }

  if (ballot.votes.length === 0) {
    return c.json({ error: "Cannot submit an empty ballot" }, 400);
  }

  const errors = validateVotes(election.positions, ballot.votes, "COMPLETE");
  if (errors.length > 0) {
    return c.json({ error: "Invalid ballot", details: errors }, 400);
  }

  try {
    const updated = await prisma.ballot.update({
      where: { id: ballot.id },
      data: { submittedAt: new Date() },
      include: { votes: true },
    });
    return c.json(updated);
  } catch {
    return c.json({ error: "Failed to submit ballot" }, 400);
  }
}