import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
import {
	ClubMembershipSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema, UserIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
	userId: UserIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ClubMembershipSchema.omit({ clubId: true, userId: true }).safeExtend({
		user: UserSchema.pick({
			firstName: true,
			lastName: true,
			email: true,
		}),
	}),
});

const route = createRoute({
	operationId: "getClubMembership",
	summary: "Get club membership",
	description: "Returns one member of a club with their user details and role.",
	tags: ["clubs"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Club membership found.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Club membership not found.",
		},
	},
});

const getClubMembership = new OpenAPIHono<DatabaseEnv>().openapi(
	route,
	async (c) => {
		const prisma = c.get("prisma");

		try {
			const clubMemberships = await prisma.clubMembership.findUniqueOrThrow({
				where: { clubId_userId: c.req.valid("param") },
				include: {
					user: {
						select: {
							firstName: true,
							lastName: true,
							email: true,
						},
					},
				},
				omit: { clubId: true, userId: true },
			});

			return c.json({ success: true, data: clubMemberships }, 200);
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

export default getClubMembership;
