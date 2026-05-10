import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import addClubMembership from "./routes/add-club-membership";
import createEscalation from "./routes/create-escalation";
import deleteClubMembership from "./routes/delete-club-membership";
import getClub from "./routes/get-club";
import getClubMembership from "./routes/get-club-membership";
import getClubMemberships from "./routes/get-club-memberships";
import getClubs from "./routes/get-clubs";
import updateClub from "./routes/update-club";
import updateClubMembership from "./routes/update-club-membership";

export const clubRoutes = [getClubMembership] as const;

const clubs = new OpenAPIHono()
	.openapiRoutes(clubRoutes)
	.use(databaseMiddleware)
	.use(authMiddleware)
	.use(requireAuth)

	.route("/", getClubs)
	.route("/:clubId", getClub)
	.route("/:clubId", updateClub)

	.route("/:clubId/members", getClubMemberships)
	.route("/:clubId/members", addClubMembership)
	.route("/:clubId/members/:studentId", updateClubMembership)
	.route("/:clubId/members/:studentId", deleteClubMembership)

	.route("/:clubId/escalations", createEscalation);

export default clubs;
