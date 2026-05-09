import { NotificationType, type PrismaClient } from "./index";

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
    select: { userId: true },
  });

  await createManyNotifications(
    prisma,
    memberships.map((m: { userId: number }) => ({
      userId: m.userId,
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
    select: { userId: true },
  });

  await createManyNotifications(
    prisma,
    memberships.map((m: { userId: number }) => ({
      userId: m.userId,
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

/**
 * Notifies a voter that their vote has been cast successfully.
 * Since voting is anonymous, we use the voter's userId from the
 * authenticated session during token request — not from the ballot.
 * This notification is sent during token request, not vote casting,
 * to maintain anonymity.
 */
export async function notifyVoteConfirmed(
  prisma: PrismaClient,
  userId: number,
  electionId: number,
  electionTitle: string,
): Promise<void> {
  await createNotification(prisma, {
    userId,
    type: NotificationType.BALLOT_CONFIRMED,
    title: "Vote Cast Successfully",
    body: `Your vote for "${electionTitle}" has been recorded. Use your token to verify your ballot after the election ends.`,
    metadata: { electionId },
  });
}

/**
 * Notifies a student that they have been added to a club.
 */
export async function notifyMemberAdded(
  prisma: PrismaClient,
  studentId: number,
  clubId: number,
  clubName: string,
): Promise<void> {
  await createNotification(prisma, {
    userId: studentId,
    type: NotificationType.MEMBER_ADDED,
    title: "Club Membership",
    body: `You have been added as a member of "${clubName}".`,
    metadata: { clubId },
  });
}
