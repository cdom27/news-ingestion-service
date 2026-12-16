import { Hono } from "hono";
import { readFile } from "node:fs/promises";
import {
  isIngestionRunning,
  loadDashboardData,
  startIngestionRun,
} from "./ingestion/run";
import { LandingView } from "./views/landing";

const app = new Hono();

app.get("/styles.css", async (c) => {
  const stylesheet = await readFile(
    new URL("../public/styles.css", import.meta.url),
    "utf8",
  );
  return c.body(stylesheet, 200, {
    "Content-Type": "text/css; charset=utf-8",
    "Cache-Control": "no-cache",
  });
});

app.get("/", async (c) => {
  try {
    const dashboard = await loadDashboardData();
    return c.html(<LandingView {...dashboard} />);
  } catch (error) {
    console.error("Unable to load ingestion dashboard:", error);
    return c.html(
      <LandingView
        feeds={[]}
        runs={[]}
        items={[]}
        running={isIngestionRunning()}
        error={error instanceof Error ? error.message : String(error)}
      />,
      500,
    );
  }
});

app.post("/ingestion/run", async (c) => {
  try {
    await startIngestionRun();
  } catch (error) {
    console.error("Unable to start ingestion run:", error);
  }
  return c.redirect("/", 303);
});

export default app;
