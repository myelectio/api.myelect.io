import {
	type DatabaseEnv,
	ElectionStatus,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { ElectionPositionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const RequestJSONSchema = ElectionPositionSchema.omit({
	id: true,
	electionId: true,
});

const Response201JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionPositionSchema,
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "createPosition",
	summary: "Create position",
	description:
		"Creates a new position for a PENDING election. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "post",
	path: "/",
	request: {
		params: RequestParamSchema,
		body: {
			description: "Position data",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Position created.",
			content: {
				"application/json": {
					schema: Response201JSONSchema,
				},
			},
		},
		400: {
			description: "Invalid request.",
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
		409: {
			description: "Election is frozen.",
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
	const { electionId } = c.req.valid("param");

	try {
		const election = await prisma.election.findUniqueOrThrow({
			where: { id: electionId },
			select: { status: true },
		});

		if (election.status !== ElectionStatus.PENDING)
			return c.json(
				{
					success: false,
					error: {
						message: "Cannot add positions to an active or ended election",
					},
				},
				409,
			);
	} catch (e) {
		if (
			e instanceof Prisma.PrismaClientKnownRequestError &&
			e.code === "P2025"
		) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}
		throw e;
	}

	const lastPosition = await prisma.electionPosition.findFirst({
		where: { electionId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	const nextOrder = (lastPosition?.order ?? 0) + 1;

	const position = await prisma.electionPosition.create({
		data: { electionId, ...c.req.valid("json"), order: nextOrder },
	});
	return c.json(
		{
			success: true,
			data: {
				...position,
				id: ElectionPositionSchema.shape.id.parse(position.id),
				electionId: ElectionPositionSchema.shape.electionId.parse(
					position.electionId,
				),
			},
		},
		201,
	);
});
