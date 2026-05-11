import {
	type Club,
	type Election,
	NotificationType,
	type PrismaClient,
} from "@api.myelect.io/database-middleware";
import type { Resend } from "resend";

export default class NotificationService {
	private prisma: PrismaClient;
	private resend: Resend;

	constructor(prisma: PrismaClient, resend: Resend) {
		this.prisma = prisma;
		this.resend = resend;
	}

	async notifyElectionStarted(
		electionId: number,
		electionTitle: string,
		clubId: number,
	) {
		// Notify all club members
		const memberships = await this.prisma.clubMembership.findMany({
			where: { clubId },
			select: { userId: true },
		});
		await this.createManyNotifications(
			memberships.map((m) => ({
				userId: m.userId,
				type: NotificationType.ELECTION_STARTED,
				title: "Election Started",
				body: `The election "${electionTitle}" has started. Cast your vote now.`,
				metadata: { electionId },
			})),
		);
	}

	async notifyResultsAvailable(
		electionId: number,
		electionTitle: string,
		clubId: number,
	) {
		// Notify all club members
		const memberships = await this.prisma.clubMembership.findMany({
			where: { clubId },
			select: { userId: true },
		});

		await this.createManyNotifications(
			memberships.map((m) => ({
				userId: m.userId,
				type: NotificationType.RESULTS_AVAILABLE,
				title: "Results Available",
				body: `Results for "${electionTitle}" are now available.`,
				metadata: { electionId },
			})),
		);
	}

	async notifyEscalationResolved(
		requestId: number,
		studentId: number,
		club: Pick<Club, "name">,
		approved: boolean,
	) {
		const { email } = await this.prisma.user.findUniqueOrThrow({
			where: { id: studentId },
			select: { email: true },
		});
		this.resend.emails.send({
			to: email,
			template: {
				id: "request-access",
			},
		});
		await this.createNotification({
			userId: studentId,
			type: approved
				? NotificationType.ESCALATION_APPROVED
				: NotificationType.ESCALATION_REJECTED,
			title: approved ? "Escalation Approved" : "Escalation Rejected",
			body: approved
				? `Your request to become admin of "${club.name}" has been approved.`
				: `Your request to become admin of "${club.name}" has been rejected.`,
			metadata: { requestId },
		});
	}

	/**
	 * Notifies a voter that their vote has been cast successfully.
	 * Since voting is anonymous, we use the voter's userId from the
	 * authenticated session during token request — not from the ballot.
	 * This notification is sent during token request, not vote casting,
	 * to maintain anonymity.
	 */
	async notifyVoteConfirmed(
		userId: number,
		election: Pick<Election, "id" | "title">,
	) {
		await this.createNotification({
			userId,
			type: NotificationType.BALLOT_CONFIRMED,
			title: "Vote Cast Successfully",
			body: `Your vote for "${election.title}" has been recorded. Use your token to verify your ballot after the election ends.`,
			metadata: { electionId: election.id },
		});
	}

	/**
	 * Notifies a student that they have been added to a club.
	 */
	async notifyMemberAdded(studentId: number, club: Pick<Club, "id" | "name">) {
		await this.createNotification({
			userId: studentId,
			type: NotificationType.MEMBER_ADDED,
			title: "Club Membership",
			body: `You have been added as a member of "${club.name}".`,
			metadata: { clubId: club.id },
		});
	}

	private async createNotification(payload: NotificationPayload) {
		await this.prisma.notification.create({
			data: {
				userId: payload.userId,
				type: payload.type,
				title: payload.title,
				body: payload.body,
				...(payload.metadata && { metadata: JSON.stringify(payload.metadata) }),
			},
		});
	}

	private async createManyNotifications(payloads: NotificationPayload[]) {
		await this.prisma.notification.createMany({
			data: payloads.map((p) => ({
				userId: p.userId,
				type: p.type,
				title: p.title,
				body: p.body,
				...(p.metadata && { metadata: JSON.stringify(p.metadata) }),
			})),
		});
	}
}

type NotificationPayload = {
	userId: number;
	type: NotificationType;
	title: string;
	body: string;
	metadata?: Record<string, unknown>;
};
