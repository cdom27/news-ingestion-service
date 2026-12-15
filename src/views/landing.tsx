export type LatestArticle = {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  publishedTime: Date;
};

type LandingViewProps = {
  latestArticles: LatestArticle[];
  hasDatabaseError: boolean;
};

export function LandingView({
  latestArticles,
  hasDatabaseError,
}: LandingViewProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>News ingestion database check</title>
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body class="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        <main class="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-20">
          <header class="border-b border-slate-200 pb-8">
            <p class="text-sm font-semibold uppercase tracking-[0.16em] text-sky-700">
              News ingestion
            </p>
            <h1 class="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Latest articles
            </h1>
            <p class="mt-3 text-slate-600">
              The three newest records, ordered by published time.
            </p>
          </header>

          {hasDatabaseError ? (
            <p
              role="alert"
              class="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800"
            >
              Could not load articles. Check the database connection and try
              again.
            </p>
          ) : latestArticles.length === 0 ? (
            <p class="mt-8 rounded-xl border border-slate-200 bg-white p-5 text-slate-600">
              No articles found in the database.
            </p>
          ) : (
            <ol class="mt-8 space-y-4">
              {latestArticles.map((article) => (
                <li
                  key={article.id}
                  class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                >
                  <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {article.sourceName}
                  </p>
                  <h2 class="mt-2 text-lg font-semibold leading-snug">
                    <a
                      class="text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-sky-800 hover:decoration-sky-700"
                      href={article.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {article.title}
                    </a>
                  </h2>
                  <time
                    class="mt-4 block font-mono text-xs tabular-nums text-slate-500"
                    dateTime={article.publishedTime.toISOString()}
                  >
                    {article.publishedTime.toISOString()}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </main>
      </body>
    </html>
  );
}
