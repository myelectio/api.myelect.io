import { ElectionStatus, VotingMethod } from "@api.myelect.io/database";
import { Hono } from "hono";
import { getElectionStatus } from "@/lib/scheduler/scheduler";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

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
				...(body.title && { title: body.title }),
				...(body.description && { description: body.description }),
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
	if (status !== ElectionStatus.PENDING) {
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
				method: body.method ?? VotingMethod.PLURALITY,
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


// Fetch current user's ballot with votes
electionsApp.get("/elections/:electionId/ballots", async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseInt(c.req.param("electionId"), 10);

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
});


// Create a draft ballot for the current user
electionsApp.post("/elections/:electionId/ballots", async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseInt(c.req.param("electionId"), 10);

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

  // Must be a club member to vote
  if (election.club.memberships.length === 0) {
	return c.json({ error: "You are not a member of this club" }, 403);
  }

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.ACTIVE) {
	return c.json({ error: "Election is not active" }, 400);
  }

  // Check for existing ballot
  const existing = await prisma.ballot.findFirst({
	where: { electionId, voterId: user.id },
  });
  if (existing) {
	return c.json({ error: "Ballot already exists" }, 409);
  }

  try {
	const ballot = await prisma.ballot.create({
	  data: {
		electionId,
		voterId: user.id,
	  },
	  include: { votes: true },
	});
	return c.json(ballot, 201);
  } catch {
	return c.json({ error: "Failed to create ballot" }, 400);
  }
});

// Update draft votes on current user's ballot
electionsApp.put("/elections/:electionId/ballots", async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  // votes: { positionId, candidateId, preference }[]
  if (!Array.isArray(body.votes)) {
	return c.json({ error: "votes must be an array" }, 400);
  }

  const election = await prisma.election.findUnique({
	where: { id: electionId },
	include: { positions: { include: { candidates: true } } },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.ACTIVE) {
	return c.json({ error: "Election is not active" }, 400);
  }

  const ballot = await prisma.ballot.findFirst({
	where: { electionId, voterId: user.id },
  });
  if (!ballot) return c.notFound();

  if (ballot.submittedAt) {
	return c.json({ error: "Ballot has already been submitted" }, 400);
  }

  // Validate each vote references a valid position and candidate
  for (const vote of body.votes) {
	const position = election.positions.find((p) => p.id === vote.positionId);
	if (!position) {
	  return c.json(
		{ error: `Position ${vote.positionId} not found in this election` },
		400,
	  );
	}
	const candidate = position.candidates.find(
	  (c) => c.userId === vote.candidateId,
	);
	if (!candidate) {
	  return c.json(
		{
		  error: `Candidate ${vote.candidateId} not found in position ${vote.positionId}`,
		},
		400,
	  );
	}
	if (typeof vote.preference !== "number" || vote.preference < 1) {
	  return c.json(
		{ error: "preference must be a positive integer" },
		400,
	  );
	}
  }

  try {
	// Replace all votes atomically
	const updated = await prisma.$transaction([
	  prisma.ballotVote.deleteMany({ where: { ballotId: ballot.id } }),
	  prisma.ballotVote.createMany({
		data: body.votes.map(
		  (v: { positionId: number; candidateId: number; preference: number }) => ({
			ballotId: ballot.id,
			positionId: v.positionId,
			candidateId: v.candidateId,
			preference: v.preference,
		  }),
		),
	  }),
	]);
	return c.json({ deleted: updated[0].count, created: updated[1].count });
  } catch {
	return c.json({ error: "Failed to update ballot" }, 400);
  }
});

// Submit the current user's ballot
electionsApp.post("/elections/:electionId/ballots/submit", async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseInt(c.req.param("electionId"), 10);

  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: {
      positions: { include: { candidates: true } },
    },
  });
  if (!election) return c.notFound();

  const status = getElectionStatus(election);
  if (status !== ElectionStatus.ACTIVE) {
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

  // Validate every position has at least one vote
  const votedPositions = new Set(ballot.votes.map((v) => v.positionId));
  const missingPositions = election.positions.filter(
    (p) => !votedPositions.has(p.id),
  );
  if (missingPositions.length > 0) {
    return c.json(
      {
        error: "All positions must have at least one vote before submitting",
        missingPositions: missingPositions.map((p) => ({
          id: p.id,
          title: p.title,
        })),
      },
      400,
    );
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
});

export default electionsApp;
