import {
  type DatabaseEnv,
  ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { hashValue } from "../lib/crypto";
import { ElectionIdSchema } from "../schemas";

const route = createRoute({
  operationId: "verifyBallot",
  summary: "Verify ballot",
  description:
    "Allows a voter to verify their ballot after the election ends using their raw token. No authentication required — token is the only credential. Returns the voter's ballot with all votes for audit purposes.",
  tags: ["voting"],
  method: "get",
  path: "/",
  request: {
    params: z.object({
      electionId: ElectionIdSchema,
    }),
    query: z.object({
      token: z.string().nonempty("Voting token cannot be empty"),
    }),
  },
  responses: {
    200: {
      description: "Ballot verified successfully.",
      content: {
        "application/json": {
          schema: z.object({
            election: z.object({
              id: z.number().int(),
              title: z.string(),
            }),
            ballot: z.object({
              id: z.number().int(),
              votes: z.array(
                z.object({
                  positionId: z.number().int(),
                  candidateId: z.number().int(),
                  preference: z.number().int(),
                }),
              ),
            }),
          }),
        },
      },
    },
    400: {
      description: "Election has not ended yet.",
    },
    401: {
      description: "Invalid voting token.",
    },
    404: {
      description: "No vote has been cast with this token.",
    },
  },
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
  const prisma = c.get("prisma");
  const { token } = c.req.valid("query");

  const tokenHash = await hashValue(token);
  const session = await prisma.votingSession.findUnique({
    where: { tokenHash },
    include: {
      election: true,
      ballot: {
        include: {
          votes: {
            orderBy: [{ positionId: "asc" }, { preference: "asc" }],
          },
        },
      },
    },
  });

  if (!session) {
    return c.json({ message: "Invalid voting token" }, 401);
  }

  if (!session.usedAt || !session.ballot) {
    return c.json({ message: "No vote has been cast with this token" }, 404);
  }

  if (session.election.status !== ElectionStatus.ENDED) {
    return c.json(
      {
        message:
          "Ballot verification is only available after the election ends",
      },
      400,
    );
  }

  return c.json({
    election: {
      id: session.election.id,
      title: session.election.title,
    },
    ballot: {
      id: session.ballot.id,
      votes: session.ballot.votes.map((v) => ({
        positionId: v.positionId,
        candidateId: v.candidateId,
        preference: v.preference,
      })),
    },
  });
});
