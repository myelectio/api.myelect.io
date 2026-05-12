import {
	type DatabaseEnv,
	ElectionStatus,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { createMiddleware } from "hono/factory";

export const requireElectionUnlocked = createMiddleware<
	DatabaseEnv,
	`${string}/:electionId` | `${string}/:electionId/${string}`
>(async (c, next) => {
	const electionIdParam = c.req.param("electionId");
	if (!electionIdParam) throw new Error();
	const electionId = parseInt(electionIdParam, 10);

	try {
		const prisma = c.get("prisma");
		const election = await prisma.election.findUniqueOrThrow({
			where: { id: electionId },
			select: { status: true },
		});

		if (election.status !== ElectionStatus.PENDING)
			return c.json(
				{
					success: false,
					error: {
						message: "Candidates can only be withdrawn before election starts.",
					},
				},
				409,
			);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}

	return await next();
});
