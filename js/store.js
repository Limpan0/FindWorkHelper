// All logik för ansökningarna. Filen rör aldrig sidan (DOM), så den går att testa i Node.
// Funktionerna ändrar aldrig listan de får in, utan returnerar en ny.

export const STATUSES = ["todo", "applied", "interview", "closed"];
// Nycklarna har kvar projektets första namn. Byts de hittar tavlan inte redan sparade ansökningar.
export const STORAGE_KEY = "jobbjakt";
export const BACKUP_KEY = "jobbjakt-backup";
export const EXPORT_KEY = "jobbjakt-exported";
export const INTRO_KEY = "jobbjakt-intro";
const DATA_VERSION = 1;
const REMIND_AFTER_DAYS = 14;

// Returnerar ett felmeddelande per ogiltigt fält. Ett tomt objekt betyder att allt är giltigt.
export function validate(fields) {
  const errors = {};

  if (!fields.company.trim()) errors.company = "Fyll i företag.";
  if (!fields.role.trim()) errors.role = "Fyll i roll.";
  if (fields.url.trim() && !isWebUrl(fields.url.trim())) {
    errors.url = "Länken måste börja med http:// eller https://.";
  }
  if (fields.date && !/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) {
    errors.date = "Datumet måste skrivas som ÅÅÅÅ-MM-DD.";
  }

  return errors;
}

export function addApplication(applications, fields, now = new Date()) {
  const application = {
    id: crypto.randomUUID(),
    ...cleanFields(fields),
    status: fields.status,
    history: [{ status: fields.status, at: now.toISOString() }],
  };
  return [withAppliedDate(application, now), ...applications];
}

export function updateApplication(applications, id, fields, now = new Date()) {
  const updated = applications.map((application) =>
    application.id === id ? { ...application, ...cleanFields(fields) } : application
  );
  // Statusen byts av moveApplication, så att reglerna för en flytt bara finns på ett ställe.
  return moveApplication(updated, id, fields.status, now);
}

export function moveApplication(applications, id, status, now = new Date()) {
  const application = applications.find((item) => item.id === id);
  if (!application || application.status === status) return applications;

  const moved = {
    ...application,
    status,
    history: [...application.history, { status, at: now.toISOString() }],
  };
  // Det flyttade kortet läggs först, eftersom listans ordning är ordningen på tavlan.
  return [withAppliedDate(moved, now), ...removeApplication(applications, id)];
}

export function removeApplication(applications, id) {
  return applications.filter((application) => application.id !== id);
}

// Formatet är detsamma i localStorage och i exportfilen. Versionen gör att formatet kan ändras senare.
export function serialize(applications) {
  return JSON.stringify({ version: DATA_VERSION, applications }, null, 2);
}

// Tolkar sparad eller importerad text. Kastar ett fel om något är ogiltigt, så att vi aldrig får in halva datan.
export function parse(text) {
  const data = JSON.parse(text);
  if (data?.version !== DATA_VERSION || !Array.isArray(data.applications)) {
    throw new Error("Filen har fel format.");
  }
  if (!data.applications.every(isValidApplication)) {
    throw new Error("Filen innehåller en ogiltig ansökan.");
  }
  const ids = new Set(data.applications.map((application) => application.id));
  if (ids.size !== data.applications.length) {
    throw new Error("Filen innehåller samma ansökan flera gånger.");
  }
  return data.applications;
}

// storage är webbläsarens localStorage. Den skickas in så att testerna kan använda en låtsasvariant.
export function load(storage) {
  let text;
  try {
    text = storage.getItem(STORAGE_KEY);
  } catch {
    return { applications: [], problem: "unavailable" };
  }
  if (text === null) return { applications: [], problem: null };

  try {
    return { applications: parse(text), problem: null };
  } catch {
    const problem = backUp(text, storage) ? "corrupt" : "backup-failed";
    return { applications: [], problem };
  }
}

// Sparar undan oläsbar data innan nästa sparning skriver över den.
function backUp(text, storage) {
  try {
    storage.setItem(BACKUP_KEY, text);
    return true;
  } catch {
    return false;
  }
}

// Returnerar false om det inte gick att spara, till exempel för att lagringen är full eller blockerad.
export function save(applications, storage) {
  try {
    storage.setItem(STORAGE_KEY, serialize(applications));
    return true;
  } catch {
    return false;
  }
}

// Sparar när den senaste exporten gjordes. Går det inte kommer bara påminnelsen tidigare än den behöver.
export function saveExportDate(storage, now = new Date()) {
  try {
    storage.setItem(EXPORT_KEY, now.toISOString());
  } catch {
    // Användaren får redan en varning när ansökningarna inte går att spara.
  }
}

// Har man aldrig exporterat räknas tiden från den äldsta ansökan.
export function needsExportReminder(applications, storage, now = new Date()) {
  if (applications.length === 0) return false;

  let exportedAt;
  try {
    exportedAt = Date.parse(storage.getItem(EXPORT_KEY)); // NaN om inget är sparat
  } catch {
    return false;
  }
  const times = applications.flatMap(({ history }) => history.map((entry) => Date.parse(entry.at)));
  const since = exportedAt || Math.min(...times);
  const days = (now - since) / (24 * 60 * 60 * 1000);
  return days >= REMIND_AFTER_DAYS;
}

// Den som redan har sparade ansökningar behöver inget intro, även om det aldrig har visats.
export function isFirstVisit(storage) {
  try {
    return storage.getItem(STORAGE_KEY) === null && storage.getItem(INTRO_KEY) === null;
  } catch {
    return false;
  }
}

export function saveIntroSeen(storage) {
  try {
    storage.setItem(INTRO_KEY, "seen");
  } catch {
    // Då visas introt en gång till, vilket inte gör något.
  }
}

// Dagens datum som ÅÅÅÅ-MM-DD i lokal tid. toISOString() ger UTC och kan bli fel dag nära midnatt.
export function toDateString(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function cleanFields(fields) {
  return {
    company: fields.company.trim(),
    role: fields.role.trim(),
    url: fields.url.trim(),
    date: fields.date,
    notes: fields.notes.trim(),
  };
}

// En skickad ansökan utan datum får dagens datum.
function withAppliedDate(application, now) {
  if (application.status !== "applied" || application.date) return application;
  return { ...application, date: toDateString(now) };
}

function isWebUrl(text) {
  try {
    const { protocol } = new URL(text);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function isValidApplication(application) {
  if (!application) return false;

  const textFields = ["id", "company", "role", "url", "date", "notes"];
  if (!textFields.every((field) => typeof application[field] === "string")) return false;

  return (
    application.id !== "" &&
    STATUSES.includes(application.status) &&
    Object.keys(validate(application)).length === 0 &&
    Array.isArray(application.history) &&
    application.history.every(isValidHistoryEntry)
  );
}

function isValidHistoryEntry(entry) {
  return STATUSES.includes(entry?.status) && !Number.isNaN(Date.parse(entry.at));
}
