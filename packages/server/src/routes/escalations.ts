import {
  type RequireAuthEnv,
  requireAuth,
  requireSuperAdmin,
} from "@api.myelect.io/auth-middleware";
import {
  type DatabaseEnv,
  EscalationStatus,
  MembershipRole,
} from "@api.myelect.io/database-middleware";
import { OpenAPIHono, z } from "@hono/zod-openapi";
import { notifyEscalationResolved } from "@/lib/notifications";

const escalationsRoute = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();

/**
 * Voter submits a request to become club admin.
 * Reason is required to give superadmin context for the decision.
 */
export const EscalationRequestCreateSchema = z.object({
  clubId: z.number().int().positive(),
  reason: z.string().min(1),
});

/**
 * Superadmin approves or rejects a pending request.
 */
export const EscalationRequestResolveSchema = z.object({
  status: z.enum([EscalationStatus.APPROVED, EscalationStatus.REJECTED]),
});

/**
 * GET /escalations
 * Superadmin only — returns all escalation requests.
 * Optionally filter by status via query param: ?status=PENDING
 */
escalationsRoute.get("/", requireAuth, requireSuperAdmin, async (c) => {
  const prisma = c.get("prisma");
  const status = c.req.query("status") as EscalationStatus | undefined;

  const requests = await prisma.escalationRequest.findMany({
    where: {
      ...(status && { status }),
    },
    include: {
      student: true,
      club: true,
      resolvedBy: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return c.json(requests);
});

/**
 * GET /escalations/me
 * Returns the authenticated user's own escalation requests.
 */
escalationsRoute.get("/me", requireAuth, async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");

  const requests = await prisma.escalationRequest.findMany({
    where: { studentId: user.id },
    include: { club: true, resolvedBy: true },
    orderBy: { createdAt: "desc" },
  });

  return c.json(requests);
});

/**
 * POST /escalations
 * Authenticated user submits a request to become admin of a club.
 * User must be an existing member of the club.
 * Only one pending request per user per club is allowed.
 * Body: { clubId: number, reason: string }
 */
escalationsRoute.post("/", requireAuth, async (c) => {
  const prisma = c.get("prisma");
  const user = c.get("user");

  const body = await c.req.json();
  const parsed = EscalationRequestCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: z.treeifyError(parsed.error) }, 400);
  }

  // Must be a club member to request escalation
  const membership = await prisma.clubMembership.findUnique({
    where: {
      clubId_studentId: {
        clubId: parsed.data.clubId,
        studentId: user.id,
      },
    },
  });
  if (!membership) {
    return c.json({ error: "You are not a member of this club" }, 403);
  }

  // Already an admin — no need to escalate
  if (membership.role === MembershipRole.ADMIN) {
    return c.json({ error: "You are already an admin of this club" }, 409);
  }

  // Block duplicate pending requests
  const existing = await prisma.escalationRequest.findUnique({
    where: {
      studentId_clubId: {
        studentId: user.id,
        clubId: parsed.data.clubId,
      },
    },
  });
  if (existing?.status === EscalationStatus.PENDING) {
    return c.json(
      { error: "You already have a pending escalation request for this club" },
      409,
    );
  }

  try {
    const request = await prisma.escalationRequest.create({
      data: {
        studentId: user.id,
        clubId: parsed.data.clubId,
        reason: parsed.data.reason,
        status: EscalationStatus.PENDING,
      },
      include: { club: true },
    });
    return c.json(request, 201);
  } catch {
    return c.json({ error: "Failed to create escalation request" }, 400);
  }
});

/**
 * POST /escalations/:requestId/approve
 * Superadmin approves a pending escalation request.
 * Automatically promotes the member to ADMIN role in the club.
 */
escalationsRoute.post(
  "/:requestId/approve",
  requireAuth,
  requireSuperAdmin,
  async (c) => {
    const prisma = c.get("prisma");
    const user = c.get("user");
    const requestId = parseInt(c.req.param("requestId"), 10);

    const request = await prisma.escalationRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) return c.notFound();

    if (request.status !== EscalationStatus.PENDING) {
      return c.json({ error: "Request has already been resolved" }, 409);
    }

    try {
      const [updated] = await prisma.$transaction([
        prisma.escalationRequest.update({
          where: { id: requestId },
          data: {
            status: EscalationStatus.APPROVED,
            resolvedById: user.id,
            resolvedAt: new Date(),
          },
          include: { student: true, club: true },
        }),
        prisma.clubMembership.update({
          where: {
            clubId_studentId: {
              clubId: request.clubId,
              studentId: request.studentId,
            },
          },
          data: { role: MembershipRole.ADMIN },
        }),
      ]);
      await notifyEscalationResolved(
        prisma,
        updated.id,
        updated.studentId,
        updated.club.name,
        true,
      );
      return c.json(updated);
    } catch {
      return c.json({ error: "Failed to approve escalation request" }, 400);
    }
  },
);

/**
 * POST /escalations/:requestId/reject
 * Superadmin rejects a pending escalation request.
 * Member role remains unchanged.
 */
escalationsRoute.post(
  "/:requestId/reject",
  requireAuth,
  requireSuperAdmin,
  async (c) => {
    const prisma = c.get("prisma");
    const user = c.get("user");
    const requestId = parseInt(c.req.param("requestId"), 10);

    const request = await prisma.escalationRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) return c.notFound();

    if (request.status !== EscalationStatus.PENDING) {
      return c.json({ error: "Request has already been resolved" }, 409);
    }

    try {
      const updated = await prisma.escalationRequest.update({
        where: { id: requestId },
        data: {
          status: EscalationStatus.REJECTED,
          resolvedById: user.id,
          resolvedAt: new Date(),
        },
        include: { student: true, club: true },
      });
      await notifyEscalationResolved(
        prisma,
        updated.id,
        updated.studentId,
        updated.club.name,
        false,
      );
      return c.json(updated);
    } catch {
      return c.json({ error: "Failed to reject escalation request" }, 400);
    }
  },
);

export default escalationsRoute;
