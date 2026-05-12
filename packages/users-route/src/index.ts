import { OpenAPIHono } from "@hono/zod-openapi";
import getUser from "./routes/get-user";
import getUsers from "./routes/get-users";

export const userRoutes = [getUsers, getUser] as const;

const users = new OpenAPIHono().openapiRoutes(userRoutes);

export default users;
