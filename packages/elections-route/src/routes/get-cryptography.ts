import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { ElectionCryptographySchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionCryptographySchema.omit({
		electionId: true,
		privateKey: true,
	}).safeExtend({
		publicKey: z.hex(),
	}),
});

const Response404JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getCryptography",
	summary: "Get election cryptography",
	description: "Returns the cryptographic parameters of an election.",
	tags: ["elections"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Election created.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Election not found.",
			content: {
				"application/json": {
					schema: Response404JSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const cryptography = await prisma.electionCryptography.findUnique({
		where: { electionId },
		omit: {
			electionId: true,
			privateKey: true,
		},
	});
	if (!cryptography) {
		const error = { message: "Election not found." };
		return c.json({ success: false, error }, 404);
	}
	return c.json(
		{
			success: true,
			data: {
				...cryptography,
				publicExponent: Array.from(cryptography.publicExponent)
					.map((b) => b.toString(16).padStart(2, "0"))
					.join(""),
				publicKey: Array.from(cryptography.publicKey)
					.map((b) => b.toString(16).padStart(2, "0"))
					.join(""),
			},
		},
		200,
	);
});
