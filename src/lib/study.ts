import type { User } from "firebase/auth";

export const STUDY_TITLE = "Visual Perception Through Dynamic Color Wheel";

export const ages = [
  "15–19",
  "20–29",
  "30–39",
  "40–49",
  "50–59",
  "60+",
];
export const sexes = ["Female", "Male", "Intersex", "Prefer not to say"];
export type Profile = { name: string; age: string; sex: string };
export type Entry = {
  id: string;
  timestamp: string;
  rpm: number;
  seconds: number;
};

export function validProfile(p: Profile) {
  return (
    typeof p?.name === "string" &&
    p.name.length <= 100 &&
    ages.includes(p.age) &&
    sexes.includes(p.sex)
  );
}

export async function requestStudy(user: User, data: object) {
  const token = await user.getIdToken();
  const response = await fetch("/api/study", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(35000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.code || "study-" + response.status);
  }
  return response.json();
}
