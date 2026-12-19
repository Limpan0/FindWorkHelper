import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addApplication,
  isFirstVisit,
  load,
  moveApplication,
  needsExportReminder,
  parse,
  removeApplication,
  save,
  saveExportDate,
  saveIntroSeen,
  updateApplication,
  validate,
} from "../js/store.js";

const now = new Date(2026, 11, 19, 10, 0);
const fields = { company: "Företag AB", role: "Frontend", url: "", date: "", notes: "", status: "todo" };
const add = (list, extra = {}) => addApplication(list, { ...fields, ...extra }, now);

test("validate kräver företag och roll, även mot mellanslag", () => {
  assert.deepEqual(Object.keys(validate({ ...fields, company: "  ", role: "" })), ["company", "role"]);
  assert.deepEqual(validate(fields), {});
});
test("validate godtar bara http och https", () => {
  for (const url of ["javascript:alert(1)", "www.foretag.se", "ftp://a.se"]) assert.ok(validate({ ...fields, url }).url);
  for (const url of ["", "http://a.se", "https://a.se/jobb?id=1"]) assert.equal(validate({ ...fields, url }).url, undefined);
});
test("validate godtar tomt datum och ÅÅÅÅ-MM-DD", () => {
  assert.ok(validate({ ...fields, date: "19/12" }).date);
  assert.equal(validate({ ...fields, date: "2026-12-19" }).date, undefined);
});
test("ny ansökan hamnar överst, trimmad, med id och historik", () => {
  const [first, second] = add(add([]), { company: " Bolaget " });
  assert.equal(first.company, "Bolaget");
  assert.notEqual(first.id, second.id);
  assert.deepEqual(first.history, [{ status: "todo", at: now.toISOString() }]);
});
test("ny ansökan direkt i Skickad får dagens datum", () => {
  assert.equal(add([], { status: "applied" })[0].date, "2026-12-19");
});
test("flytt lägger kortet överst, fyller i datum och historik", () => {
  const list = add(add([]), { company: "Bolaget" });
  const moved = moveApplication(list, list[1].id, "applied", now);
  assert.equal(moved[0].id, list[1].id);
  assert.equal(moved[0].date, "2026-12-19");
  assert.deepEqual(moved[0].history.map((h) => h.status), ["todo", "applied"]);
  assert.equal(list[1].status, "todo"); // originalet är orört
});
test("flytt behåller ett befintligt datum", () => {
  const list = add([], { date: "2026-12-01" });
  assert.equal(moveApplication(list, list[0].id, "applied", now)[0].date, "2026-12-01");
});
test("flytt till samma kolumn eller med okänt id ändrar ingenting", () => {
  const list = add(add([]));
  assert.deepEqual(moveApplication(list, list[1].id, "todo", now), list);
  assert.deepEqual(moveApplication(list, "finns-inte", "applied", now), list);
});
test("ändring utan statusbyte behåller plats och historik", () => {
  const list = add(add([]));
  const updated = updateApplication(list, list[1].id, { ...fields, company: "Nytt" }, now);
  assert.equal(updated[1].company, "Nytt");
  assert.equal(updated[1].history.length, 1);
});
test("ändring med statusbyte följer samma regler som flytt", () => {
  const list = add(add([]));
  const updated = updateApplication(list, list[1].id, { ...fields, status: "applied" }, now);
  assert.equal(updated[0].id, list[1].id);
  assert.equal(updated[0].date, "2026-12-19");
  assert.equal(updated[0].history.length, 2);
});
test("ta bort tar bara bort rätt kort", () => {
  const list = add(add([]));
  assert.deepEqual(removeApplication(list, list[0].id), [list[1]]);
});

function fakeStorage(data = {}) {
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
}
const brokenStorage = {
  getItem() { throw new Error("blockerad"); },
  setItem() { throw new Error("full"); },
};

test("sparad data går att läsa tillbaka", () => {
  const storage = fakeStorage();
  const list = add([]);
  assert.equal(save(list, storage), true);
  assert.deepEqual(load(storage), { applications: list, problem: null });
});
test("tom lagring ger tom tavla utan problem", () => {
  assert.deepEqual(load(fakeStorage()), { applications: [], problem: null });
});
test("skadad data kopieras till backup", () => {
  const storage = fakeStorage({ jobbjakt: "{trasig" });
  assert.deepEqual(load(storage), { applications: [], problem: "corrupt" });
  assert.equal(storage.data["jobbjakt-backup"], "{trasig");
});
test("blockerad eller full lagring kraschar inte", () => {
  assert.deepEqual(load(brokenStorage), { applications: [], problem: "unavailable" });
  assert.equal(save([], brokenStorage), false);
});
test("parse avvisar ogiltiga filer", () => {
  const [app] = add([]);
  const file = (...applications) => JSON.stringify({ version: 1, applications });
  const invalid = [
    "inte json", "null", "[]", '{"version":1}',
    JSON.stringify({ version: 2, applications: [] }),
    file(null), file(app, app),
    file({ ...app, id: "" }), file({ ...app, company: "" }), file({ ...app, notes: 5 }),
    file({ ...app, url: "javascript:alert(1)" }), file({ ...app, status: "okänd" }),
    file({ ...app, history: undefined }), file({ ...app, history: [{ status: "okänd", at: "x" }] }),
  ];
  for (const text of invalid) assert.throws(() => parse(text), Error, text);
  assert.deepEqual(parse(file(app)), [app]);
});

test("misslyckad backup rapporteras och originalet är orört", () => {
  const storage = fakeStorage({ jobbjakt: "{trasig" });
  storage.setItem = () => { throw new Error("full"); };
  assert.deepEqual(load(storage), { applications: [], problem: "backup-failed" });
  assert.equal(storage.data.jobbjakt, "{trasig");
});

test("påminnelsen kommer två veckor efter senaste exporten", () => {
  const storage = fakeStorage();
  const list = add([]);
  const daysLater = (days) => new Date(2026, 11, 19 + days, 10, 0);

  // Utan export räknas tiden från det äldsta kortet.
  assert.equal(needsExportReminder(list, storage, daysLater(13)), false);
  assert.equal(needsExportReminder(list, storage, daysLater(14)), true);

  saveExportDate(storage, daysLater(14));
  assert.equal(needsExportReminder(list, storage, daysLater(27)), false);
  assert.equal(needsExportReminder(list, storage, daysLater(28)), true);
});
test("ingen påminnelse för tom tavla eller blockerad lagring", () => {
  assert.equal(needsExportReminder([], fakeStorage(), now), false);
  assert.equal(needsExportReminder(add([]), brokenStorage, new Date(2027, 5, 1)), false);
  saveExportDate(brokenStorage, now); // ska inte krascha
});

test("första besöket är när varken kort eller intro är sparat", () => {
  const storage = fakeStorage();
  assert.equal(isFirstVisit(storage), true);
  saveIntroSeen(storage);
  assert.equal(isFirstVisit(storage), false);

  assert.equal(isFirstVisit(fakeStorage({ jobbjakt: "{trasig" })), false);
  assert.equal(isFirstVisit(brokenStorage), false);
  saveIntroSeen(brokenStorage); // ska inte krascha
});
