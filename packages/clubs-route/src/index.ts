import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import addClubMembership from "./routes/add-club-membership";
import approveEscalation from "./routes/approve-escalation";
import createEscalation from "./routes/create-escalation";
import deleteClub from "./routes/deactivate-club";
import deleteClubMembership from "./routes/delete-club-membership";
import getClub from "./routes/get-club";
import getClubMemberships from "./routes/get-club-memberships";
import getClubs from "./routes/get-clubs";
import getEscalations from "./routes/get-escalations";
import rejectEscalation from "./routes/reject-escalation";
import updateClub from "./routes/update-club";
import updateClubMembership from "./routes/update-club-membership";

const clubs = new OpenAPIHono()
	.use(databaseMiddleware)
	.use(authMiddleware)
	.use(requireAuth)

	.route("/", getClubs)
	.route("/:clubId", getClub)
	.route("/:clubId", updateClub)
	.route("/:clubId", deleteClub)

	.route("/:clubId/members", getClubMemberships)
	.route("/:clubId/members", addClubMembership)
	.route("/:clubId/members/:studentId", updateClubMembership)
	.route("/:clubId/members/:studentId", deleteClubMembership)

	.route("/:clubId/escalations", getEscalations)
	.route("/:clubId/escalations", createEscalation)
	.route("/:clubId/escalations/:requestId/approve", approveEscalation)
	.route("/:clubId/escalations/:requestId/reject", rejectEscalation);

export default clubs;
