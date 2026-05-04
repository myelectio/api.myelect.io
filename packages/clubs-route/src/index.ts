import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import addClubMembership from "./routes/add-club-membership";
import deleteClub from "./routes/delete-club";
import deleteClubMembership from "./routes/delete-club-membership";
import getClub from "./routes/get-club";
import getClubMemberships from "./routes/get-club-memberships";
import getClubs from "./routes/get-clubs";
import updateClub from "./routes/update-club";
import updateClubMembership from "./routes/update-club-membership";

const clubs = new OpenAPIHono();
clubs.use(databaseMiddleware);
clubs.use(authMiddleware);
clubs.use(requireAuth);
clubs.route("/", getClubs);
clubs.route("/:clubId", getClub);
clubs.route("/:clubId", updateClub);
clubs.route("/:clubId", deleteClub);
clubs.route("/:clubId/memberships", getClubMemberships);
clubs.route("/:clubId/memberships", addClubMembership);
clubs.route("/:clubId/memberships", updateClubMembership);
clubs.route("/:clubId/memberships", deleteClubMembership);

export default clubs;
