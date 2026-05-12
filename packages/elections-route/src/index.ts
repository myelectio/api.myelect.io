import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import castVote from "./routes/cast-vote";
import createCandidate from "./routes/create-candidate";
import createElection from "./routes/create-election";
import createPosition from "./routes/create-position";
import deleteCandidate from "./routes/delete-candidate";
import deleteElection from "./routes/delete-election";
import deletePosition from "./routes/delete-position";
import endElection from "./routes/end-election";
import getCandidates from "./routes/get-candidates";
import getCryptography from "./routes/get-cryptography";
import getDemographics from "./routes/get-demographics";
import getElection from "./routes/get-election";
import getElections from "./routes/get-elections";
import getPositions from "./routes/get-positions";
import getResults from "./routes/get-results";
import requestToken from "./routes/request-token";
import startElection from "./routes/start-election";
import updateCandidate from "./routes/update-candidate";
import updateElection from "./routes/update-election";
import updatePosition from "./routes/update-position";
import verifyBallot from "./routes/verify-ballot";

export const electionRoutes = [getElections, getElection] as const;

const elections = new OpenAPIHono()
	.openapiRoutes(electionRoutes)
	.use(databaseMiddleware)
	.use(authMiddleware)
	.use(requireAuth)

	.route("/", createElection)
	.route("/:electionId", updateElection)
	.route("/:electionId", deleteElection)
	.route("/:electionId/cryptography", getCryptography)
	.route("/:electionId/start", startElection)
	.route("/:electionId/end", endElection)
	.route("/:electionId/results", getResults)
	.route("/", getDemographics)

	.route("/:electionId/positions", getPositions)
	.route("/:electionId/positions", createPosition)
	.route("/:electionId/positions/:positionId", updatePosition)
	.route("/:electionId/positions/:positionId", deletePosition)

	.route("/:electionId/positions/:positionId/candidates", getCandidates)
	.route("/:electionId/positions/:positionId/candidates", createCandidate)
	.route(
		"/:electionId/positions/:positionId/candidates/:userId",
		updateCandidate,
	)
	.route(
		"/:electionId/positions/:positionId/candidates/:userId",
		deleteCandidate,
	)

	.route("/:electionId/request", requestToken)
	.route("/:electionId/cast", castVote)
	.route("/:electionId/verify", verifyBallot);

export default elections;
