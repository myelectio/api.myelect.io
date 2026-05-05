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

const elections = new OpenAPIHono<{ Bindings: CloudflareBindings }>();
elections.use(databaseMiddleware);
elections.use(authMiddleware);
elections.use(requireAuth);

elections.route("/", getElections);
elections.route("/", createElection);
elections.route("/", getElection);
elections.route("/", updateElection);
elections.route("/", deleteElection);
elections.route("/", startElection);
elections.route("/", endElection);
elections.route("/", getResults);

elections.route("/", getPositions);
elections.route("/", createPosition);
elections.route("/", updatePosition);
elections.route("/", deletePosition);

elections.route("/", getCandidates);
elections.route("/", createCandidate);
elections.route("/", updateCandidate);
elections.route("/", deleteCandidate);

elections.route("/", requestToken);
elections.route("/", castVote);
elections.route("/", verifyBallot);

export default elections;
