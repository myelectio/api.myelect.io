import {
	type DatabaseEnv,
	ElectionStatus,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { ElectionCandidateSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
	ElectionIdSchema,
	ElectionPositionIdSchema,
	UserIdSchema,
} from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
	positionId: ElectionPositionIdSchema,
	userId: UserIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionCandidateSchema.omit({
		positionId: true,
		userId: true,
	}),
	error: z.never(),
});

const Response409JSONSchema = z.object({
	success: z.literal(false),
	data: z.never(),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "deleteCandidate",
	summary: "Delete candidate",
	description:
		"Withdraws a candidate nomination. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "delete",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Candidate withdrawn successfully.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Candidates can only be withdrawn before election starts.",
		},
		404: {
			description: "Election, position, or candidate not found.",
		},
		409: {
			description: "Election is frozen.",
			content: {
				"application/json": {
					schema: Response409JSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId, userId } = c.req.valid("param");

	try {
		const election = await prisma.election.findUniqueOrThrow({
			where: { id: electionId },
			select: { status: true },
		});

		if (election.status !== ElectionStatus.PENDING)
			return c.json(
				{
					success: false,
					error: Response409JSONSchema.shape.error.parse(
						new Error(
							"Candidates can only be withdrawn before election starts.",
						),
					),
				},
				409,
			);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}

	try {
		const candidate = await prisma.electionCandidate.delete({
			where: {
				positionId_userId: {
					positionId,
					userId,
				},
				position: {
					electionId,
				},
			},
			omit: {
				positionId: true,
				userId: true,
			},
		});
		return c.json({ success: true, data: candidate }, 200);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});
