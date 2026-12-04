import { connection } from "next/server";
import { listGuides } from "@/server/store/guides";

export async function GET(): Promise<Response> {
  await connection();
  const guides = await listGuides();
  if (!guides.ok) {
    return Response.json({ error: "Guides are unavailable right now." }, { status: 503 });
  }
  return Response.json({ guides: guides.value });
}
