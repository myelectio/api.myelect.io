import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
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
	error: z.never(),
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
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	try {
		const cryptography = await prisma.electionCryptography.findUniqueOrThrow({
			where: { electionId },
			omit: {
				electionId: true,
				privateKey: true,
			},
		});
		return c.json(
			{
				success: true,
				data: {
					...cryptography,
					publicKey: Array.from(cryptography.publicKey)
						.map((b) => b.toString(16).padStart(2, "0"))
						.join(""),
				},
			},
			200,
		);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});
