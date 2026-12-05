import { connection } from "next/server";
import { SlugSchema } from "@/lib/slug";
import { safeFetchImage } from "@/server/net/safe-fetch";
import { readGuide } from "@/server/store/cached-guides";

const IMAGE_ID = /^img-\d{1,3}$/;

// Serves a documentation screenshot recorded in the guide. Only URLs listed in the
// guide's own images can be fetched, so this is never an open proxy.
export async function GET(
  _request: Request,
  { params }: RouteContext<"/apps/[slug]/images/[imageId]">,
): Promise<Response> {
  await connection();
  const { slug, imageId } = await params;
  if (!SlugSchema.safeParse(slug).success || !IMAGE_ID.test(imageId)) return notFound();

  const guide = await readGuide(slug);
  if (!guide.ok) return new Response("Unavailable.\n", { status: 503 });
  const image = guide.value?.images.find((candidate) => candidate.id === imageId);
  if (image === undefined) return notFound();

  const fetched = await safeFetchImage(image.url);
  if (!fetched.ok || fetched.value.status !== 200) return notFound();

  return new Response(Buffer.from(fetched.value.bytes), {
    headers: {
      "content-type": fetched.value.contentType,
      "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
    },
  });
}

function notFound(): Response {
  return new Response("Image not found.\n", { status: 404 });
}
