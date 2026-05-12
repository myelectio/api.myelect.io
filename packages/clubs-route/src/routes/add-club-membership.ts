import {
	ClubStatus,
	type DatabaseEnv,
	Prisma,
} from "@api.myelect.io/database-middleware";
import {
	ClubMembershipSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { notificationMiddleware } from "@api.myelect.io/notification-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
});

const RequestJSONSchema = ClubMembershipSchema.omit({
	clubId: true,
});

const Response201JSONSchema = z.object({
	success: z.literal(true),
	data: ClubMembershipSchema.omit({ clubId: true, userId: true }).safeExtend({
		user: UserSchema,
	}),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "addClubMembership",
	summary: "Add club membership",
	description: "Adds a student as a club member.",
	tags: ["clubs"],
	method: "post",
	path: "/",
	middleware: [notificationMiddleware] as const,
	request: {
		params: RequestParamSchema,
		body: {
			description: "Membership creation parameters",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Club membership added.",
			content: {
				"application/json": {
					schema: Response201JSONSchema,
				},
			},
		},
		400: {
			description: "Club is inactive.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Club or student not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		409: {
			description: "Student is already a member of this club.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

const addClubMembership = new OpenAPIHono<DatabaseEnv>().openapi(
	route,
	async (c) => {
		const { clubId } = c.req.valid("param");
		const prisma = c.get("prisma");

		const body = await c.req.valid("json");

		const club = await prisma.club.findUnique({
			where: { id: clubId },
		});
		if (!club) {
			const error = { message: "Club not found." };
			return c.json({ success: false, error }, 404);
		}

		if (club.status === ClubStatus.INACTIVE) {
			const error = { message: "Cannot add members to an inactive club" };
			return c.json({ success: false, error }, 400);
		}

		try {
			const data = await prisma.clubMembership.create({
				data: { clubId, ...body },
				include: { user: true },
				omit: { clubId: true, userId: true },
			});
			const notificationService = c.get("notificationService");
			c.executionCtx.waitUntil(
				notificationService.notifyMemberAdded(body.userId, club),
			);
			return c.json(
				{
					success: true,
					data: {
						...data,
						user: {
							...data.user,
							id: UserSchema.shape.id.parse(data.user.id),
						},
					},
				},
				201,
			);
		} catch (e) {
			if (e instanceof Prisma.PrismaClientKnownRequestError)
				switch (e.code) {
					case "P2002": {
						const error = {
							message: "Student is already a member of this club",
						};
						return c.json({ success: false, error }, 409);
					}
					case "P2025": {
						const error = { message: "Student not found." };
						return c.json({ success: false, error }, 404);
					}
					default:
						throw e;
				}

			throw e;
		}
	},
);

export default addClubMembership;
