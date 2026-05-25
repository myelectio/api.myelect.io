import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const HOURLY_MS = 1000 * 60 * 60;
const DAILY_MS = HOURLY_MS * 24;

const ElectionStatisticsTimelineSchema = z.array(
	z.object({
		date: z.date(),
		votes: z.int(),
		cumulativeVotes: z.int(),
	}),
);

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const RequestQuerySchema = z.object({
	from: z.iso.datetime({ offset: true }).pipe(z.coerce.date()).exactOptional(),
	to: z.iso.datetime({ offset: true }).pipe(z.coerce.date()).exactOptional(),
	interval: z
		.union([
			z.literal("daily").transform(() => DAILY_MS),
			z.literal("hourly").transform(() => HOURLY_MS),
			z
				.string()
				.regex(/^\d+$/)
				.transform((string) => parseInt(string, 10)),
		])
		.default(DAILY_MS),
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionStatisticsTimelineSchema,
});

const Response404JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "getElectionTimelineStatistics",
	summary: "Get election timeline statistics",
	description: "Returns voter turnout over some time interval.",
	tags: ["elections"],
	path: "/{electionId}/statistics/timeline",
	method: "get",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
		query: RequestQuerySchema,
	},
	responses: {
		200: {
			description: "TODO",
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

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const { electionId } = c.req.valid("param");
		const { from, to, interval } = c.req.valid("query");

		const [attendances, beforeCount] = await Promise.all([
			prisma.election.findUnique({ where: { id: electionId } }).attendances({
				where: {
					confirmedAt: {
						not: null,
						...(from && { gte: from }),
						...(to && { lt: to }),
					},
				},
				select: { confirmedAt: true },
				orderBy: { confirmedAt: "asc" },
			}),
			from
				? prisma.electionAttendance.count({
						where: { electionId, confirmedAt: { not: null } },
					})
				: Promise.resolve(0),
		]);
		if (!attendances) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}
		const [firstAttendance] = attendances;
		if (!firstAttendance?.confirmedAt)
			return c.json({ success: true, data: [] }, 200);
		const fromTime =
			from?.getTime() ??
			Math.trunc(firstAttendance.confirmedAt.getTime() / interval) * interval;
		const toTime =
			to?.getTime() ??
			Math.ceil(firstAttendance.confirmedAt.getTime() / interval) * interval;
		const counts: number[] = Array.from({
			length: Math.floor((toTime - fromTime) / interval),
		});
		for (const { confirmedAt } of attendances) {
			if (!confirmedAt) continue;
			const confirmedAtTime = confirmedAt.getTime();
			const index = Math.floor((confirmedAtTime - fromTime) / interval);
			counts[index] = (counts[index] ?? 0) + 1;
		}
		const data = counts.map((count, index) => ({
			date: new Date(index * interval + fromTime),
			votes: count,
			cumulativeVotes: count + beforeCount,
		}));

		return c.json({ success: true, data }, 200);
	},
});
