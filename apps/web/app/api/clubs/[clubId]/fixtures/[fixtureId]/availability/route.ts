import { AVAILABILITY_RESPONSES, getDb, saveFixtureAvailability } from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../../lib/club-write-http";

export async function PUT(req: Request, { params }: { params: { clubId: string; fixtureId: string } }) {
  return withClubAccess(params.clubId, ["fixtures.view"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const value = (body.value as { response?: unknown } | null)?.response;
    const response = AVAILABILITY_RESPONSES.find((candidate) => candidate === value);
    if (!response || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.fixtureId)) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }

    const result = await saveFixtureAvailability(getDb(), {
      clubId,
      fixtureId: params.fixtureId,
      userId: user.id,
      response,
    });
    if (!result.ok) {
      return Response.json({ error: result.code }, { status: result.code === "not_found" ? 404 : 409 });
    }
    return Response.json({ ok: true });
  });
}
