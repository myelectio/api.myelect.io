import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionPositionReorderSchema } from "../schemas";

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.null(),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "reorderPositions",
	summary: "Reorder election positions",
	description:
		"Sets the display order of positions within an election. All positions must be included with unique sequential sortOrder values starting from 0. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "put",
	path: "/{electionId}/positions/reorder",
	request: {
		params: z.object({
			electionId: z.number().int().positive(),
		}),
		body: {
			content: {
				"application/json": {
					schema: ElectionPositionReorderSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Positions reordered.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Invalid reorder request or election state.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Election not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

const reorderPositions = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
reorderPositions.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");
	const { positions } = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
		include: { positions: { select: { id: true } } },
	});
	if (!election) {
		const error = { message: "Election not found." };
		return c.json({ success: false, error }, 404);
	}

	if (election.status !== ElectionStatus.PENDING) {
		const error = {
			message: "Cannot reorder positions of an active or ended election",
		};
		return c.json({ success: false, error }, 400);
	}

	const existingIds = new Set(election.positions.map((p) => p.id));
	const providedIds = new Set(positions.map((p) => p.id));

	if (existingIds.size !== providedIds.size) {
		const error = {
			message: "All positions must be included in the reorder request",
		};
		return c.json({ success: false, error }, 400);
	}

	for (const id of providedIds) {
		if (!existingIds.has(id)) {
			const error = {
				message: `Position ${id} does not belong to this election`,
			};
			return c.json({ success: false, error }, 400);
		}
	}

	const sortOrders = positions.map((p) => p.sortOrder).sort((a, b) => a - b);
	for (let i = 0; i < sortOrders.length; i++) {
		if (sortOrders[i] !== i + 1) {
			const error = {
				message: "sortOrder values must be sequential starting from 1",
			};
			return c.json({ success: false, error }, 400);
		}
	}

	const uniqueOrders = new Set(sortOrders);
	if (uniqueOrders.size !== sortOrders.length) {
		const error = { message: "Duplicate sortOrder values are not allowed" };
		return c.json({ success: false, error }, 400);
	}

	await prisma.$transaction([
		...positions.map((p) =>
			prisma.electionPosition.update({
				where: { id: p.id },
				data: { order: -p.sortOrder },
			}),
		),
		...positions.map((p) =>
			prisma.electionPosition.update({
				where: { id: p.id },
				data: { order: p.sortOrder },
			}),
		),
	]);

	return c.json({ success: true, data: null }, 200);
});

export default reorderPositions;
