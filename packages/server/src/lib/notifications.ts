import {
	NotificationType,
	type PrismaClient,
} from "@api.myelect.io/database-middleware";

type NotificationPayload = {
	userId: number;
	type: NotificationType;
	title: string;
	body: string;
	metadata?: Record<string, unknown>;
};

async function createNotification(
	prisma: PrismaClient,
	payload: NotificationPayload,
): Promise<void> {
	await prisma.notification.create({
		data: {
			userId: payload.userId,
			type: payload.type,
			title: payload.title,
			body: payload.body,
			...(payload.metadata && { metadata: JSON.stringify(payload.metadata) }),
		},
	});
}

async function createManyNotifications(
	prisma: PrismaClient,
	payloads: NotificationPayload[],
): Promise<void> {
	await prisma.notification.createMany({
		data: payloads.map((p) => ({
			userId: p.userId,
			type: p.type,
			title: p.title,
			body: p.body,
			...(p.metadata && { metadata: JSON.stringify(p.metadata) }),
		})),
	});
}

// ---------------------------
// Notification Builders
// ---------------------------

export async function notifyElectionStarted(
	prisma: PrismaClient,
	electionId: number,
	electionTitle: string,
	clubId: number,
): Promise<void> {
	// Notify all club members
	const memberships = await prisma.clubMembership.findMany({
		where: { clubId },
		select: { studentId: true },
	});

	await createManyNotifications(
		prisma,
		memberships.map((m: { studentId: number }) => ({
			userId: m.studentId,
			type: NotificationType.ELECTION_STARTED,
			title: "Election Started",
			body: `The election "${electionTitle}" has started. Cast your vote now.`,
			metadata: { electionId },
		})),
	);
}

export async function notifyResultsAvailable(
	prisma: PrismaClient,
	electionId: number,
	electionTitle: string,
	clubId: number,
): Promise<void> {
	// Notify all club members
	const memberships = await prisma.clubMembership.findMany({
		where: { clubId },
		select: { studentId: true },
	});

	await createManyNotifications(
		prisma,
		memberships.map((m: { studentId: number }) => ({
			userId: m.studentId,
			type: NotificationType.RESULTS_AVAILABLE,
			title: "Results Available",
			body: `Results for "${electionTitle}" are now available.`,
			metadata: { electionId },
		})),
	);
}

export async function notifyEscalationResolved(
	prisma: PrismaClient,
	requestId: number,
	studentId: number,
	clubName: string,
	approved: boolean,
): Promise<void> {
	await createNotification(prisma, {
		userId: studentId,
		type: approved
			? NotificationType.ESCALATION_APPROVED
			: NotificationType.ESCALATION_REJECTED,
		title: approved ? "Escalation Approved" : "Escalation Rejected",
		body: approved
			? `Your request to become admin of "${clubName}" has been approved.`
			: `Your request to become admin of "${clubName}" has been rejected.`,
		metadata: { requestId },
	});
}

export async function notifyBallotConfirmed(
	prisma: PrismaClient,
	userId: number,
	electionTitle: string,
	electionId: number,
): Promise<void> {
	await createNotification(prisma, {
		userId,
		type: NotificationType.BALLOT_CONFIRMED,
		title: "Ballot Submitted",
		body: `Your ballot for "${electionTitle}" has been successfully submitted.`,
		metadata: { electionId },
	});
}
