import {
  ClubStatus,
  type DatabaseEnv,
  notifyMemberAdded,
  Prisma,
} from "@api.myelect.io/database-middleware";
import {
  ClubMembershipSchema,
  UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestParamSchema = z.object({
  clubId: ClubIdSchema,
});

const RequestJSONSchema = ClubMembershipSchema.omit({
  clubId: true,
});

const Response201JSONSchema = z.object({
  success: z.literal(true),
  data: ClubMembershipSchema.omit({ clubId: true, userId: true }).safeExtend({
    user: UserSchema,
  }),
});

const route = createRoute({
  operationId: "addClubMembership",
  summary: "Add club membership",
  description: "Adds a student as a club member.",
  tags: ["clubs"],
  method: "post",
  path: "/",
  request: {
    params: RequestParamSchema,
    body: {
      description: "Membership creation parameters",
      content: {
        "application/json": {
          schema: RequestJSONSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Club membership added.",
      content: {
        "application/json": {
          schema: Response201JSONSchema,
        },
      },
    },
    400: {
      description: "Election is not active.",
    },
    404: {
      description: "Club or student not found.",
    },
    409: {
      description: "Student is already a member of this club.",
    },
  },
});

const addClubMembership = new OpenAPIHono<DatabaseEnv>().openapi(
  route,
  async (c) => {
    const { clubId } = c.req.valid("param");
    const prisma = c.get("prisma");

    const body = await c.req.valid("json");

    const club = await prisma.club.findUnique({
      where: { id: clubId },
    });
    if (!club) return c.notFound();

    if (club.status === ClubStatus.INACTIVE) {
      return c.json({ message: "Cannot add members to an inactive club" }, 400);
    }

    try {
      const data = await prisma.clubMembership.create({
        data: {
          club: {
            connect: {
              id: clubId,
            },
          },
          user: {
            connect: {
              id: body.userId,
            },
          },
          role: body.role,
        },
        include: { user: true },
        omit: { clubId: true, userId: true },
      });
      await notifyMemberAdded(prisma, body.studentId, clubId, club.name);
      return c.json({ success: true, data }, 201);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError)
        switch (e.code) {
          case "P2002":
            return c.json(
              { message: "Student is already a member of this club" },
              409,
            );
          case "P2025":
            return c.notFound();
          default:
            throw e;
        }

      throw e;
    }
  },
);

export default addClubMembership;
