import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
import { ClubSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestJSONSchema = ClubSchema.omit({
	id: true,
})
	.safeExtend({
		name: ClubSchema.shape.name.min(1, "Club name cannot be empty."),
		shortName: ClubSchema.shape.shortName.min(
			1,
			"Club short name cannot be empty.",
		),
		category: ClubSchema.shape.category.min(
			1,
			"Club category cannot be empty.",
		),
		logoURL: z.httpUrl("Invalid logo URL."),
		status: ClubSchema.shape.status.unwrap(),
	})
	.partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ClubSchema,
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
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
					schema: Response200JSONSchema,
				},
			},
		},
		403: {
			description: "User is not a superadmin.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Club not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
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
		if (body.status !== undefined && !user.isSuperAdmin) {
			const error = {
				message: "Club status can only be updated by superadmins.",
			};
			return c.json({ success: false, error }, 403);
		}

		const club = await prisma.club
			.update({
				where: { id: clubId },
				data: body,
			})
			.catch((e) =>
				e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025"
					? null
					: Promise.reject(e),
			);
		if (!club) {
			const error = { message: "Club not found." };
			return c.json({ success: false, error }, 404);
		}
		return c.json(
			{
				success: true,
				data: { ...club, id: ClubSchema.shape.id.parse(club.id) },
			},
			200,
		);
	},
);

export default updateClub;
