import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import {
	ClubSchema,
	type DatabaseEnv,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "deleteClub",
	summary: "Delete club by ID",
	description:
		"Superadmin only — deletes a club and all associated memberships and elections.",
	tags: ["clubs"],
	method: "delete",
	path: "/",
	middleware: [requireSuperAdmin] as const,
	request: {
		params: z.object({
			clubId: ClubSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Club deleted.",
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

const deleteClub = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
deleteClub.openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");

	try {
		const [, , club] = await prisma.$transaction([
			prisma.clubMembership.deleteMany({ where: { clubId } }),
			prisma.election.deleteMany({ where: { clubId } }),
			prisma.club.delete({ where: { id: clubId } }),
		]);
		return c.json(club);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default deleteClub;
