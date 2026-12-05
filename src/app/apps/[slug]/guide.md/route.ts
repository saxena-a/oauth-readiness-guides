import { connection } from "next/server";
import { guideToMarkdown } from "@/lib/markdown";
import { SlugSchema } from "@/lib/slug";
import { readGuide } from "@/server/store/cached-guides";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/apps/[slug]/guide.md">,
): Promise<Response> {
  await connection();
  const { slug } = await params;
  if (!SlugSchema.safeParse(slug).success) return notFound();

  const guide = await readGuide(slug);
  if (!guide.ok) return new Response("Guides are unavailable right now.\n", { status: 503 });
  if (guide.value === null) return notFound();

  return new Response(guideToMarkdown(guide.value), {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${slug}-oauth-guide.md"`,
    },
  });
}

function notFound(): Response {
  return new Response("Guide not found.\n", { status: 404 });
}
