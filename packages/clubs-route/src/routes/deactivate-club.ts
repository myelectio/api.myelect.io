import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import {
	ClubSchema,
	ClubStatus,
	type DatabaseEnv,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "deactivateClub",
	summary: "Deactivate club",
	description:
		"Superadmin only — sets club status to INACTIVE. Deactivated clubs cannot run elections or accept new members. Existing data is preserved.",
	tags: ["clubs"],
	method: "post",
	path: "/deactivate",
	middleware: [requireSuperAdmin] as const,
	request: {
		params: z.object({
			clubId: ClubSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Club deactivated.",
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
			description: "Club is already inactive.",
		},
	},
});

const deactivateClub = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
deactivateClub.openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");

	const club = await prisma.club.findUnique({
		where: { id: clubId },
	});
	if (!club) return c.notFound();

	if (club.status === ClubStatus.INACTIVE) {
		return c.json({ message: "Club is already inactive" }, 409);
	}

	const updated = await prisma.club.update({
		where: { id: clubId },
		data: { status: ClubStatus.INACTIVE },
	});

	return c.json(updated);
});

export default deactivateClub;
