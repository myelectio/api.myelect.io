import { Hono } from "hono";

const clubsApp = new Hono();
clubsApp.get("/", (c) => {
    // TODO
    return c.notFound();
});

clubsApp.post("/", (c) => {
    // TODO
    return c.json({}, 400);
});

clubsApp.get("/:clubId", (c) => {
    // biome-ignore lint/correctness/noUnusedVariables: TODO
    const clubId = c.req.param("clubId");

    // TODO
    return c.notFound();
});

clubsApp.put("/:clubId", (c) => {
    // biome-ignore lint/correctness/noUnusedVariables: TODO
    const clubId = c.req.param("clubId");

    // TODO
    return c.json({}, 400);
});

clubsApp.delete("/:clubId", (c) => {
    // biome-ignore lint/correctness/noUnusedVariables: TODO
    const clubId = c.req.param("clubId");

    // TODO
    return c.notFound();
});

export default clubsApp;
