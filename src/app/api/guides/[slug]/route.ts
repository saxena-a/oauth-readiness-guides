import { connection } from "next/server";
import { SlugSchema } from "@/lib/slug";
import { readGuide } from "@/server/store/cached-guides";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/guides/[slug]">,
): Promise<Response> {
  await connection();
  const { slug } = await params;
  if (!SlugSchema.safeParse(slug).success) {
    return Response.json({ error: "Guide not found." }, { status: 404 });
  }

  const guide = await readGuide(slug);
  if (!guide.ok)
    return Response.json({ error: "Guides are unavailable right now." }, { status: 503 });
  if (guide.value === null) return Response.json({ error: "Guide not found." }, { status: 404 });
  return Response.json(guide.value);
}
