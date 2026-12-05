import { readGuideList } from "@/server/store/cached-guides";

export async function GET(): Promise<Response> {
  const guides = await readGuideList();
  if (!guides.ok) {
    return Response.json({ error: "Guides are unavailable right now." }, { status: 503 });
  }
  return Response.json({ guides: guides.value });
}
