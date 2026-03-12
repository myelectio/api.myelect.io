import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";
import { getElectionStatus } from "@/lib/scheduler/scheduler";

const electionsApp = new Hono<AuthEnv & PrismaEnv>();

// ---------------------------
// Elections CRUD
// ---------------------------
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

electionsApp.post("/", async (c) => {
  const prisma = c.get("prisma");
  const body = await c.req.json();

  if (!body.title || !body.description || !body.clubId) {
    return c.json({ error: "title, description and clubId are required" }, 400);
  }

  try {
    const election = await prisma.election.create({
      data: {
        title: body.title,
        description: body.description,
        clubId: body.clubId,
        scheduledStartAt: body.scheduledStartAt
          ? new Date(body.scheduledStartAt)
          : null,
        scheduledEndAt: body.scheduledEndAt
          ? new Date(body.scheduledEndAt)
          : null,
      },
    });
    return c.json(election, 201);
  } catch {
    return c.json({ error: "Failed to create election" }, 400);
  }
});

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

electionsApp.put("/:electionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== "pending") {
    return c.json(
      { error: "Election has already started and cannot be edited" },
      400,
    );
  }

  try {
    const updated = await prisma.election.update({
      where: { id: electionId },
      data: {
        ...(body.title && { title: body.title }),
        ...(body.description && { description: body.description }),
        ...(body.scheduledStartAt && {
          scheduledStartAt: new Date(body.scheduledStartAt),
        }),
        ...(body.scheduledEndAt && {
          scheduledEndAt: new Date(body.scheduledEndAt),
        }),
      },
    });
    return c.json(updated);
  } catch {
    return c.json({ error: "Failed to update election" }, 400);
  }
});

electionsApp.delete("/:electionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== "pending") {
    return c.json(
      { error: "Cannot delete an active or ended election" },
      400,
    );
  }

  try {
    await prisma.election.delete({ where: { id: electionId } });
    return c.json({ message: "Election deleted" });
  } catch {
    return c.json({ error: "Failed to delete election" }, 400);
  }
});

// ---------------------------
// Scheduling
// ---------------------------
electionsApp.post("/:electionId/start", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== "pending") {
    return c.json({ error: "Election has already started" }, 400);
  }

  try {
    const updated = await prisma.election.update({
      where: { id: electionId },
      data: {
        scheduledStartAt: body.scheduledStartAt
          ? new Date(body.scheduledStartAt)
          : new Date(),
      },
    });
    return c.json(updated);
  } catch {
    return c.json({ error: "Failed to schedule election start" }, 400);
  }
});

electionsApp.post("/:electionId/end", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status === "pending") {
    return c.json({ error: "Election has not started yet" }, 400);
  }
  if (status === "ended") {
    return c.json({ error: "Election has already ended" }, 400);
  }

  try {
    const updated = await prisma.election.update({
      where: { id: electionId },
      data: {
        scheduledEndAt: body.scheduledEndAt
          ? new Date(body.scheduledEndAt)
          : new Date(),
      },
    });
    return c.json({
      election: updated,
      type: body.scheduledEndAt ? "scheduled" : "instant",
    });
  } catch {
    return c.json({ error: "Failed to schedule election end" }, 400);
  }
});

// ---------------------------
// Positions
// ---------------------------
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

electionsApp.post("/:electionId/positions", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  if (!body.title) {
    return c.json({ error: "title is required" }, 400);
  }

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== "pending") {
    return c.json(
      { error: "Cannot add positions to an active or ended election" },
      400,
    );
  }

  try {
    const position = await prisma.electionPosition.create({
      data: {
        electionId,
        title: body.title,
        winnersCount: body.winnersCount ?? 1,
        votingType: body.votingType ?? "plurality",
      },
    });
    return c.json(position, 201);
  } catch {
    return c.json({ error: "Failed to create position" }, 400);
  }
});

// ---------------------------
// Results
// ---------------------------
electionsApp.get("/:electionId/results", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== "ended") {
    return c.json({ error: "Results are not available until election ends" }, 400);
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

  return c.json(results);
});

// ---------------------------
// Ballots
// ---------------------------
electionsApp.post("/:electionId/ballots", (c) => {
  // TODO
  return c.json({ error: "Not implemented" }, 501);
});

export default electionsApp;