import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import {
	ElectionCandidateSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema, ElectionPositionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
	positionId: ElectionPositionIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(
		ElectionCandidateSchema.omit({ userId: true }).safeExtend({
			user: UserSchema.pick({
				id: true,
				email: true,
				firstName: true,
				lastName: true,
			}),
		}),
	),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getCandidates",
	summary: "Get candidates",
	description: "Returns all candidates for a position with their user details.",
	tags: ["elections"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Candidates listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Position not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId } = c.req.valid("param");

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
		include: {
			candidates: {
				include: {
					user: {
						select: { id: true, email: true, firstName: true, lastName: true },
					},
				},
				omit: { userId: true },
			},
		},
	});
	if (!position) {
		const error = { message: "Position not found." };
		return c.json({ success: false, error }, 404);
	}

	return c.json(
		{
			success: true,
			data: position.candidates.map((candidate) => ({
				...candidate,
				positionId: ElectionCandidateSchema.shape.positionId.parse(
					candidate.positionId,
				),
				user: {
					...candidate.user,
					id: UserSchema.shape.id.parse(candidate.user.id),
				},
			})),
		},
		200,
	);
});
