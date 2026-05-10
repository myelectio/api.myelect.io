import { OpenAPIHono } from "@hono/zod-openapi";
import deleteEscalationRequest from "./routes/delete-escalation-request";
import getEscalationRequest from "./routes/get-escalation-request";
import getEscalationRequests from "./routes/get-escalation-requests";
import updateEscalationRequest from "./routes/update-escalation-request";

export const escalationRequestRoutes = [
	getEscalationRequests,
	getEscalationRequest,
	updateEscalationRequest,
	deleteEscalationRequest,
] as const;

const escalationRequests = new OpenAPIHono().openapiRoutes(
	escalationRequestRoutes,
);

export default escalationRequests;
