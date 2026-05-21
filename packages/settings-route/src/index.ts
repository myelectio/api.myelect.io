import { OpenAPIHono } from "@hono/zod-openapi";
import getAccessibility from "./routes/get-accessibility";
import getProfile from "./routes/get-profile";
import updateAccessibility from "./routes/update-accessibility";

const settings = new OpenAPIHono().openapiRoutes([
	getProfile,
	getAccessibility,
	updateAccessibility,
]);

export default settings;
