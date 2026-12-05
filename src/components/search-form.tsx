import Link from "next/link";
import { SearchShortcut } from "./search-shortcut";

const EXAMPLES = ["GitHub", "Slack", "HubSpot", "notion.so"];
const INPUT_ID = "app-input";

export function SearchForm() {
  return (
    <form action="/generate" method="get" className="space-y-4">
      <SearchShortcut inputId={INPUT_ID} />
      <label htmlFor={INPUT_ID} className="sr-only">
        App name or website
      </label>
      <div className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm focus-within:border-zinc-400 focus-within:ring-4 focus-within:ring-zinc-900/5">
        <input
          id={INPUT_ID}
          name="input"
          type="text"
          required
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          placeholder="App name or website"
          aria-keyshortcuts="/"
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
        />
        <kbd
          aria-hidden="true"
          className="hidden rounded-md border border-zinc-200 px-1.5 font-mono text-xs text-zinc-400 sm:block"
        >
          /
        </kbd>
        <button
          type="submit"
          className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium whitespace-nowrap text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          Get guide
        </button>
      </div>
      <ul aria-label="Examples" className="flex flex-wrap justify-center gap-2">
        {EXAMPLES.map((example) => (
          <li key={example}>
            <Link
              href={`/generate?input=${encodeURIComponent(example)}`}
              className="inline-block rounded-full border border-zinc-200 bg-white px-3 py-1 text-sm text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              {example}
            </Link>
          </li>
        ))}
      </ul>
    </form>
  );
}
