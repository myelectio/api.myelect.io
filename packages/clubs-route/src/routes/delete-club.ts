import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
import { ClubSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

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
			clubId: ClubIdSchema,
		}),
	},
	responses: {
		200: {
			description: "Club deleted.",
			content: {
				"application/json": {
					schema: z.object({
						success: z.literal(true),
						data: ClubSchema,
					}),
				},
			},
		},
		404: {
			description: "Club not found.",
		},
	},
});

const deleteClub = new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");

	try {
		const [, , club] = await prisma.$transaction([
			prisma.clubMembership.deleteMany({ where: { clubId } }),
			prisma.election.deleteMany({ where: { clubId } }),
			prisma.club.delete({ where: { id: clubId } }),
		]);
		return c.json({ success: true, data: club }, 200);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default deleteClub;
