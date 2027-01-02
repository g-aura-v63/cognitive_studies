import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { validProfile } from "./study";

function script() {
  const notes: string[] = [];
  const batchUpdate = vi.fn(({ requests }) => {
    notes.push(requests[0].appendCells.rows[0].values[0].note);
  });
  const book = {
    getId: () => "test-book",
    getSheetByName: (name: string) => ({
      getSheetId: () => name,
      getLastRow: () => notes.length + 1,
      getRange: () => ({
        getNotes: () => notes,
        getValues: () => [
          name === "All_Data"
            ? [
                "Timestamp",
                "Email",
                "Name",
                "Age",
                "Sex",
                "Consent_Accepted",
                "Recorded_RPM",
                "Recorded_Time",
              ]
            : ["Name", "Age", "Sex", "Email", "Recordings"],
        ],
      }),
    }),
  };
  const send = runInNewContext(readFileSync("Code.gs", "utf8") + "\ndoPost", {
    Sheets: { Spreadsheets: { batchUpdate } },
    SpreadsheetApp: { openById: () => book },
    LockService: {
      getScriptLock: () => ({ waitLock() {}, hasLock: () => false }),
    },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => "secret" }),
    },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (text: string) => ({
        setMimeType: () => JSON.parse(text).ok,
      }),
    },
  });
  const post = (fields: object) =>
    send({
      postData: {
        contents: JSON.stringify({
          secret: "secret",
          uid: "participant",
          email: "person@example.org",
          name: "=1+1",
          age: "60+",
          sex: "Female",
          timestamp: "2026-06-01T00:00:00.000Z",
          ...fields,
        }),
      },
    });
  return { post, batchUpdate };
}

describe("study data", () => {
  const consent = { action: "consent", id: "first" };
  const entry = {
    action: "record",
    id: "second",
    consentId: "first",
    rpm: 178.75,
    seconds: 15,
  };

  it("requires valid groups but accepts an empty name", () => {
    const valid = { name: "", age: "60+", sex: "Female" };
    for (const age of ["15–19", "60+"])
      expect(validProfile({ ...valid, age })).toBe(true);
    for (const age of ["0–4", "5–9", "10–14"])
      expect(validProfile({ ...valid, age })).toBe(false);
    expect(validProfile({ ...valid, age: "14" })).toBe(false);
    expect(validProfile({ ...valid, sex: "" })).toBe(false);
  });

  it("rejects untrusted requests and missing or mismatched consent", () => {
    const { post, batchUpdate } = script();
    expect(post({ ...consent, secret: "" })).toBe(false);
    expect(post(entry)).toBe(false);
    expect(post(consent)).toBe(true);
    expect(post({ ...entry, uid: "someone-else" })).toBe(false);
    expect(batchUpdate).toHaveBeenCalledTimes(1);
  });

  it("writes one consent and one atomic pair on replay, preserving literal user text", () => {
    const { post, batchUpdate } = script();
    for (const event of [consent, consent, entry, entry])
      expect(post(event)).toBe(true);
    expect(batchUpdate).toHaveBeenCalledTimes(2);
    expect(batchUpdate.mock.calls[0][0].requests).toHaveLength(1);
    const [master, summary] = batchUpdate.mock.calls[1][0].requests;
    expect(master.appendCells.rows[0].values).toHaveLength(8);
    expect(master.appendCells.rows[0].values[2].userEnteredValue).toEqual({
      stringValue: "=1+1",
    });
    expect(summary.appendCells.rows[0].values).toHaveLength(5);
    expect(
      summary.appendCells.rows[0].values[4].userEnteredValue.stringValue,
    ).toBe("178.750 RPM · 15.000 s");
  });
});
