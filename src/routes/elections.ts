import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

const electionsApp = new Hono<AuthEnv & PrismaEnv>();
electionsApp.get("/", async (c) => {
  const prisma = c.get("prisma");
  const elections = await prisma.election.findMany();
  return c.json(elections);
});

electionsApp.post("/", async (c) => {
  const prisma = c.get("prisma");
  const body = await c.req.json();

  if (!body.title || !body.description || !body.clubId) {
    return c.json({ error: "title, description and clubId required" }, 400);
  }

  try {
    const election = await prisma.election.create({
      data: {
        title: body.title,
        description: body.description,
        clubId: body.clubId,
        startedAt: body.startedAt ? new Date(body.startedAt) : null,
        endedAt: body.endedAt ? new Date(body.endedAt) : null,
      },
    });

    return c.json(election, 201);
  } catch (error) {
    return c.json({ error: "Failed to create election" }, 400);
  }
});



electionsApp.get("/:electionId", async (c) => {
  const electionId = parseInt(c.req.param("electionId"), 10);

  const prisma = c.get("prisma");
  const election = await prisma.election.findUnique({
    where: {
      id: electionId,
    },
  });
  if (!election) return c.notFound();

  return c.json(election);
});

electionsApp.put("/:electionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  const oldElection = await prisma.election.findUnique({
    where: { id: electionId },
  });

  if (!oldElection) return c.notFound();

  if (oldElection.startedAt) {
    return c.json({ error: "Election already started and cannot be edited" }, 400);
  }

  const election = await prisma.election.update({
    where: { id: electionId },
    data: {
      ...(body.title && { title: body.title }),
      ...(body.description && { description: body.description }),
    },
  });

  return c.json(election);
});

electionsApp.post("/:electionId/start", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  const election = await prisma.election.findUnique({ where: { id: electionId } });
  if (!election) return c.notFound();

  const now = new Date();

  if (election.startedAt && (!election.endedAt || now < election.endedAt)) {
    return c.json(
      { error: "Election already started, start time cannot be changed." },
      400
    );
  }
  const startTime = body.startedAt ? new Date(body.startedAt) : now;

  const updated = await prisma.election.update({
    where: { id: electionId },
    data: { startedAt: startTime },
  });

  return c.json(updated);
});

electionsApp.post("/:electionId/end", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  const election = await prisma.election.findUnique({ where: { id: electionId } });
  if (!election) return c.notFound();

  const now = new Date();

  if (!election.startedAt) {
    return c.json({ error: "Election has not started; cannot set end time." }, 400);
  }

  if (election.endedAt && now >= election.endedAt) {
    return c.json({ error: "Election already ended." }, 400);
  }

  const endTime = body.endedAt ? new Date(body.endedAt) : now;

  const updated = await prisma.election.update({
    where: { id: electionId },
    data: { endedAt: endTime },
  });

  return c.json({ election: updated, type: body.endedAt ? "scheduled" : "instant" });
});

electionsApp.delete("/:electionId", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: {
      ballots: true,
    },
  });

  if (!election) return c.notFound();

  if (election.ballots.length > 0) {
    return c.json(
      { error: "Cannot delete election with submitted ballots" },
      400,
    );
  }

  await prisma.election.delete({
    where: { id: electionId },
  });

  return c.json({ message: "Election deleted" });
});

electionsApp.get("/:electionId/candidates", async (c) => {
  const prisma = c.get("prisma");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: {
      id: electionId,
    },
    include: {
      positions: {
        include: {
          candidates: true,
        },
      },
    },
  });

  if (!election) return c.notFound();

  return c.json(election);
});

electionsApp.post("/:electionId/ballots", (c) => {
  const electionId = c.req.param("electionId");
  // TODO
  return c.json({}, 400);
});

export default electionsApp;
