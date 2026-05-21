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

const RequestJSONSchema = AccessibilitySettingsSchema.omit({
	userId: true,
})
	.safeExtend({
		fontFamily: AccessibilitySettingsSchema.shape.fontFamily.unwrap(),
		fontSize: AccessibilitySettingsSchema.shape.fontSize.unwrap(),
		reduceMotion: AccessibilitySettingsSchema.shape.reduceMotion,
		highContrast: AccessibilitySettingsSchema.shape.highContrast,
		pointerSize: AccessibilitySettingsSchema.shape.pointerSize.unwrap(),
		lineSpacing: AccessibilitySettingsSchema.shape.lineSpacing.unwrap(),
		wordSpacing: AccessibilitySettingsSchema.shape.wordSpacing.unwrap(),
	})
	.partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: AccessibilitySettingsSchema.omit({ userId: true }),
});

const route = createRoute({
	operationId: "updateAccessibilitySettings",
	summary: "Update accessibility settings",
	description: "Updates the current user accessibility settings.",
	tags: ["settings"],
	path: "/settings/accessibility",
	method: "patch",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		body: {
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Accessibility settings updated.",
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
			update: c.req.valid("json"),
			omit: { userId: true },
		});
		return c.json({ success: true, data: accessibilitySettings }, 200);
	},
});
