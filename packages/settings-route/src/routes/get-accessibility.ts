import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import { AccessibilitySettingsSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: AccessibilitySettingsSchema.omit({
		userId: true,
	}),
});

const route = createRoute({
	operationId: "getAccessibilitySettings",
	summary: "Get accessibility settings",
	description: "Returns the current user accessibility settings.",
	tags: ["settings"],
	path: "/settings/accessibility",
	method: "get",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	responses: {
		200: {
			description: "Accessibility settings found.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv & RequireAuthEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const userId = c.get("user").id;
		const accessibilitySettings = await prisma.accessibilitySettings.upsert({
			where: { userId },
			create: { userId },
			update: {},
			omit: { userId: true },
		});
		return c.json({ success: true, data: accessibilitySettings }, 200);
	},
});
