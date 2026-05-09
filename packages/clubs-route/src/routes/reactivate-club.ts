import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import {
	ClubStatus,
	type DatabaseEnv,
} from "@api.myelect.io/database-middleware";
import { ClubSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
});

const route = createRoute({
	operationId: "reactivateClub",
	summary: "Reactivate club",
	description:
		"Superadmin only — sets club status back to ACTIVE. Restores full functionality for the club.",
	tags: ["clubs"],
	method: "post",
	path: "/reactivate",
	middleware: [requireSuperAdmin] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Club reactivated.",
			content: {
				"application/json": {
					schema: ClubSchema,
				},
			},
		},
		404: {
			description: "Club not found.",
		},
		409: {
			description: "Club is already active.",
		},
	},
});

const reactivateClub = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
reactivateClub.openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");

	const club = await prisma.club.findUnique({
		where: { id: clubId },
	});
	if (!club) return c.notFound();

	if (club.status === ClubStatus.ACTIVE) {
		return c.json({ message: "Club is already active" }, 409);
	}

	const updated = await prisma.club.update({
		where: { id: clubId },
		data: { status: ClubStatus.ACTIVE },
	});

	return c.json(updated);
});

export default reactivateClub;
