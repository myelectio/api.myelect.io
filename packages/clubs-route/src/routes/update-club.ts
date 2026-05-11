import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
import { ClubSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestJSONSchema = ClubSchema.omit({
	id: true,
}).extend({
	name: ClubSchema.shape.name
		.min(1, "Club name cannot be empty.")
		.exactOptional(),
	shortName: ClubSchema.shape.shortName
		.min(1, "Club short name cannot be empty.")
		.exactOptional(),
	category: ClubSchema.shape.category
		.min(1, "Club category cannot be empty.")
		.exactOptional(),
	logoURL: z.url("Invalid logo URL.").exactOptional(),
	status: ClubSchema.shape.status.unwrap().exactOptional(),
});

const Response403JSONSchema = z.object({
	success: z.literal(false),
	data: z.never(),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "updateClub",
	summary: "Update club by ID",
	description: "Updates name and/or category of a club.",
	tags: ["clubs"],
	method: "patch",
	path: "/",
	request: {
		params: z.object({
			clubId: ClubIdSchema,
		}),
		body: {
			description: "Fields to update",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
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
		403: {
			description: "User is not a superadmin.",
			content: {
				"application/json": {
					schema: Response403JSONSchema,
				},
			},
		},
		404: {
			description: "Club not found.",
		},
	},
});

const updateClub = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>().openapi(
	route,
	async (c) => {
		const { clubId } = c.req.valid("param");
		const user = c.get("user");
		const prisma = c.get("prisma");

		const body = c.req.valid("json");
		if (body.status !== undefined && !user.isSuperAdmin)
			return c.json(
				{
					success: false,
					error: new Error("Club status can only be updated by superadmins."),
				},
				403,
			);

		try {
			const club = await prisma.club.update({
				where: { id: clubId },
				data: body,
			});
			return c.json(club, 200);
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

export default updateClub;
