import {
  type DatabaseEnv,
  ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { BallotVoteSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { type VoteInput, validateVotes } from "../lib/ballot-utils";
import { hashValue } from "../lib/crypto";

const RequestJSONSchema = z.object({
  token: z.string().nonempty("Voting token cannot be empty"),
  votes: z.array(BallotVoteSchema).nonempty("Votes cannot be empty"),
});

const route = createRoute({
  operationId: "castVote",
  summary: "Cast vote",
  description:
    "Casts a vote using a raw token. No authentication required — token is the only credential. Validates all votes and submits atomically. No draft state — all positions must have valid votes. Token is marked as used after successful vote.",
  tags: ["voting"],
  method: "post",
  path: "/",
  request: {
    body: {
      content: {
        "application/json": {
          schema: RequestJSONSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Vote cast successfully.",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            ballotId: z.number().int(),
            submittedAt: z.date(),
          }),
        },
      },
    },
    400: {
      description: "Election is not active or invalid votes.",
    },
    401: {
      description: "Invalid voting token.",
    },
    409: {
      description: "Token has already been used.",
    },
  },
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
  const prisma = c.get("prisma");
  const { token, votes } = c.req.valid("json");

  const tokenHash = await hashValue(token);
  const session = await prisma.votingSession.findUnique({
    where: { tokenHash },
    include: {
      election: {
        include: {
          positions: { include: { candidates: true } },
        },
      },
    },
  });

  if (!session) {
    return c.json({ message: "Invalid voting token" }, 401);
  }

  if (session.usedAt) {
    return c.json({ message: "This token has already been used" }, 409);
  }

  if (session.election.status !== ElectionStatus.ACTIVE) {
    return c.json({ message: "Election is not active" }, 400);
  }

  const errors = validateVotes(session.election.positions, votes, "COMPLETE");
  if (errors.length > 0) {
    return c.json({ message: "Invalid votes", details: errors }, 400);
  }

  const now = new Date();

  const attendance = await prisma.electionAttendance.findFirst({
    where: { voterHash: session.voterHash },
  });

  if (!attendance) {
    return c.json({ message: "Voting session is corrupted" }, 500);
  }

  const [ballot] = await prisma.$transaction([
    prisma.ballot.create({
      data: {
        electionId: session.electionId,
        sessionId: session.id,
        submittedAt: now,
        votes: {
          create: votes.map((v: VoteInput) => ({
            positionId: v.positionId,
            candidateId: v.candidateId,
            preference: v.preference,
          })),
        },
      },
      include: { votes: true },
    }),
    prisma.electionAttendance.update({
      where: {
        electionId_userId: {
          electionId: attendance.electionId,
          userId: attendance.userId,
        },
      },
      data: {
        confirmedAt: now,
        voterHash: null,
      },
    }),
    prisma.votingSession.update({
      where: { id: session.id },
      data: { usedAt: now, voterHash: null },
    }),
  ]);

  return c.json(
    {
      message:
        "Vote cast successfully. Keep your token for ballot verification after the election ends.",
      ballotId: ballot.id,
      submittedAt: ballot.submittedAt,
    },
    201,
  );
});
