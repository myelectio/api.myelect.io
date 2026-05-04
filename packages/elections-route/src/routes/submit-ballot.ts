import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	BallotSchema,
	type DatabaseEnv,
	ElectionStatus,
	notifyBallotConfirmed,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { validateVotes } from "../lib/ballot-utils";

const route = createRoute({
	operationId: "submitBallot",
	summary: "Submit ballot",
	description:
		"Submits and locks the authenticated user's ballot. COMPLETE validation — all positions must have valid votes. Blocked if ballot is already submitted, empty, or election is not ACTIVE.",
	tags: ["elections", "ballots"],
	method: "post",
	path: "/{electionId}/ballots/submit",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
	},
	responses: {
		200: {
			description: "Ballot submitted.",
			content: {
				"application/json": {
					schema: BallotSchema,
				},
			},
		},
		400: {
			description: "Invalid ballot or election state.",
		},
		404: {
			description: "Election or ballot not found.",
		},
	},
});

const submitBallot = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
submitBallot.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
		include: { positions: { include: { candidates: true } } },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.ACTIVE) {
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

	const updated = await prisma.ballot.update({
		where: { id: ballot.id },
		data: { submittedAt: new Date() },
		include: { votes: true },
	});

	await notifyBallotConfirmed(prisma, user.id, election.title, electionId);

	return c.json(updated);
});

export default submitBallot;
