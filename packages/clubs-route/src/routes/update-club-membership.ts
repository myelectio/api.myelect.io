import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import {
	ClubMembershipSchema,
	type DatabaseEnv,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

const ClubMembershipUpdateSchema = ClubMembershipSchema.omit({
	clubId: true,
	studentId: true,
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
		params: ClubMembershipSchema.pick({ clubId: true, studentId: true }),
		body: {
			description: "Membership update parameters",
			content: {
				"application/json": {
					schema: ClubMembershipUpdateSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Club membership updated.",
			content: {
				"application/json": {
					schema: ClubMembershipSchema,
				},
			},
		},
		404: {
			description: "Club membership not found.",
		},
		409: {
			description: "Membership is already in the requested role.",
		},
	},
});

const updateClubMembership = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
updateClubMembership.openapi(route, async (c) => {
	const { clubId, studentId } = c.req.valid("param");
	const body = await c.req.valid("json");

	try {
		const prisma = c.get("prisma");
		const updated = await prisma.clubMembership.update({
			where: {
				clubId_studentId: {
					clubId,
					studentId,
				},
			},
			data: body,
		});
		return c.json(updated);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default updateClubMembership;
