import { signInAnonymously, type Auth, type User } from "firebase/auth";
import {
  Timestamp,
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { MAX_RPM, MIN_RPM, TOTAL_DURATION_SECONDS } from "@/lib/speedProfile";
import { getFirebaseServices } from "./config";

export type ReadingEvent = "pause" | "complete";

export interface ReadingRecord {
  id: string;
  rpm: number;
  elapsedSeconds: number;
  event: ReadingEvent;
  createdAt: Date | null;
}

export interface SaveReadingInput {
  rpm: number;
  elapsedSeconds: number;
  event: ReadingEvent;
}

export type SaveReadingResult =
  | { ok: true; reading: ReadingRecord }
  | { ok: false; reason: "unconfigured" | "error" };

export type FetchReadingsResult =
  | { ok: true; readings: ReadingRecord[] }
  | { ok: false; reason: "unconfigured" | "error"; readings: [] };

const WRITE_TIMEOUT_MS = 10000;
const READ_TIMEOUT_MS = 10000;
export const RECENT_READINGS_LIMIT = 10;

let authInFlight: Promise<User> | null = null;

async function ensureAnonymousUser(auth: Auth): Promise<User> {
  if (auth.currentUser) {
    return auth.currentUser;
  }

  if (!authInFlight) {
    authInFlight = signInAnonymously(auth)
      .then((credential) => credential.user)
      .finally(() => {
        authInFlight = null;
      });
  }

  return authInFlight;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error("Firebase request timed out."));
    }, timeoutMs);

    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function sanitizeRpm(rpm: number): number {
  const rounded = Math.round(rpm);
  if (!Number.isFinite(rounded) || rounded < MIN_RPM) {
    return MIN_RPM;
  }
  if (rounded > MAX_RPM) {
    return MAX_RPM;
  }
  return rounded;
}

function sanitizeElapsedSeconds(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
    return 0;
  }
  if (elapsedSeconds > TOTAL_DURATION_SECONDS) {
    return TOTAL_DURATION_SECONDS;
  }
  return Number(elapsedSeconds.toFixed(3));
}

function toReadingDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (value instanceof Date) {
    return value;
  }
  return null;
}

export async function saveReading(input: SaveReadingInput): Promise<SaveReadingResult> {
  const services = getFirebaseServices();
  if (!services) {
    return { ok: false, reason: "unconfigured" };
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { ok: false, reason: "error" };
  }

  const rpm = sanitizeRpm(input.rpm);
  const elapsedSeconds = sanitizeElapsedSeconds(input.elapsedSeconds);
  const event: ReadingEvent = input.event;

  try {
    const operation = async () => {
      const user = await ensureAnonymousUser(services.auth);
      const readingsCol = collection(services.db, "users", user.uid, "readings");
      const docRef = await addDoc(readingsCol, {
        rpm,
        elapsedSeconds,
        event,
        createdAt: serverTimestamp(),
      });
      return docRef.id;
    };

    const id = await withTimeout(operation(), WRITE_TIMEOUT_MS);

    return {
      ok: true,
      reading: {
        id,
        rpm,
        elapsedSeconds,
        event,
        createdAt: new Date(),
      },
    };
  } catch {
    return { ok: false, reason: "error" };
  }
}

export async function fetchRecentReadings(
  maxCount: number = RECENT_READINGS_LIMIT
): Promise<FetchReadingsResult> {
  const services = getFirebaseServices();
  if (!services) {
    return { ok: false, reason: "unconfigured", readings: [] };
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { ok: false, reason: "error", readings: [] };
  }

  try {
    const operation = async () => {
      const user = await ensureAnonymousUser(services.auth);
      const readingsCol = collection(services.db, "users", user.uid, "readings");
      const recentQuery = query(
        readingsCol,
        orderBy("createdAt", "desc"),
        limit(maxCount)
      );
      const snapshot = await getDocs(recentQuery);

      const records: ReadingRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const event: ReadingEvent = data.event === "complete" ? "complete" : "pause";
        if (typeof data.rpm === "number" && typeof data.elapsedSeconds === "number") {
          records.push({
            id: docSnap.id,
            rpm: Math.round(data.rpm),
            elapsedSeconds: data.elapsedSeconds,
            event,
            createdAt: toReadingDate(data.createdAt),
          });
        }
      });

      return records;
    };

    const readings = await withTimeout(operation(), READ_TIMEOUT_MS);
    return { ok: true, readings };
  } catch {
    return { ok: false, reason: "error", readings: [] };
  }
}
