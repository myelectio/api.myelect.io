import * as z from "zod";
import { ElectionStatus, VotingMethod } from "@api.myelect.io/database";
import { Hono } from "hono";
import { getElectionStatus } from "@/lib/scheduler/scheduler";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";
import {
  getBallot,
  createBallot,
  updateBallot,
  submitBallot,
} from "@/routes/ballots";

const electionsApp = new Hono<AuthEnv & PrismaEnv>();

// ---------------------------
// Election Schemas
// ---------------------------

export const ElectionCreateSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  clubId: z.number().int().positive(),
});

export const ElectionUpdateSchema = z
  .object({
    title: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
  })
  .refine(
    (data) => data.title !== undefined || data.description !== undefined,
    { message: "At least one of title or description must be provided" },
  );

// ---------------------------
// Position Schemas
// ---------------------------

export const ElectionPositionCreateSchema = z.object({
  title: z.string().min(1),
  winnersCount: z.number().int().min(1).default(1),
  method: z.enum(VotingMethod).default(VotingMethod.PLURALITY),
});

export const ElectionPositionUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  winnersCount: z.number().int().min(1).optional(),
  method: z.nativeEnum(VotingMethod).optional(),
}).refine(
  (data) =>
    data.title !== undefined ||
    data.winnersCount !== undefined ||
    data.method !== undefined,
  { message: "At least one field must be provided" },
);

// ---------------------------
// Candidate Schemas
// ---------------------------

export const ElectionCandidateCreateSchema = z.object({
  userId: z.number().int().positive(),
  manifesto: z.string().min(1),
});

export const ElectionCandidateUpdateSchema = z.object({
  manifesto: z.string().min(1),
});

// ---------------------------
// Elections CRUD
// ---------------------------

/**
 * GET /elections
 * Returns all elections for clubs the authenticated user is a member of.
 */
electionsApp.get("/", async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");

  const elections = await prisma.election.findMany({
    where: {
      club: {
        memberships: {
          some: { studentId: user.id },
        },
      },
    },
  });

  return c.json(elections);
});

/**
 * POST /elections
 * Creates a new election in PENDING state.
 * Body: { title: string, description: string, clubId: number }
 */
electionsApp.post("/", async (c) => {
  const prisma = c.get("prisma");
  const body = await c.req.json();
  const parsed = ElectionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: z.treeifyError(parsed.error) }, 400);
  }

  try {
    const election = await prisma.election.create({
      data: parsed.data,
    });
    return c.json(election, 201);
  } catch {
    return c.json({ error: "Failed to create election" }, 400);
  }
});

/**
 * GET /elections/:electionId
 * Returns a single election with its derived status field.
 */
electionsApp.get("/:electionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  return c.json({
    ...election,
    status: getElectionStatus(election),
  });
});

/**
 * PUT /elections/:electionId
 * Updates title or description of a PENDING election.
 * Body: { title?: string, description?: string }
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.put("/:electionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();
  const parsed = ElectionUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: z.treeifyError(parsed.error) }, 400);
  }

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.PENDING) {
    return c.json(
      { error: "Election has already started and cannot be edited" },
      400,
    );
  }

  try {
    const updated = await prisma.election.update({
      where: { id: electionId },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.description !== undefined && {
          description: parsed.data.description,
        }),
      },
    });
    return c.json(updated);
  } catch {
    return c.json({ error: "Failed to update election" }, 400);
  }
});

/**
 * DELETE /elections/:electionId
 * Deletes a PENDING election.
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.delete("/:electionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.PENDING) {
    return c.json({ error: "Cannot delete an active or ended election" }, 400);
  }

  try {
    await prisma.election.delete({ where: { id: electionId } });
    return c.json({ message: "Election deleted" });
  } catch {
    return c.json({ error: "Failed to delete election" }, 400);
  }
});

// ---------------------------
// State Transitions
// ---------------------------

/**
 * POST /elections/:electionId/start
 * Transitions election from PENDING → ACTIVE.
 * Sets startedAt timestamp as audit record.
 * Blocked if election is already ACTIVE or ENDED.
 */
electionsApp.post("/:electionId/start", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.PENDING) {
    return c.json({ error: "Election has already started" }, 400);
  }

  try {
    const updated = await prisma.election.update({
      where: { id: electionId },
      data: {
        status: ElectionStatus.ACTIVE,
        startedAt: new Date(),
      },
    });
    return c.json(updated);
  } catch {
    return c.json({ error: "Failed to start election" }, 400);
  }
});

/**
 * POST /elections/:electionId/end
 * Transitions election from ACTIVE → ENDED.
 * Sets endedAt timestamp as audit record.
 * Triggers result computation via scheduler on next cron cycle.
 * Blocked if election is PENDING or already ENDED.
 */
electionsApp.post("/:electionId/end", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status === ElectionStatus.PENDING) {
    return c.json({ error: "Election has not started yet" }, 400);
  }
  if (status === ElectionStatus.ENDED) {
    return c.json({ error: "Election has already ended" }, 400);
  }

  try {
    const updated = await prisma.election.update({
      where: { id: electionId },
      data: {
        status: ElectionStatus.ENDED,
        endedAt: new Date(),
      },
    });
    return c.json(updated);
  } catch {
    return c.json({ error: "Failed to end election" }, 400);
  }
});

// ---------------------------
// Positions
// ---------------------------

/**
 * GET /elections/:electionId/positions
 * Returns all positions for an election with their candidates.
 */
electionsApp.get("/:electionId/positions", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: {
      positions: {
        include: { candidates: true },
      },
    },
  });
  if (!election) return c.notFound();

  return c.json(election.positions);
});

/**
 * POST /elections/:electionId/positions
 * Creates a new position for a PENDING election.
 * Body: { title: string, winnersCount?: number, method?: VotingMethod }
 * Defaults: winnersCount = 1, method = PLURALITY
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.post("/:electionId/positions", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();
  const parsed = ElectionPositionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: z.treeifyError(parsed.error) }, 400);
  }

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.PENDING) {
    return c.json(
      { error: "Cannot add positions to an active or ended election" },
      400,
    );
  }

  try {
    const position = await prisma.electionPosition.create({
      data: { electionId, ...parsed.data },
    });
    return c.json(position, 201);
  } catch {
    return c.json({ error: "Failed to create position" }, 400);
  }
});

/**
 * PUT /elections/:electionId/positions/:positionId
 * Updates title, winnersCount, or method of a position.
 * Body: { title?: string, winnersCount?: number, method?: VotingMethod }
 * At least one field must be provided.
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.put("/:electionId/positions/:positionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const positionId = parseInt(c.req.param("positionId"), 10);

  const body = await c.req.json();
  const parsed = ElectionPositionUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: z.treeifyError(parsed.error) }, 400);
  }

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.PENDING) {
    return c.json(
      { error: "Cannot update positions of an active or ended election" },
      400,
    );
  }

  const position = await prisma.electionPosition.findFirst({
    where: { id: positionId, electionId },
  });
  if (!position) return c.notFound();

  try {
    const updated = await prisma.electionPosition.update({
      where: { id: positionId },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.winnersCount !== undefined && { winnersCount: parsed.data.winnersCount }),
        ...(parsed.data.method !== undefined && { method: parsed.data.method }),
      },
    });
    return c.json(updated);
  } catch {
    return c.json({ error: "Failed to update position" }, 400);
  }
});

/**
 * DELETE /elections/:electionId/positions/:positionId
 * Deletes a position and all its candidates.
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.delete("/:electionId/positions/:positionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const positionId = parseInt(c.req.param("positionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.PENDING) {
    return c.json(
      { error: "Cannot delete positions of an active or ended election" },
      400,
    );
  }

  const position = await prisma.electionPosition.findFirst({
    where: { id: positionId, electionId },
  });
  if (!position) return c.notFound();

  try {
    await prisma.$transaction([
      prisma.electionCandidate.deleteMany({ where: { positionId } }),
      prisma.electionPosition.delete({ where: { id: positionId } }),
    ]);
    return c.json({ message: "Position deleted" });
  } catch {
    return c.json({ error: "Failed to delete position" }, 400);
  }
});

// ---------------------------
// Candidates
// ---------------------------

/**
 * GET /elections/:electionId/positions/:positionId/candidates
 * Returns all candidates for a position with their user details.
 */
electionsApp.get("/:electionId/positions/:positionId/candidates", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const positionId = parseInt(c.req.param("positionId"), 10);

  const position = await prisma.electionPosition.findFirst({
    where: { id: positionId, electionId },
    include: { candidates: { include: { user: true } } },
  });
  if (!position) return c.notFound();

  return c.json(position.candidates);
});

/**
 * POST /elections/:electionId/positions/:positionId/candidates
 * Nominates a club member as a candidate for a position.
 * Body: { userId: number, manifesto: string }
 * Nominee must be a club member.
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.post(
  "/:electionId/positions/:positionId/candidates",
  async (c) => {
    const prisma = c.get("prisma");
    const electionId = parseInt(c.req.param("electionId"), 10);
    const positionId = parseInt(c.req.param("positionId"), 10);
    const body = await c.req.json();
    const parsed = ElectionCandidateCreateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten().fieldErrors }, 400);
    }

    const election = await prisma.election.findUnique({
      where: { id: electionId },
    });
    if (!election) return c.notFound();

    const status = getElectionStatus(election);
    if (status !== ElectionStatus.PENDING) {
      return c.json(
        { error: "Candidates can only be registered during pending state" },
        400,
      );
    }

    const position = await prisma.electionPosition.findFirst({
      where: { id: positionId, electionId },
    });
    if (!position) return c.notFound();

    const membership = await prisma.clubMembership.findFirst({
      where: { clubId: election.clubId, studentId: body.userId },
    });
    if (!membership) {
      return c.json({ error: "Nominee must be a member of the club" }, 400);
    }

    const existing = await prisma.electionCandidate.findFirst({
      where: { positionId, userId: body.userId },
    });
    if (existing) {
      return c.json(
        { error: "User is already a candidate for this position" },
        409,
      );
    }

    try {
      const candidate = await prisma.electionCandidate.create({
        data: {
          positionId,
          userId: parsed.data.userId,
          manifesto: parsed.data.manifesto,
        },
        include: { user: true },
      });
      return c.json(candidate, 201);
    } catch {
      return c.json({ error: "Failed to register candidate" }, 400);
    }
  },
);

/**
 * PUT /elections/:electionId/positions/:positionId/candidates/:userId
 * Updates a candidate's manifesto.
 * Body: { manifesto: string }
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.put(
  "/:electionId/positions/:positionId/candidates/:userId",
  async (c) => {
    const prisma = c.get("prisma");
    const electionId = parseInt(c.req.param("electionId"), 10);
    const positionId = parseInt(c.req.param("positionId"), 10);
    const userId = parseInt(c.req.param("userId"), 10);

    const body = await c.req.json();
    const parsed = ElectionCandidateUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: z.treeifyError(parsed.error) }, 400);
    }

    const election = await prisma.election.findUnique({
      where: { id: electionId },
    });
    if (!election) return c.notFound();

    const status = getElectionStatus(election);
    if (status !== ElectionStatus.PENDING) {
      return c.json(
        { error: "Cannot update candidates of an active or ended election" },
        400,
      );
    }

    const candidate = await prisma.electionCandidate.findFirst({
      where: { positionId, userId },
    });
    if (!candidate) return c.notFound();

    try {
      const updated = await prisma.electionCandidate.update({
        where: { positionId_userId: { positionId, userId } },
        data: { manifesto: parsed.data.manifesto },
        include: { user: true },
      });
      return c.json(updated);
    } catch {
      return c.json({ error: "Failed to update candidate" }, 400);
    }
  },
);

/**
 * DELETE /elections/:electionId/positions/:positionId/candidates/:userId
 * Withdraws a candidate nomination.
 * Blocked once election is ACTIVE or ENDED.
 */
electionsApp.delete(
  "/:electionId/positions/:positionId/candidates/:userId",
  async (c) => {
    const prisma = c.get("prisma");
    const electionId = parseInt(c.req.param("electionId"), 10);
    const positionId = parseInt(c.req.param("positionId"), 10);
    const userId = parseInt(c.req.param("userId"), 10);

    const election = await prisma.election.findUnique({
      where: { id: electionId },
    });
    if (!election) return c.notFound();

    const status = getElectionStatus(election);
    if (status !== ElectionStatus.PENDING) {
      return c.json(
        { error: "Candidates can only be withdrawn before election starts" },
        400,
      );
    }

    const candidate = await prisma.electionCandidate.findFirst({
      where: { positionId, userId },
    });
    if (!candidate) return c.notFound();

    try {
      await prisma.electionCandidate.delete({
        where: { positionId_userId: { positionId, userId } },
      });
      return c.json({ message: "Candidate withdrawn successfully" });
    } catch {
      return c.json({ error: "Failed to withdraw candidate" }, 400);
    }
  },
);

// ---------------------------
// Results
// ---------------------------

/**
 * GET /elections/:electionId/results
 * Returns computed results for all positions in an ENDED election.
 * Returns 202 if election has ended but results are not yet computed
 * (scheduler processes results asynchronously on next cron cycle).
 * Includes per-position winners, round-by-round tallies, and eliminations.
 */
electionsApp.get("/:electionId/results", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.ENDED) {
    return c.json(
      { error: "Results are not available until election ends" },
      400,
    );
  }

  const results = await prisma.electionResult.findMany({
    where: {
      position: { electionId },
    },
    include: {
      winners: true,
      rounds: {
        include: {
          tallies: true,
          eliminated: true,
        },
        orderBy: { roundNumber: "asc" },
      },
    },
  });

  if (results.length === 0) {
    return c.json(
      { error: "Results are being computed, please try again shortly" },
      202,
    );
  }

  return c.json(results);
});

// ---------------------------
// Ballots
// ---------------------------
electionsApp.get("/:electionId/ballots", getBallot);
electionsApp.post("/:electionId/ballots", createBallot);
electionsApp.put("/:electionId/ballots", updateBallot);
electionsApp.post("/:electionId/ballots/submit", submitBallot);
