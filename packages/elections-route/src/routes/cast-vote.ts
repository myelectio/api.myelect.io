import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import {
	BallotSchema,
	BallotVoteSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { notificationMiddleware } from "@api.myelect.io/notification-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { validateVotes } from "../lib/ballot-utils";
import { hashValue } from "../lib/crypto";

const RequestJSONSchema = z.object({
	token: z.string().nonempty("Voting token cannot be empty"),
	votes: z
		.array(BallotVoteSchema.omit({ ballotId: true }))
		.nonempty("Votes cannot be empty"),
});

const Response201JSONSchema = z.object({
	success: z.literal(true),
	data: BallotSchema,
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "castVote",
	summary: "Cast vote",
	description:
		"Casts a vote using a raw token. No authentication required — token is the only credential. Validates all votes and submits atomically. No draft state — all positions must have valid votes. Token is marked as used after successful vote.",
	tags: ["voting"],
	method: "post",
	path: "/",
	middleware: [notificationMiddleware] as const,
	request: {
		body: {
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Vote cast successfully.",
			content: {
				"application/json": {
					schema: Response201JSONSchema,
				},
			},
		},
		400: {
			description: "Election is not active or invalid votes.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		401: {
			description: "Invalid voting token.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		409: {
			description: "Token has already been used.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		500: {
			description: "Voting session is corrupted.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { token, votes } = c.req.valid("json");

	const tokenHash = await hashValue(token);
	const session = await prisma.votingSession.findUnique({
		where: { tokenHash },
		include: {
			election: {
				include: {
					positions: { include: { candidates: true } },
				},
			},
		},
	});

	if (!session) {
		const error = { message: "Invalid voting token" };
		return c.json({ success: false, error }, 401);
	}

	if (session.usedAt) {
		const error = { message: "This token has already been used" };
		return c.json({ success: false, error }, 409);
	}

	if (session.election.status !== ElectionStatus.ACTIVE) {
		const error = { message: "Election is not active" };
		return c.json({ success: false, error }, 400);
	}

	const errors = validateVotes(session.election.positions, votes, "COMPLETE");
	if (errors.length) {
		const error = { message: "Invalid votes", details: errors };
		return c.json({ success: false, error }, 400);
	}

	const attendance = await prisma.electionAttendance.findFirst({
		where: { voterHash: session.voterHash },
		select: { electionId: true, userId: true },
	});

	if (!attendance) {
		return c.json(
			{ success: false, error: { message: "Voting session is corrupted" } },
			500,
		);
	}

	const now = new Date();

	const [ballot] = await prisma.$transaction([
		prisma.ballot.create({
			data: {
				electionId: session.electionId,
				sessionId: session.id,
				votes: {
					create: votes,
				},
			},
			include: { votes: true },
		}),
		prisma.electionAttendance.update({
			where: {
				electionId_userId: attendance,
			},
			data: {
				confirmedAt: now,
				voterHash: null,
			},
		}),
		prisma.votingSession.update({
			where: { id: session.id },
			data: { usedAt: now, voterHash: null },
		}),
	]);

	const notificationService = c.get("notificationService");
	await notificationService.notifyVoteConfirmed(
		attendance.userId,
		{ id: session.election.id, title: session.election.title },
		session.election.clubId,
	);

	return c.json(
		{
			success: true,
			data: {
				...ballot,
				id: BallotSchema.shape.id.parse(ballot.id),
				electionId: BallotSchema.shape.electionId.parse(ballot.electionId),
			},
		},
		201,
	);
});
