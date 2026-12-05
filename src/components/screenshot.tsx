"use client";

import Image from "next/image";
import { useRef, useState } from "react";

// A documentation screenshot served by this site's image route. Opens full size in
// a native <dialog>; hides itself if the vendor has since removed the image.
export function Screenshot({
  src,
  alt,
  sourceUrl,
}: {
  src: string;
  alt: string;
  sourceUrl: string | undefined;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [broken, setBroken] = useState(false);
  if (broken) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="group relative block aspect-[16/10] w-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
      >
        <Image
          src={src}
          alt={alt}
          fill
          unoptimized
          sizes="(min-width: 1024px) 320px, 100vw"
          onError={() => setBroken(true)}
          className="object-contain p-2 transition group-hover:scale-[1.02]"
        />
        <span className="absolute right-2 bottom-2 rounded-md bg-zinc-950/70 px-1.5 py-0.5 text-[11px] text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          Enlarge
        </span>
      </button>
      <dialog
        ref={dialog}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
        aria-label={alt}
        className="m-auto max-h-[92vh] w-fit max-w-[min(92vw,80rem)] min-w-[min(92vw,28rem)] overflow-hidden rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-zinc-950/70 backdrop:backdrop-blur-sm"
      >
        <div className="flex max-h-[78vh] items-center justify-center overflow-auto bg-zinc-100 p-4">
          {/* Natural size, capped to the viewport: small screenshots are never upscaled into blur. */}
          <Image
            src={src}
            alt={alt}
            width={1600}
            height={1000}
            unoptimized
            className="h-auto max-h-[72vh] w-auto max-w-full rounded-lg shadow-sm"
          />
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
          <p className="min-w-0 truncate text-zinc-700">{alt}</p>
          <div className="flex shrink-0 items-center gap-3">
            {sourceUrl === undefined ? null : (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="text-zinc-500 hover:text-zinc-950"
              >
                Source ↗
              </a>
            )}
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="rounded-lg border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
            >
              Close
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
