import { envelope, getSessionStore } from "@/agent/runtime";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const store = getSessionStore();
  const session = await store.get(id);

  if (!session) {
    return envelope(
      404,
      "This planner session could not be found.",
      "Start a new plan from the home page.",
    );
  }

  return Response.json({
    id: session.id,
    language: session.language,
    slots: session.slots,
    turns: session.turns,
  });
}
