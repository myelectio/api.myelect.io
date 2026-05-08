import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import createBallot from "./routes/create-ballot";
import createCandidate from "./routes/create-candidate";
import createElection from "./routes/create-election";
import createPosition from "./routes/create-position";
import deleteCandidate from "./routes/delete-candidate";
import deleteElection from "./routes/delete-election";
import deletePosition from "./routes/delete-position";
import endElection from "./routes/end-election";
import getBallot from "./routes/get-ballot";
import getCandidates from "./routes/get-candidates";
import getDemographics from "./routes/get-demographics";
import getElection from "./routes/get-election";
import getElections from "./routes/get-elections";
import getPositions from "./routes/get-positions";
import getResults from "./routes/get-results";
import startElection from "./routes/start-election";
import submitBallot from "./routes/submit-ballot";
import updateBallot from "./routes/update-ballot";
import updateCandidate from "./routes/update-candidate";
import updateElection from "./routes/update-election";
import updatePosition from "./routes/update-position";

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
elections.route("/", getDemographics);

elections.route("/", getPositions);
elections.route("/", createPosition);
elections.route("/", updatePosition);
elections.route("/", deletePosition);

elections.route("/", getCandidates);
elections.route("/", createCandidate);
elections.route("/", updateCandidate);
elections.route("/", deleteCandidate);

elections.route("/", getBallot);
elections.route("/", createBallot);
elections.route("/", updateBallot);
elections.route("/", submitBallot);

export default elections;
