import {
	type DatabaseEnv,
	ElectionPositionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "deletePosition",
	summary: "Delete position",
	description:
		"Deletes a position and all its candidates. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections", "positions"],
	method: "delete",
	path: "/{electionId}/positions/{positionId}",
	request: {
		params: ElectionPositionSchema.pick({
			electionId: true,
		}).safeExtend({
			positionId: ElectionPositionSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Position deleted.",
		},
		400: {
			description: "Cannot delete positions of an active or ended election.",
		},
		404: {
			description: "Election or position not found.",
		},
	},
});

const deletePosition = new OpenAPIHono<DatabaseEnv>();
deletePosition.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ message: "Cannot delete positions of an active or ended election" },
			400,
		);
	}

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
	});
	if (!position) return c.notFound();

	await prisma.$transaction([
		prisma.electionCandidate.deleteMany({ where: { positionId } }),
		prisma.electionPosition.delete({ where: { id: positionId } }),
	]);

	return c.json({ message: "Position deleted" });
});

export default deletePosition;
