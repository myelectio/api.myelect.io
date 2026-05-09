import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
import { ClubMembershipSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema, UserIdSchema } from "../schemas";

const RequestJSONSchema = ClubMembershipSchema.omit({
	clubId: true,
	userId: true,
}).partial();

const Response200Schema = z.object({
	success: z.literal(true),
	data: ClubMembershipSchema,
});

const route = createRoute({
	operationId: "updateClubMembership",
	summary: "Update club membership",
	description: "Updates a member's role.",
	tags: ["clubs"],
	method: "patch",
	path: "/",
	middleware: [requireSuperAdmin] as const,
	request: {
		params: z.object({
			clubId: ClubIdSchema,
			userId: UserIdSchema,
		}),
		body: {
			description: "Membership update parameters",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Club membership updated.",
			content: {
				"application/json": {
					schema: Response200Schema,
				},
			},
		},
		404: {
			description: "Club membership not found.",
		},
	},
});

const updateClubMembership = new OpenAPIHono<DatabaseEnv>().openapi(
	route,
	async (c) => {
		const body = await c.req.valid("json");

		try {
			const prisma = c.get("prisma");
			const updated = await prisma.clubMembership.update({
				where: {
					clubId_userId: c.req.valid("param"),
				},
				data: body,
			});
			return c.json(updated, 200);
		} catch (e) {
			if (
				e instanceof Prisma.PrismaClientKnownRequestError &&
				e.code === "P2025"
			)
				return c.notFound();
			throw e;
		}
	},
);

export default updateClubMembership;
