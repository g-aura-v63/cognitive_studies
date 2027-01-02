import { validProfile, type Profile } from "@/lib/study";
import { getRpm, TOTAL_DURATION_SECONDS } from "@/lib/speedProfile";

const failure = (status: number, code?: string) =>
  Response.json({ ok: false, code }, { status });
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return failure(401);
  const data = await request.json().catch(() => null);
  if (!data?.action) return failure(400);
  try {
    const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const lookup = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + key,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: authorization.slice(7) }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!lookup.ok) return failure(401);
    const user = (await lookup.json()).users?.[0];
    if (
      !user?.localId ||
      user.disabled ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)
    )
      return failure(401);

    // Firestore applies owner-only rules to the participant's own ID token.
    const url =
      "https://firestore.googleapis.com/v1/projects/" +
      project +
      "/databases/(default)/documents/users/" +
      encodeURIComponent(user.localId);
    const headers = {
      Authorization: authorization,
      "Content-Type": "application/json",
    };
    if (data.action === "register") {
      if (!validProfile(data.profile)) return failure(400);
      const { name, age, sex } = data.profile;
      const fields = {
        name: { stringValue: name.trim() },
        age: { stringValue: age },
        sex: { stringValue: sex },
      };
      const result = await fetch(url + "?currentDocument.exists=false", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ fields }),
        signal: AbortSignal.timeout(5000),
      });
      return result.ok ? Response.json({ ok: true }) : failure(409);
    }
    const doc = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (doc.status === 404 && data.action === "profile")
      return Response.json({ profile: null });
    if (!doc.ok) return failure(502);
    const fields = (await doc.json()).fields;
    const profile: Profile = {
      name: fields.name.stringValue,
      sex: fields.sex.stringValue,
      age: fields.age.stringValue,
    };
    // Existing younger participants can see the eligibility message on sign-in.
    if (data.action === "profile") return Response.json({ profile });
    if (!validProfile(profile)) return failure(403);

    const { action, id, consentId, timestamp, rpm, seconds } = data;
    if (
      !["consent", "record", "backupConsent"].includes(action) ||
      typeof id !== "string" ||
      !uuid.test(id) ||
      typeof timestamp !== "string" ||
      !Number.isFinite(Date.parse(timestamp)) ||
      new Date(timestamp).toISOString() !== timestamp
    )
      return failure(400);
    if (
      action === "record" &&
      (typeof consentId !== "string" ||
        !uuid.test(consentId) ||
        !Number.isFinite(seconds) ||
        seconds < 0 ||
        seconds >= TOTAL_DURATION_SECONDS ||
        !Number.isFinite(rpm) ||
        Math.abs(rpm - getRpm(seconds)) > 1e-8)
    )
      return failure(400);

    if (action === "backupConsent") {
      const backup = await fetch(
        url + "/consents/" + id + "?currentDocument.exists=false",
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            fields: {
              accepted: { booleanValue: true },
              timestamp: { timestampValue: timestamp },
            },
          }),
          signal: AbortSignal.timeout(5000),
        },
      );
      if (backup.ok) return Response.json({ ok: true });
      return failure(502, "firestore-consent");
    }

    const endpoint = process.env.SHEETS_WEB_APP_URL?.trim();
    const secret = process.env.SHEETS_SECRET?.trim();
    if (!endpoint) return failure(503, "sheets-url-missing");
    if (!secret) return failure(503, "sheets-secret-missing");
    const result = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        secret,
        action,
        id,
        timestamp,
        ...profile,
        email: user.email,
        uid: user.localId,
        ...(action === "record" ? { consentId, rpm, seconds } : {}),
      }),
    });
    if (!result.ok) return failure(502, "sheets-access");
    const response = await result.json().catch(() => null);
    if (!response) return failure(502, "sheets-deployment");
    if (response.ok !== true) return failure(502, "sheets-rejected");
    return Response.json({ ok: true });
  } catch {
    return failure(502);
  }
}
