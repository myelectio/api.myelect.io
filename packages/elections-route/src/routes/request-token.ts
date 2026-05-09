import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
  ClubStatus,
  type DatabaseEnv,
  ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import * as z from "zod";
import { generateToken, hashValue, hashVoter } from "../lib/crypto";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
  electionId: ElectionIdSchema,
});

const Response200JSONSchema = z.object({
  success: z.literal(true),
  data: z.object({
    token: z.string(),
  }),
});

const route = createRoute({
  operationId: "requestVotingToken",
  summary: "Request voting token",
  description:
    "Generates a voting session token for the authenticated user. This is the last step where user identity is known. The raw token is returned once and cannot be recovered — the system only stores its hash. Requires: user is a club member, election is ACTIVE.",
  tags: ["voting"],
  method: "post",
  path: "/",
  request: {
    params: RequestParamSchema,
  },
  responses: {
    200: {
      description:
        "Voting token generated. Save this token — it cannot be recovered.",
      content: {
        "application/json": {
          schema: Response200JSONSchema,
        },
      },
    },
    400: {
      description: "Election is not active.",
    },
    403: {
      description: "You are not a member of this club.",
    },
    404: {
      description: "Election not found.",
    },
    409: {
      description: "Voting token already requested for this election.",
    },
  },
});

export default new OpenAPIHono<DatabaseEnv & RequireAuthEnv>().openapi(
  route,
  async (c) => {
    const prisma = c.get("prisma");
    const user = c.get("user");
    const { electionId } = c.req.valid("param");

    const election = await prisma.election.findUnique({
      where: { id: electionId },
      include: {
        club: {
          include: {
            memberships: { where: { userId: user.id } },
          },
        },
      },
    });
    if (!election) return c.notFound();

    if (election.club.status === ClubStatus.INACTIVE)
      return c.json({ message: "This club is currently inactive" }, 400);

    if (election.club.memberships.length === 0)
      return c.json({ message: "You are not a member of this club" }, 403);

    if (election.status !== ElectionStatus.ACTIVE)
      return c.json({ message: "Election is not active" }, 400);

    const voterHash = await hashVoter(electionId, user.id);
    const existing = await prisma.votingSession.findFirst({
      where: {
        electionId,
        voterHash,
      },
    });
    if (existing) {
      return c.json(
        {
          message:
            "You have already requested a voting token for this election",
        },
        409,
      );
    }

    const rawToken = generateToken();
    const tokenHash = await hashValue(rawToken);

    await prisma.$transaction([
      prisma.votingSession.create({
        data: {
          electionId: election.id,
          tokenHash,
          voterHash,
        },
      }),
      prisma.electionAttendance.create({
        data: {
          electionId: election.id,
          userId: user.id,
          voterHash,
        },
      }),
    ]);

    return c.json(
      {
        success: true,
        data: {
          token: rawToken,
        },
      },
      200,
    );
  },
);
