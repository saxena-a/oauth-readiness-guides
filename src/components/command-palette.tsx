"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { z } from "zod";
import { formatDuration } from "@/lib/format";
import { GuideSummaryViewSchema, type GuideSummaryView } from "@/lib/guide-summary";
import { rankGuides } from "@/lib/search";
import { Monogram } from "./monogram";

const GuideListSchema = z.object({ guides: z.array(GuideSummaryViewSchema) });

type Item =
  | { kind: "guide"; guide: GuideSummaryView }
  | { kind: "generate"; query: string }
  | { kind: "page"; href: string; label: string; hint: string };

const PAGES: Item[] = [
  { kind: "page", href: "/mcp", label: "Connect the MCP server", hint: "Claude, Cursor, VS Code" },
  { kind: "page", href: "/how-it-works", label: "How it works", hint: "Evidence and scoring" },
];

type Load = "idle" | "loading" | "ready" | "failed";

export function CommandPalette() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [guides, setGuides] = useState<GuideSummaryView[]>([]);
  const [load, setLoad] = useState<Load>("idle");

  const open = useCallback(() => {
    dialog.current?.showModal();
    input.current?.select();
    if (load === "idle" || load === "failed") {
      setLoad("loading");
      fetch("/api/guides")
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((body: unknown) => {
          const parsed = GuideListSchema.safeParse(body);
          if (!parsed.success) throw parsed.error;
          setGuides(parsed.data.guides);
          setLoad("ready");
        })
        .catch(() => setLoad("failed"));
    }
  }, [load]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const typing =
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName));
      const commandK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      // The home page's own search box claims "/" there.
      const slash = event.key === "/" && !typing && document.getElementById("app-input") === null;
      if (!commandK && !slash) return;
      event.preventDefault();
      if (dialog.current?.open) dialog.current.close();
      else open();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const trimmed = query.trim();
  const allMatches = rankGuides(guides, trimmed, Number.POSITIVE_INFINITY);
  const matches = allMatches.slice(0, 8);
  const exact = matches.some((guide) => guide.name.toLowerCase() === trimmed.toLowerCase());
  const items: Item[] = [
    ...matches.map((guide): Item => ({ kind: "guide", guide })),
    ...(trimmed !== "" && !exact ? [{ kind: "generate", query: trimmed } as const] : []),
    ...(trimmed === "" ? PAGES : []),
  ];
  const selected = Math.min(active, Math.max(items.length - 1, 0));

  function choose(item: Item | undefined) {
    if (item === undefined) return;
    dialog.current?.close();
    setQuery("");
    setActive(0);
    if (item.kind === "guide") router.push(`/apps/${item.guide.slug}`);
    else if (item.kind === "generate")
      router.push(`/generate?input=${encodeURIComponent(item.query)}`);
    else router.push(item.href);
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((selected + step + items.length) % Math.max(items.length, 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(items[selected]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-keyshortcuts="Meta+K Control+K"
        className="group flex h-9 w-full items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-sm text-zinc-500 transition-colors hover:border-zinc-300 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 sm:w-64"
      >
        <SearchIcon />
        <span className="flex-1 text-left">Search guides</span>
        <kbd className="hidden items-center gap-0.5 font-mono text-[11px] text-zinc-400 sm:flex">
          <span className="rounded-sm border border-zinc-200 bg-white px-1">⌘</span>
          <span className="rounded-sm border border-zinc-200 bg-white px-1">K</span>
        </kbd>
      </button>

      <dialog
        ref={dialog}
        aria-label="Search guides"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
        className="m-0 mx-auto mt-[12vh] w-[min(40rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-lg border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl shadow-zinc-900/20 backdrop:bg-zinc-950/30 backdrop:backdrop-blur-[2px] open:animate-pop"
      >
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4">
          <SearchIcon />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items.length > 0 ? `${listId}-${selected}` : undefined}
            aria-autocomplete="list"
            aria-label="Search guides or name a new app"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Search guides, or name any app…"
            maxLength={200}
            spellCheck={false}
            autoComplete="off"
            className="h-14 min-w-0 flex-1 bg-transparent text-base placeholder:text-zinc-400 focus:outline-none"
          />
          <kbd className="rounded-sm border border-zinc-200 px-1.5 font-mono text-[11px] text-zinc-400">
            esc
          </kbd>
        </div>

        <ul
          id={listId}
          role="listbox"
          aria-label="Results"
          className="max-h-[50vh] overflow-y-auto p-2"
        >
          {items.map((item, index) => (
            <li
              key={itemKey(item)}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selected}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(item)}
              className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-sm ${
                index === selected ? "bg-accent-soft text-zinc-950" : "text-zinc-700"
              }`}
            >
              <ItemRow item={item} />
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-xs text-zinc-500">
          <span aria-live="polite">
            {paletteStatus(load, trimmed, allMatches.length, guides.length)}
          </span>
          <span className="hidden gap-3 sm:flex">
            <span>↑↓ to move</span>
            <span>↵ to open</span>
          </span>
        </div>
      </dialog>
    </>
  );
}

function ItemRow({ item }: { item: Item }) {
  if (item.kind === "guide") {
    const { guide } = item;
    return (
      <>
        <Monogram name={guide.name} />
        <span className="min-w-0 flex-1 truncate font-medium">{guide.name}</span>
        <span className="hidden text-xs text-zinc-500 sm:inline">
          Dev {formatDuration(guide.devTime)}
          {guide.devTime.basis === "estimate" ? " est." : ""} · Prod{" "}
          {formatDuration(guide.productionTime)}
          {guide.productionTime.basis === "estimate" ? " est." : ""}
        </span>
        <span className="label-mono text-zinc-500">{guide.difficultyLabel}</span>
      </>
    );
  }
  if (item.kind === "generate") {
    return (
      <>
        <span
          aria-hidden="true"
          className="flex size-7 items-center justify-center rounded-sm bg-accent text-white"
        >
          +
        </span>
        <span className="min-w-0 flex-1 truncate">
          Research <span className="font-medium text-zinc-950">“{item.query}”</span> and write a new
          guide
        </span>
        <span className="label-mono text-accent">1–4 min</span>
      </>
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        className="flex size-7 items-center justify-center rounded-sm border border-zinc-200 font-mono text-xs text-zinc-500"
      >
        →
      </span>
      <span className="flex-1 font-medium">{item.label}</span>
      <span className="text-xs text-zinc-500">{item.hint}</span>
    </>
  );
}

// One status line, shown and announced, so the counts can never disagree.
function paletteStatus(load: Load, query: string, matched: number, total: number): string {
  if (load === "loading" || load === "idle") return "Loading guides…";
  if (load === "failed") return "Guides could not be loaded. Close and reopen to retry.";
  if (query === "") return `${total} guides · type to search`;
  if (matched === 0) return `No guide for “${query}” yet`;
  return `${matched} of ${total} guides match`;
}

function itemKey(item: Item): string {
  if (item.kind === "guide") return `guide:${item.guide.slug}`;
  if (item.kind === "generate") return "generate";
  return `page:${item.href}`;
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4 shrink-0 text-zinc-400"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" strokeLinecap="round" />
    </svg>
  );
}
