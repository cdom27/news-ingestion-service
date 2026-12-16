type Feed = {
  id: string;
  name: string;
  feedUrl: string;
  enabled: boolean;
  lastSuccessAt: Date | null;
  lastError: string | null;
};
type Run = {
  id: string;
  status: string;
  createdAt: Date;
  itemsDiscovered: number;
  articlesStored: number;
  duplicates: number;
  itemsSkipped: number;
  itemsFailed: number;
  entitiesCompleted: number;
  entitiesFailed: number;
};
type Item = {
  id: string;
  title: string;
  url: string;
  status: string;
  textSource: string | null;
  error: string | null;
  createdAt: Date;
  sourceName: string;
  articleId: string | null;
  entityStatus: string | null;
  runId: string;
};

type LandingViewProps = {
  feeds: Feed[];
  runs: Run[];
  items: Item[];
  running: boolean;
  error?: string | null;
};

function dateLabel(date: Date | null) {
  return date
    ? date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })
    : "Never";
}

function Status({ value }: { value: string | null }) {
  const style =
    value === "completed" || value === "stored"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
      : value === "failed"
        ? "bg-rose-50 text-rose-700 ring-rose-600/20"
        : value === "duplicate" || value === "skipped"
          ? "bg-amber-50 text-amber-800 ring-amber-600/20"
          : "bg-slate-100 text-slate-600 ring-slate-500/20";
  return (
    <span
      class={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ring-inset ${style}`}
    >
      {value ?? "not run"}
    </span>
  );
}

export function LandingView({
  feeds,
  runs,
  items,
  running,
  error,
}: LandingViewProps) {
  const latestRun = runs[0];
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {running && <meta http-equiv="refresh" content="5" />}
        <title>News ingestion pipeline</title>
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body class="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        <main class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <header class="flex flex-col gap-5 border-b border-slate-200 pb-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p class="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
                Self-hosted · Ollama
              </p>
              <h1 class="mt-2 text-3xl font-semibold tracking-tight">
                News ingestion pipeline
              </h1>
              <p class="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Collect RSS articles, fill missing article text with
                Readability, and extract entities locally.
              </p>
            </div>
            <form method="post" action="/ingestion/run">
              <button
                disabled={running || feeds.length === 0}
                class="inline-flex min-h-11 items-center justify-center rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {running ? "Ingestion running…" : "Run ingestion now"}
              </button>
            </form>
          </header>

          {error && (
            <div
              role="alert"
              class="mt-6 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              Could not load pipeline data: {error}
            </div>
          )}

          <section class="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="rounded-xl border border-slate-200 bg-white p-5">
              <p class="text-sm text-slate-500">Feeds enabled</p>
              <p class="mt-2 text-3xl font-semibold">
                {feeds.filter((feed) => feed.enabled).length}
                <span class="ml-1 text-base font-normal text-slate-400">
                  / {feeds.length}
                </span>
              </p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-white p-5">
              <p class="text-sm text-slate-500">Latest run</p>
              <p class="mt-2 text-lg font-semibold capitalize">
                {running ? "Running" : (latestRun?.status ?? "No runs yet")}
              </p>
              <p class="mt-1 text-xs text-slate-500">
                {latestRun ? dateLabel(latestRun.createdAt) : ""}
              </p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-white p-5">
              <p class="text-sm text-slate-500">Articles stored · latest run</p>
              <p class="mt-2 text-3xl font-semibold">
                {latestRun?.articlesStored ?? 0}
              </p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-white p-5">
              <p class="text-sm text-slate-500">
                Entity extraction · latest run
              </p>
              <p class="mt-2 text-3xl font-semibold">
                {latestRun?.entitiesCompleted ?? 0}
                <span class="ml-2 text-sm font-normal text-rose-700">
                  {latestRun?.entitiesFailed
                    ? `${latestRun.entitiesFailed} failed`
                    : ""}
                </span>
              </p>
            </div>
          </section>

          <section class="mt-8">
            <div class="mb-3 flex items-end justify-between">
              <div>
                <h2 class="text-lg font-semibold">Feeds</h2>
                <p class="text-sm text-slate-500">
                  Last successful fetch and most recent feed error.
                </p>
              </div>
            </div>
            <div class="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-slate-200 text-sm">
                  <thead class="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th class="px-4 py-3">Source</th>
                      <th class="px-4 py-3">Status</th>
                      <th class="px-4 py-3">Last success</th>
                      <th class="px-4 py-3">Latest error</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    {feeds.map((feed) => (
                      <tr key={feed.id}>
                        <td class="px-4 py-3">
                          <a
                            class="font-medium text-sky-800 hover:underline"
                            href={feed.feedUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {feed.name}
                          </a>
                          <div class="mt-1 max-w-sm truncate text-xs text-slate-400">
                            {feed.feedUrl}
                          </div>
                        </td>
                        <td class="px-4 py-3">
                          <Status
                            value={
                              feed.enabled
                                ? feed.lastError
                                  ? "failed"
                                  : "enabled"
                                : "disabled"
                            }
                          />
                        </td>
                        <td class="whitespace-nowrap px-4 py-3 text-slate-600">
                          {dateLabel(feed.lastSuccessAt)}
                        </td>
                        <td class="max-w-md px-4 py-3 text-xs text-rose-700">
                          {feed.lastError ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section class="mt-8">
            <div class="mb-3">
              <h2 class="text-lg font-semibold">Recent feed items</h2>
              <p class="text-sm text-slate-500">
                Article storage and entity extraction are shown independently.
              </p>
            </div>
            <div class="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-slate-200 text-sm">
                  <thead class="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th class="px-4 py-3">Article</th>
                      <th class="px-4 py-3">Source</th>
                      <th class="px-4 py-3">Ingestion</th>
                      <th class="px-4 py-3">Entity extraction</th>
                      <th class="px-4 py-3">Text source</th>
                      <th class="px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    {items.map((item) => (
                      <tr key={item.id} class="align-top">
                        <td class="max-w-sm px-4 py-3">
                          <a
                            class="line-clamp-2 font-medium text-slate-900 hover:text-sky-800"
                            href={item.url || undefined}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {item.title}
                          </a>
                          <div class="mt-1 text-xs text-slate-400">
                            {dateLabel(item.createdAt)}
                          </div>
                        </td>
                        <td class="whitespace-nowrap px-4 py-3 text-slate-600">
                          {item.sourceName}
                        </td>
                        <td class="px-4 py-3">
                          <Status value={item.status} />
                        </td>
                        <td class="px-4 py-3">
                          <Status value={item.entityStatus} />
                        </td>
                        <td class="whitespace-nowrap px-4 py-3 text-slate-600">
                          {item.textSource ?? "—"}
                        </td>
                        <td class="max-w-sm px-4 py-3 text-xs text-rose-700">
                          {item.error ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {items.length === 0 && (
                <p class="p-8 text-center text-sm text-slate-500">
                  No feed items yet. Run ingestion to get started.
                </p>
              )}
            </div>
          </section>

          <section class="mt-8">
            <h2 class="mb-3 text-lg font-semibold">Recent runs</h2>
            <div class="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table class="min-w-full divide-y divide-slate-200 text-sm">
                <thead class="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th class="px-4 py-3">Started</th>
                    <th class="px-4 py-3">Status</th>
                    <th class="px-4 py-3">Found</th>
                    <th class="px-4 py-3">Stored</th>
                    <th class="px-4 py-3">Duplicates</th>
                    <th class="px-4 py-3">Skipped / failed</th>
                    <th class="px-4 py-3">Entities completed / failed</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  {runs.map((run) => (
                    <tr key={run.id}>
                      <td class="whitespace-nowrap px-4 py-3">
                        {dateLabel(run.createdAt)}
                      </td>
                      <td class="px-4 py-3">
                        <Status value={run.status} />
                      </td>
                      <td class="px-4 py-3">{run.itemsDiscovered}</td>
                      <td class="px-4 py-3">{run.articlesStored}</td>
                      <td class="px-4 py-3">{run.duplicates}</td>
                      <td class="px-4 py-3">
                        {run.itemsSkipped} / {run.itemsFailed}
                      </td>
                      <td class="px-4 py-3">
                        {run.entitiesCompleted} / {run.entitiesFailed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {runs.length === 0 && (
                <p class="p-6 text-sm text-slate-500">No runs recorded.</p>
              )}
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
