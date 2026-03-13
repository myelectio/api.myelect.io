import { BallotVote, ElectionStatus, VotingMethod } from "@api.myelect.io/database";
import type { ContestedPosition } from "@/lib/engine/engine";
import { Hono } from "hono";
import { getElectionStatus } from "@/lib/scheduler/scheduler";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

const electionsApp = new Hono<AuthEnv & PrismaEnv>();

// ---------------------------
// Ballot Validation Helper
// ---------------------------
type VoteInput = {
  positionId: BallotVote["positionId"]; 
  candidateId: BallotVote["candidateId"];
  preference: BallotVote["preference"];
};

type ValidationMode = "DRAFT" | "COMPLETE";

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
  mode: ValidationMode, //PARTIAL for draft, COMPLETE for complete vote submittion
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
electionsApp.put("/:electionId/ballots", async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseInt(c.req.param("electionId"), 10);
  const body = await c.req.json();

  if (!Array.isArray(body.votes)) {
    return c.json({ error: "votes must be an array" }, 400);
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

  // Partial validation on PUT
  const errors = validateVotes(election.positions, body.votes, "DRAFT");
  if (errors.length > 0) {
    return c.json({ error: "Invalid votes", details: errors }, 400);
  }

  try {
    const updatedPositionIds = [
      ...new Set<BallotVote["positionId"]>(body.votes.map((v: VoteInput) => v.positionId)),
    ];
    const updated = await prisma.$transaction([
      prisma.ballotVote.deleteMany({
        where: {
          ballotId: ballot.id,
          positionId: { in: updatedPositionIds },
        },
      }),
      prisma.ballotVote.createMany({
        data: body.votes.map((v: VoteInput) => ({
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
});

// Submit the current user's ballot
electionsApp.post("/:electionId/ballots/submit", async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");
  const electionId = parseInt(c.req.param("electionId"), 10);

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

  // Strict validation on submit — all positions must be complete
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
});

export default electionsApp;
