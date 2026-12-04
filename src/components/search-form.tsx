import Link from "next/link";

const EXAMPLES = ["GitHub", "Slack", "HubSpot", "notion.so"];

export function SearchForm() {
  return (
    <form action="/generate" method="get" className="space-y-2">
      <label htmlFor="app-input" className="block text-sm font-medium text-zinc-800">
        App name or website
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="app-input"
          name="input"
          type="text"
          required
          maxLength={200}
          autoComplete="off"
          placeholder="e.g. Gmail or https://www.hubspot.com"
          aria-describedby="app-input-hint"
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-900 placeholder:text-zinc-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        />
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 font-medium whitespace-nowrap text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          Get guide
        </button>
      </div>
      <p id="app-input-hint" className="text-sm text-zinc-600">
        Existing guides open instantly. New apps take about a minute to research.{" "}
        <span className="inline-flex flex-wrap gap-x-2">
          Try:
          {EXAMPLES.map((example) => (
            <Link
              key={example}
              href={`/generate?input=${encodeURIComponent(example)}`}
              className="text-sky-800 underline hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
            >
              {example}
            </Link>
          ))}
        </span>
      </p>
    </form>
  );
}
