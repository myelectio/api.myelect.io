import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { validateVotes } from "../lib/ballot-utils";
import { BallotUpdateSchema } from "../schemas";

const route = createRoute({
	operationId: "updateBallot",
	summary: "Update ballot",
	description:
		"Updates votes on a draft ballot using DRAFT validation mode. Blocked if ballot is already submitted or election is not ACTIVE.",
	tags: ["elections", "ballots"],
	method: "put",
	path: "/{electionId}/ballots",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
		body: {
			description: "Ballot update data",
			content: {
				"application/json": {
					schema: BallotUpdateSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Ballot updated.",
		},
		400: {
			description: "Invalid votes or election/ballot state.",
		},
		404: {
			description: "Election or ballot not found.",
		},
	},
});

const updateBallot = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
updateBallot.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { electionId } = c.req.valid("param");
	const body = c.req.valid("json");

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
	});
	if (!ballot) return c.notFound();

	if (ballot.submittedAt) {
		return c.json({ error: "Ballot has already been submitted" }, 400);
	}

	const errors = validateVotes(election.positions, body.votes, "DRAFT");
	if (errors.length > 0) {
		return c.json({ error: "Invalid votes", details: errors }, 400);
	}

	const updatedPositionIds = [
		...new Set<number>(body.votes.map((v) => v.positionId)),
	];
	await prisma.$transaction([
		prisma.ballotVote.deleteMany({
			where: {
				ballotId: ballot.id,
				positionId: { in: updatedPositionIds },
			},
		}),
		prisma.ballotVote.createMany({
			data: body.votes.map((v) => ({
				ballotId: ballot.id,
				positionId: v.positionId,
				candidateId: v.candidateId,
				preference: v.preference,
			})),
		}),
	]);

	return c.json({ message: "Ballot updated" });
});

export default updateBallot;
