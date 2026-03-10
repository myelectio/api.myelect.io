import { Hono } from "hono";
import auth from "./middlewares/auth";
import clubsApp from "./routes/clubs";
import electionsApp from "./routes/elections";
import profileApp from "./routes/profile";

const app = new Hono<{ Bindings: CloudflareBindings }>();
app.use(auth);
app.route("/clubs", clubsApp);
app.route("/elections", electionsApp);
app.route("/profile", profileApp);

export default app;
