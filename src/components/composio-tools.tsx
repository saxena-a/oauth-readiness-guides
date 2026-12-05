"use client";

import { useDeferredValue, useState, type ReactNode } from "react";
import type { ComposioTool } from "@/lib/schema";
import { CopyButton } from "./copy-button";

const INITIAL_VISIBLE = 10;

// A toolkit's tools; each opens to its scopes and inputs. With a footer it is a
// short preview without a filter.
export function ComposioToolList({
  tools,
  footer,
}: {
  tools: readonly ComposioTool[];
  footer?: ReactNode;
}) {
  const preview = footer !== undefined;
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const deferred = useDeferredValue(query.trim().toLowerCase());
  const matches =
    deferred === ""
      ? tools
      : tools.filter((tool) =>
          `${tool.name} ${tool.slug} ${tool.description}`.toLowerCase().includes(deferred),
        );
  const visible =
    preview || showAll || deferred !== "" ? matches : matches.slice(0, INITIAL_VISIBLE);

  return (
    <div className="overflow-hidden rounded-md border border-zinc-200 bg-white">
      <div
        hidden={preview}
        className="flex flex-wrap items-center gap-3 border-b border-zinc-100 px-4 py-3"
      >
        <label htmlFor="tool-filter" className="sr-only">
          Filter tools
        </label>
        <input
          id="tool-filter"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Filter ${tools.length} tools by name, slug or description`}
          className="min-w-0 flex-1 rounded-sm border border-zinc-200 px-3 py-1.5 text-sm placeholder:text-zinc-400 focus:border-accent focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/10"
        />
        <p aria-live="polite" className="text-xs text-zinc-500">
          {deferred === "" ? `${tools.length} tools` : `${matches.length} of ${tools.length}`}
        </p>
      </div>
      {visible.length === 0 ? (
        <p className="px-4 py-6 text-sm text-zinc-600">No tools match “{query.trim()}”.</p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {visible.map((tool) => (
            <li key={tool.slug}>
              <ToolRow tool={tool} />
            </li>
          ))}
        </ul>
      )}
      {footer !== undefined ? (
        <div className="border-t border-zinc-100 px-4 py-3">{footer}</div>
      ) : visible.length < matches.length ? (
        <div className="border-t border-zinc-100 px-4 py-3">
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="text-sm font-medium text-zinc-700 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
          >
            Show all {matches.length} tools
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ToolRow({ tool }: { tool: ComposioTool }) {
  const required = tool.inputs.filter((input) => input.required).length;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-900">
        <span className="min-w-0 space-y-0.5">
          <span className="block text-sm font-medium text-zinc-900">{tool.name}</span>
          <span className="block font-mono text-xs break-all text-zinc-500">{tool.slug}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-zinc-500">
          {tool.inputs.length === 0
            ? "no inputs"
            : `${tool.inputs.length} ${tool.inputs.length === 1 ? "input" : "inputs"}${required > 0 ? `, ${required} required` : ""}`}
          <span aria-hidden="true" className="text-zinc-400 transition group-open:rotate-180">
            ⌄
          </span>
        </span>
      </summary>
      <div className="space-y-3 px-4 pb-4">
        {tool.description === "" ? null : (
          <p className="text-sm text-zinc-700">{tool.description}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={tool.slug} label="Copy slug" description={tool.slug} compact />
          {tool.scopes.map((scope) => (
            <span
              key={scope}
              className="rounded-sm border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700"
            >
              {scope}
            </span>
          ))}
        </div>
        {tool.inputs.length === 0 ? null : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Inputs for {tool.name}</caption>
              <thead className="text-xs text-zinc-500">
                <tr>
                  <th scope="col" className="py-1 pr-4 font-medium">
                    Input
                  </th>
                  <th scope="col" className="py-1 pr-4 font-medium">
                    Type
                  </th>
                  <th scope="col" className="py-1 font-medium">
                    Required
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {tool.inputs.map((input) => (
                  <tr key={input.name}>
                    <td className="py-1.5 pr-4 font-mono text-xs text-zinc-900">{input.name}</td>
                    <td className="py-1.5 pr-4 font-mono text-xs text-zinc-600">{input.type}</td>
                    <td className="py-1.5 text-xs text-zinc-700">
                      {input.required ? "Required" : "Optional"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </details>
  );
}
