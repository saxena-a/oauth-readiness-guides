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
      <div className="flex items-center gap-2 rounded-md border border-zinc-300 bg-white p-1.5 shadow-[0_1px_0_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] transition-shadow focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/10">
        <input
          id={INPUT_ID}
          name="input"
          type="text"
          required
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          placeholder="Any app: Slack, notion.so, Zoom…"
          aria-keyshortcuts="/"
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
        />
        <kbd
          aria-hidden="true"
          className="hidden rounded-sm border border-zinc-200 px-1.5 font-mono text-xs text-zinc-400 sm:block"
        >
          /
        </kbd>
        <button
          type="submit"
          className="rounded-sm bg-accent px-5 py-2.5 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-[#0006a8] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Get guide
        </button>
      </div>
      <ul aria-label="Examples" className="flex flex-wrap items-center justify-center gap-2">
        <li className="label-mono text-zinc-400">Try</li>
        {EXAMPLES.map((example) => (
          <li key={example}>
            <Link
              href={`/generate?input=${encodeURIComponent(example)}`}
              className="inline-block rounded-sm border border-zinc-200 bg-white px-2.5 py-1 text-sm text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {example}
            </Link>
          </li>
        ))}
      </ul>
    </form>
  );
}
