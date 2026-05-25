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
		election: Pick<Election, "id" | "title" | "endedAt">,
		clubId: number,
	) {
		// Notify all club members
		const [club, memberships] = await Promise.all([
			this.prisma.club.findUnique({
				where: { id: clubId },
				select: { name: true },
			}),
			this.prisma.clubMembership.findMany({
				where: { clubId },
				select: {
					user: { select: { id: true, email: true, firstName: true } },
				},
			}),
		]);
		await Promise.allSettled([
			this.createManyNotifications(
				memberships.map((membership) => ({
					userId: membership.user.id,
					type: NotificationType.ELECTION_STARTED,
					title: "Election Started",
					body: `The election "${election.title}" has started. Cast your vote now.`,
					metadata: { electionId: election.id },
				})),
			),
			this.resend.batch.send(
				memberships.map((membership) => ({
					to: membership.user.email,
					template: {
						id: "d4a08fa8-cd66-453e-9fb5-6ebbd4d2372d",
						variables: {
							userFirstName: membership.user.firstName,
							electionId: election.id,
							electionTitle: election.title,
							clubName: club?.name ?? `Club #${clubId}`,
							electionEndedAt:
								election.endedAt?.toLocaleTimeString("en-AU", {
									dateStyle: "full",
									timeStyle: "long",
								}) ?? "",
						},
					},
				})),
			),
		]);
	}

	async notifyResultsAvailable(
		election: Pick<Election, "id" | "title">,
		clubId: number,
	) {
		// Notify all club members
		const [club, memberships] = await Promise.all([
			this.prisma.club.findUnique({
				where: { id: clubId },
				select: { name: true },
			}),
			this.prisma.clubMembership.findMany({
				where: { clubId },
				select: {
					user: { select: { id: true, email: true, firstName: true } },
				},
			}),
		]);
		await Promise.allSettled([
			this.createManyNotifications(
				memberships.map((m) => ({
					userId: m.user.id,
					type: NotificationType.RESULTS_AVAILABLE,
					title: "Results Available",
					body: `Results for "${election.title}" are now available.`,
					metadata: { electionId: election.id },
				})),
			),
			this.resend.batch.send(
				memberships.map((membership) => ({
					to: membership.user.email,
					template: {
						id: "52943ec9-cc8e-4afd-a5f2-5cf47f2246d1",
						variables: {
							userFirstName: membership.user.firstName,
							electionId: election.id,
							electionTitle: election.title,
							clubName: club?.name ?? `Club #${clubId}`,
						},
					},
				})),
			),
		]);
	}

	async notifyEscalationResolved(
		requestId: number,
		userId: number,
		club: Pick<Club, "id" | "name">,
		approved: boolean,
	) {
		const user = await this.prisma.user.findUniqueOrThrow({
			where: { id: userId },
			select: { email: true, firstName: true },
		});
		await Promise.allSettled([
			this.createNotification({
				userId,
				type: approved
					? NotificationType.ESCALATION_APPROVED
					: NotificationType.ESCALATION_REJECTED,
				title: approved ? "Escalation Approved" : "Escalation Rejected",
				body: approved
					? `Your request to become admin of "${club.name}" has been approved.`
					: `Your request to become admin of "${club.name}" has been rejected.`,
				metadata: { requestId },
			}),
			this.resend.emails.send({
				to: user.email,
				template: {
					id: approved
						? "d34357e2-97a2-42b0-9254-6f4cbbf9fd72"
						: "fa50eb21-accf-4795-a156-04b329174fa7",
					variables: {
						userFirstName: user.firstName,
						clubId: club.id,
						clubName: club.name,
					},
				},
			}),
		]);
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
		clubId: number,
	) {
		const [user, club, attendance] = await Promise.all([
			this.prisma.user.findUniqueOrThrow({
				where: { id: userId },
				select: { email: true, firstName: true },
			}),
			this.prisma.club.findUniqueOrThrow({
				where: { id: clubId },
				select: { name: true },
			}),
			this.prisma.electionAttendance.findUniqueOrThrow({
				where: {
					electionId_userId: {
						electionId: election.id,
						userId: userId,
					},
				},
				select: { confirmedAt: true },
			}),
		]);
		await Promise.allSettled([
			this.createNotification({
				userId,
				type: NotificationType.BALLOT_CONFIRMED,
				title: "Vote Cast Successfully",
				body: `Your vote for "${election.title}" has been recorded. Use your token to verify your ballot after the election ends.`,
				metadata: { electionId: election.id },
			}),
			this.resend.emails.send({
				to: user.email,
				template: {
					id: "0bc5a108-dc01-49ba-b1d1-ec44a489fdc4",
					variables: {
						userFirstName: user.firstName,
						electionTitle: election.title,
						clubName: club.name,
						confirmedAt:
							attendance.confirmedAt?.toLocaleTimeString("en-AU", {
								dateStyle: "full",
								timeStyle: "long",
							}) ?? "",
					},
				},
			}),
		]);
	}

	/**
	 * Notifies a student that they have been added to a club.
	 */
	async notifyMemberAdded(userId: number, club: Pick<Club, "id" | "name">) {
		await this.createNotification({
			userId,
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
