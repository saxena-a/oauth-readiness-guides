"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { checklistStorageKey, parseChecklist, serializeChecklist } from "@/lib/checklist";

const CHANGE_EVENT = "oauth-guides:checklist";

type Item = { id: string; content: ReactNode };

// Progress is kept in this browser only, so a developer can come back to it.
export function Checklist({ slug, items }: { slug: string; items: readonly Item[] }) {
  const key = checklistStorageKey(slug);
  const raw = useSyncExternalStore(
    subscribe,
    () => readStorage(key),
    () => null,
  );
  const checked = parseChecklist(raw);
  const done = items.filter((item) => checked.has(item.id)).length;

  function toggle(id: string) {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    writeStorage(key, serializeChecklist(next));
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-zinc-500" aria-live="polite">
        {done}/{items.length} done
      </p>
      <ul className="space-y-2">
        {items.map((item) => {
          const inputId = `req-${item.id}`;
          return (
            <li key={item.id} className="flex gap-2.5 text-sm text-zinc-800">
              <input
                type="checkbox"
                id={inputId}
                checked={checked.has(item.id)}
                onChange={() => toggle(item.id)}
                className="mt-0.5 size-4 shrink-0 accent-emerald-600"
              />
              <label
                htmlFor={inputId}
                className={checked.has(item.id) ? "text-zinc-500 line-through" : undefined}
              >
                {item.content}
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Storage can be disabled (private mode, policy); the checklist still works for this visit.
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
