import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	ClubStatus,
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import * as z from "zod";
import { generateToken, hashValue, hashVoter } from "../lib/crypto";
import { VotingSessionRequestSchema } from "../schemas";

const route = createRoute({
	operationId: "requestVotingToken",
	summary: "Request voting token",
	description:
		"Generates a voting session token for the authenticated user. This is the last step where user identity is known. The raw token is returned once and cannot be recovered — the system only stores its hash. Requires: user is a club member, election is ACTIVE.",
	tags: ["voting"],
	method: "post",
	path: "/request",
	request: {
		body: {
			content: {
				"application/json": {
					schema: VotingSessionRequestSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description:
				"Voting token generated. Save this token — it cannot be recovered.",
			content: {
				"application/json": {
					schema: z.object({
						token: z.string(),
						message: z.string(),
					}),
				},
			},
		},
		400: {
			description: "Election is not active.",
		},
		403: {
			description: "You are not a member of this club.",
		},
		404: {
			description: "Election not found.",
		},
		409: {
			description: "Voting token already requested for this election.",
		},
	},
});

const requestToken = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
requestToken.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { electionId } = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
		include: {
			club: {
				include: {
					memberships: { where: { studentId: user.id } },
				},
			},
		},
	});
	if (!election) return c.notFound();

	if (election.club.status === ClubStatus.INACTIVE) {
		return c.json({ message: "This club is currently inactive" }, 400);
	}

	if (election.club.memberships.length === 0) {
		return c.json({ message: "You are not a member of this club" }, 403);
	}

	if (election.status !== ElectionStatus.ACTIVE) {
		return c.json({ message: "Election is not active" }, 400);
	}

	const voterHash = await hashVoter(election.id, user.id);
	const existing = await prisma.votingSession.findFirst({
		where: {
			electionId: election.id,
			voterHash,
		},
	});
	if (existing) {
		return c.json(
			{
				message: "You have already requested a voting token for this election",
			},
			409,
		);
	}

	const rawToken = generateToken();
	const tokenHash = await hashValue(rawToken);

	await prisma.votingSession.create({
		data: {
			electionId: election.id,
			tokenHash,
			voterHash,
		},
	});

	return c.json(
		{
			token: rawToken,
			message:
				"Save this token — it cannot be recovered. You will need it to cast your vote and verify your ballot.",
		},
		201,
	);
});

export default requestToken;
