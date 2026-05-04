import {
	type DatabaseEnv,
	ElectionPositionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

export const ElectionPositionUpdateSchema = z.object({
	title: ElectionPositionSchema.shape.title.exactOptional(),
	winnersCount: ElectionPositionSchema.shape.winnersCount.exactOptional(),
	method: ElectionPositionSchema.shape.method.exactOptional(),
});

const route = createRoute({
	operationId: "updatePosition",
	summary: "Update position",
	description:
		"Updates title, winnersCount, or method of a position. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections", "positions"],
	method: "patch",
	path: "/{electionId}/positions/{positionId}",
	request: {
		params: ElectionPositionSchema.pick({ electionId: true }).safeExtend({
			positionId: ElectionPositionSchema.shape.id,
		}),
		body: {
			description: "Position update data",
			content: {
				"application/json": {
					schema: ElectionPositionUpdateSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Position updated.",
			content: {
				"application/json": {
					schema: ElectionPositionSchema,
				},
			},
		},
		400: {
			description: "Invalid request or election state.",
		},
		404: {
			description: "Election or position not found.",
		},
	},
});

const updatePosition = new OpenAPIHono<DatabaseEnv>();
updatePosition.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId } = c.req.valid("param");
	const body = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ message: "Cannot update positions of an active or ended election" },
			400,
		);
	}

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
	});
	if (!position) return c.notFound();

	const updated = await prisma.electionPosition.update({
		where: { id: positionId },
		data: body,
	});
	return c.json(updated);
});

export default updatePosition;
