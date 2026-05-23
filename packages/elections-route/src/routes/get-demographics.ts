import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const Bucket = z.object({
	id: z.string(),
	label: z.string(),
	eligibleVoters: z.int().nonnegative(),
	actualVoters: z.int().nonnegative(),
});

const DemographicsItem = <T extends z.ZodType<string>>(t: T) => {
	return z.object({
		key: t,
		label: z.string(),
		description: z.string(),
		buckets: z.array(Bucket),
	});
};

const Demographics = z.object({
	eligibleVoters: z.int().nonnegative(),
	actualVoters: z.int().nonnegative(),
	demographics: z.tuple([
		DemographicsItem(z.literal("faculty")),
		DemographicsItem(z.literal("yearLevel")),
		DemographicsItem(z.literal("campus")),
	]),
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: Demographics,
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getElectionDemographics",
	summary: "Get election demographic breakdown",
	description:
		"Returns voter turnout broken down by year level and campus, comparing the club's current eligible members against students who have submitted ballots.",
	tags: ["elections"],
	path: "/{electionId}/demographics",
	method: "get",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: z.object({
			electionId: ElectionIdSchema,
		}),
	},
	responses: {
		200: {
			description: "Demographic breakdown.",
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
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

const yearLevelLabel = (n: number) => {
	if (n === 1) return "1st Year";
	if (n === 2) return "2nd Year";
	if (n === 3) return "3rd Year";
	return `${n}th Year`;
};

const slugify = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const { electionId } = c.req.valid("param");

		const election = await prisma.election.findUnique({
			where: { id: electionId },
			select: {
				club: {
					select: {
						memberships: {
							include: {
								user: { include: { course: { select: { faculty: true } } } },
							},
						},
					},
				},
				attendances: {
					where: { confirmedAt: { not: null } },
					select: { userId: true },
				},
			},
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}

		const votedIds = new Set(
			election.attendances.map((attendance) => attendance.userId),
		);

		const currentYear = new Date().getUTCFullYear();
		const facultyBuckets = new Map<
			string,
			{ eligible: number; voted: number }
		>();
		const yearBuckets = new Map<number, { eligible: number; voted: number }>();
		const campusBuckets = new Map<
			string,
			{ eligible: number; voted: number }
		>();

		for (const { user } of election.club.memberships) {
			const didVote = votedIds.has(user.id);

			if (user.course?.faculty) {
				const bucket = facultyBuckets.get(user.course.faculty) ?? {
					eligible: 0,
					voted: 0,
				};
				bucket.eligible += 1;
				if (didVote) bucket.voted += 1;
				facultyBuckets.set(user.course.faculty, bucket);
			}

			if (user.courseStartDate) {
				const startYear = new Date(user.courseStartDate).getUTCFullYear();
				const level = currentYear - startYear + 1;
				if (level >= 1 && level <= 10) {
					const b = yearBuckets.get(level) ?? { eligible: 0, voted: 0 };
					b.eligible += 1;
					if (didVote) b.voted += 1;
					yearBuckets.set(level, b);
				}
			}

			if (user.courseLocation) {
				const b = campusBuckets.get(user.courseLocation) ?? {
					eligible: 0,
					voted: 0,
				};
				b.eligible += 1;
				if (didVote) b.voted += 1;
				campusBuckets.set(user.courseLocation, b);
			}
		}

		const data = {
			eligibleVoters: election.club.memberships.length,
			actualVoters: election.attendances.length,
			demographics: [
				{
					key: "faculty",
					label: "Faculty",
					description: "Turnout by faculty.",
					buckets: [...facultyBuckets.entries()]
						.sort(([a], [b]) => a.localeCompare(b))
						.map(([name, v]) => ({
							id: slugify(name),
							label: name,
							eligibleVoters: v.eligible,
							actualVoters: v.voted,
						})),
				},
				{
					key: "yearLevel",
					label: "Year Level",
					description:
						"Turnout by year of study (derived from course start date).",
					buckets: [...yearBuckets.entries()]
						.sort(([a], [b]) => a - b)
						.map(([level, v]) => ({
							id: `year-${level}`,
							label: yearLevelLabel(level),
							eligibleVoters: v.eligible,
							actualVoters: v.voted,
						})),
				},
				{
					key: "campus",
					label: "Campus",
					description: "Turnout by campus location.",
					buckets: [...campusBuckets.entries()]
						.sort(([a], [b]) => a.localeCompare(b))
						.map(([location, v]) => ({
							id: slugify(location),
							label: location,
							eligibleVoters: v.eligible,
							actualVoters: v.voted,
						})),
				},
			],
		} satisfies z.infer<typeof Demographics>;

		return c.json({ success: true, data }, 200);
	},
});
