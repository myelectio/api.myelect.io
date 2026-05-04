import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	BallotSchema,
	type DatabaseEnv,
	ElectionStatus,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "createBallot",
	summary: "Create ballot",
	description:
		"Creates an empty draft ballot for the authenticated user. User must be a club member to vote. Blocked if election is not ACTIVE.",
	tags: ["elections", "ballots"],
	method: "post",
	path: "/{electionId}/ballots",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
	},
	responses: {
		201: {
			description: "Ballot created.",
			content: {
				"application/json": {
					schema: BallotSchema,
				},
			},
		},
		400: {
			description: "Election is not active or invalid state.",
		},
		403: {
			description: "You are not a member of this club.",
		},
		409: {
			description: "Ballot already exists.",
		},
		404: {
			description: "Election not found.",
		},
	},
});

const createBallot = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
createBallot.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { electionId } = c.req.valid("param");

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

	if (election.club.memberships.length === 0)
		return c.json({ error: "You are not a member of this club" }, 403);

	if (election.status !== ElectionStatus.ACTIVE)
		return c.json({ error: "Election is not active" }, 400);

	try {
		const ballot = await prisma.ballot.create({
			data: { electionId, voterId: user.id },
			include: { votes: true },
		});
		return c.json(ballot, 201);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
			return c.json({ error: "Ballot already exists" }, 409);
		throw e;
	}
});

export default createBallot;
