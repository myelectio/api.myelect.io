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
import getCandidate from "./routes/get-candidate";
import getCandidates from "./routes/get-candidates";
import getCryptography from "./routes/get-cryptography";
import getElectionDemographics from "./routes/get-demographics";
import getElection from "./routes/get-election";
import getElections from "./routes/get-elections";
import getPosition from "./routes/get-position";
import getPositions from "./routes/get-positions";
import getResults from "./routes/get-results";
import getTimelineStatistics from "./routes/get-timeline-statistics";
import requestToken from "./routes/request-token";
import startElection from "./routes/start-election";
import updateCandidate from "./routes/update-candidate";
import updateElection from "./routes/update-election";
import updatePosition from "./routes/update-position";
import verifyBallot from "./routes/verify-ballot";

export const electionRoutes = [
	getElections,
	getElection,
	createElection,
	updateElection,
	deleteElection,

	getPositions,
	getPosition,
	createPosition,
	updatePosition,
	deletePosition,

	getCandidates,
	getCandidate,
	createCandidate,
	updateCandidate,
	deleteCandidate,

	getElectionDemographics,
	getTimelineStatistics,
] as const;

const elections = new OpenAPIHono()
	.openapiRoutes(electionRoutes)
	.use(databaseMiddleware)
	.use(authMiddleware)
	.use(requireAuth)

	.route("/:electionId/cryptography", getCryptography)
	.route("/:electionId/start", startElection)
	.route("/:electionId/end", endElection)
	.route("/:electionId/results", getResults)

	.route("/:electionId/request", requestToken)
	.route("/:electionId/cast", castVote)
	.route("/:electionId/verify", verifyBallot);

export default elections;
