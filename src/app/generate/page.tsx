import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GenerationView } from "@/components/generation-view";
import { EmptyNote } from "@/components/section";

export const metadata: Metadata = { title: "Generating guide" };

export default function GeneratePage({ searchParams }: PageProps<"/generate">) {
  return (
    <div className="mx-auto max-w-xl space-y-6 pt-6">
      <Suspense fallback={<EmptyNote>Starting…</EmptyNote>}>
        <Generation searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Generation({ searchParams }: Pick<PageProps<"/generate">, "searchParams">) {
  const { input } = await searchParams;
  const value = typeof input === "string" ? input.trim() : "";
  if (value === "") {
    return (
      <>
        <h1 className="text-2xl font-semibold">Nothing to generate</h1>
        <p>
          <Link href="/" className="text-sky-800 underline">
            Search for an app
          </Link>{" "}
          to start.
        </p>
      </>
    );
  }
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight break-words">{value}</h1>
      <GenerationView key={value} input={value} />
    </>
  );
}
