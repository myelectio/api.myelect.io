import {
	ClubSchema,
	type DatabaseEnv,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const ClubUpdateInputSchema = ClubSchema.omit({
	id: true,
})
	.safeExtend({
		name: z.string().min(1, "Club name cannot be empty."),
		category: z.string().min(1, "Club category cannot be empty."),
	})
	.partial();

const route = createRoute({
	operationId: "updateClub",
	summary: "Update club by ID",
	description: "Updates name and/or category of a club.",
	tags: ["clubs"],
	method: "patch",
	path: "/",
	request: {
		params: z.object({
			clubId: ClubSchema.shape.id,
		}),
		body: {
			description: "Fields to update",
			content: {
				"application/json": {
					schema: ClubUpdateInputSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Club updated.",
			content: {
				"application/json": {
					schema: ClubSchema,
				},
			},
		},
		404: {
			description: "Club not found.",
		},
	},
});

const updateClub = new OpenAPIHono<DatabaseEnv>();
updateClub.openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");

	const body = c.req.valid("json");

	try {
		const club = await prisma.club.update({
			where: { id: clubId },
			data: {
				...(body.name && { name: body.name }),
				...(body.category && { category: body.category }),
			},
		});
		return c.json(club);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default updateClub;
