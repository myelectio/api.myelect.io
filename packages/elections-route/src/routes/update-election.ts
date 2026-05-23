import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const RequestJSONSchema = ElectionSchema.omit({
	id: true,
	createdAt: true,
	updatedAt: true,
	computedAt: true,
	clubId: true,
})
	.extend({
		startedAt: z
			.union([z.iso.datetime(), z.int()])
			.transform((value) => new Date(value)),
		endedAt: z
			.union([z.iso.datetime(), z.int()])
			.transform((value) => new Date(value)),
		status: z.enum([ElectionStatus.DRAFT, ElectionStatus.PENDING]),
	})
	.partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionSchema.omit({ id: true }),
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "updateElection",
	summary: "Update election",
	description:
		"Updates title or description of a PENDING election. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	path: "/{electionId}",
	method: "patch",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
		body: {
			description: "Election update data",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Election updated.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Invalid request or election state.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		404: {
			description: "Election not found.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const { electionId } = c.req.valid("param");

		let election = await prisma.election.findUnique({
			where: { id: electionId },
		});
		if (!election) {
			const error = { message: "Election not found" };
			return c.json({ success: false, error }, 404);
		}
		switch (election.status) {
			case ElectionStatus.ACTIVE:
			case ElectionStatus.ENDED: {
				const error = {
					message: "Cannot update elections of an active or ended election",
				};
				return c.json({ success: false, error }, 400);
			}
		}

		election = await prisma.election.update({
			where: { id: electionId },
			data: c.req.valid("json"),
		});

		return c.json(
			{
				success: true,
				data: {
					...election,
					clubId: ElectionSchema.shape.clubId.parse(election.clubId),
				},
			},
			200,
		);
	},
});
