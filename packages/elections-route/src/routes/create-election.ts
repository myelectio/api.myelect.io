import {
	ClubStatus,
	type DatabaseEnv,
} from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
	ELECTION_CRYPTOGRAPHY_ALGORITHM,
	ELECTION_CRYPTOGRAPHY_HASH,
	ELECTION_CRYPTOGRAPHY_MODULUS_LENGTH,
	ELECTION_CRYPTOGRAPHY_PUBLIC_EXPONENT,
} from "../constants";

const RequestJSONSchema = ElectionSchema.omit({
	id: true,
	createdAt: true,
	updatedAt: true,
	status: true,
}).extend({
	startedAt: z
		.union([z.iso.datetime(), z.int()])
		.transform((value) => new Date(value))
		.exactOptional(),
	endedAt: z
		.union([z.iso.datetime(), z.int()])
		.transform((value) => new Date(value))
		.exactOptional(),
});

const Response201JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionSchema,
	error: z.never(),
});

const route = createRoute({
	operationId: "createElection",
	summary: "Create election",
	description: "Creates a new election in PENDING state.",
	tags: ["elections"],
	method: "post",
	path: "/",
	request: {
		body: {
			description: "Election data",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Election created.",
			content: {
				"application/json": {
					schema: Response201JSONSchema,
				},
			},
		},
		400: {
			description: "Election is not active.",
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const body = c.req.valid("json");

	const club = await prisma.club.findUnique({
		where: { id: body.clubId },
	});
	if (!club) return c.notFound();

	if (club.status === ClubStatus.INACTIVE) {
		return c.json(
			{ message: "Cannot create elections for an inactive club" },
			400,
		);
	}

	const keyPair = (await crypto.subtle.generateKey(
		{
			name: ELECTION_CRYPTOGRAPHY_ALGORITHM,
			modulusLength: ELECTION_CRYPTOGRAPHY_MODULUS_LENGTH,
			publicExponent: ELECTION_CRYPTOGRAPHY_PUBLIC_EXPONENT,
			hash: ELECTION_CRYPTOGRAPHY_HASH,
		},
		true,
		["encrypt", "decrypt"],
	)) as CryptoKeyPair;
	const privateKey = new Uint8Array(
		(await crypto.subtle.exportKey("pkcs8", keyPair.privateKey)) as ArrayBuffer,
	);
	const publicKey = new Uint8Array(
		(await crypto.subtle.exportKey("spki", keyPair.publicKey)) as ArrayBuffer,
	);

	const election = await prisma.election.create({
		data: {
			...body,
			cryptography: {
				create: {
					algorithm: ELECTION_CRYPTOGRAPHY_ALGORITHM,
					modulusLength: ELECTION_CRYPTOGRAPHY_MODULUS_LENGTH,
					publicExponent: ELECTION_CRYPTOGRAPHY_PUBLIC_EXPONENT,
					hash: ELECTION_CRYPTOGRAPHY_HASH,
					privateKey,
					publicKey,
				},
			},
		},
	});
	return c.json(
		{
			success: true,
			data: {
				...election,
				id: Response201JSONSchema.shape.data.shape.id.parse(election.id),
				clubId: Response201JSONSchema.shape.data.shape.clubId.parse(
					election.clubId,
				),
			},
		},
		201,
	);
});
