# FindWorkHelper version 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En kanban-tavla i webbläsaren där David håller koll på sina jobbansökningar.

**Architecture:** `store.js` innehåller rena funktioner som tar en lista med ansökningar och returnerar en ny lista, plus läsning och skrivning mot `localStorage`. `board.js` ritar hela tavlan från listan och rapporterar händelser via callbacks. `main.js` äger listan och kopplar ihop delarna: ändra datan, spara, rita om.

**Tech Stack:** HTML, CSS, JavaScript (ES-moduler), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-19-findworkhelper-v1-design.md`

## Global Constraints

- Ren HTML, CSS och JavaScript. Inga ramverk, bibliotek eller byggsteg. Inga beroenden i `package.json`.
- Alla sökvägar är relativa.
- Senaste versionerna av Chrome, Edge, Firefox och Safari.
- Kod och variabelnamn på engelska, gränssnitt och kommentarer på svenska.
- `store.js` rör aldrig DOM.
- Text från användaren skrivs ut med `textContent`, aldrig `innerHTML`.
- Koden ska kunna förklaras av en junior på intervju: korta funktioner, inga smarta genvägar.

## Review Focus

1. Företag eller roll med bara mellanslag: räknas som saknat (Task 1).
2. Importfil med `javascript:`-länk, okänd status eller dubbla id:n: avvisas och befintlig data är orörd (Task 2).
3. Webbläsaren blockerar `localStorage` helt: tavlan startar ändå och ett meddelande visas (Task 2).
4. Kortet tas bort i en annan flik medan det redigeras: dialogen stannar öppen med texten kvar och ett meddelande visas (Task 5).
5. En fil eller markerad text dras in över tavlan: ingenting ändras (Task 4).

## Webbläsartest

Stegen märkta **Webbläsare** körs mot en lokal server (`python -m http.server 5500` i projektroten) i en riktig webbläsare. Automatisering, till exempel Playwright, installeras i en temporär mapp utanför projektet. Safari kan inte provas på Windows, så det rapporteras som oprovat.

---

### Task 1: Ansökningslogik i store.js

**Files:**
- Create: `package.json`, `js/store.js`
- Test: `tests/store.test.js`

**Interfaces:**
- Produces (`Application` är objektet i specens datamodell, `fields` är `{ company, role, url, date, notes, status }`):
  - `STATUSES: string[]` = `["todo", "applied", "interview", "closed"]`
  - `validate(fields) -> { company?, role?, url?, date? }`: felmeddelanden på svenska, tomt objekt om allt är giltigt
  - `addApplication(applications, fields, now = new Date()) -> Application[]`
  - `updateApplication(applications, id, fields, now = new Date()) -> Application[]`
  - `moveApplication(applications, id, status, now = new Date()) -> Application[]`
  - `removeApplication(applications, id) -> Application[]`

- [ ] **Step 1: Skapa repo och `package.json`**

Kör `git init -b main`. `package.json` innehåller bara `"type": "module"` och `"scripts": { "test": "node --test" }`. Committa spec, plan och `package.json`: `chore: add spec, plan and test setup`.

- [ ] **Step 2: Skriv testerna**

```js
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
```

- [ ] **Step 3: Kör `npm test`.** Förväntat: FAIL, `js/store.js` saknas.
- [ ] **Step 4: Implementera funktionerna i `js/store.js`**

Dagens datum är lokal tid, inte UTC. Länkar kontrolleras med `new URL()` och `protocol`. `updateApplication` använder `moveApplication` för statusbytet, så att reglerna bara finns på ett ställe.

- [ ] **Step 5: Kör `npm test`.** Förväntat: alla PASS.
- [ ] **Step 6: Commit** `feat: add application logic`

### Task 2: Spara, läsa och tolka data

**Files:**
- Modify: `js/store.js`
- Test: `tests/store.test.js`

**Interfaces:**
- Consumes: `validate`, `STATUSES`
- Produces:
  - `STORAGE_KEY = "jobbjakt"`, `BACKUP_KEY = "jobbjakt-backup"`
  - `serialize(applications) -> string`: `{ version: 1, applications }` som JSON
  - `parse(text) -> Application[]`: kastar `Error` om något är ogiltigt
  - `load(storage) -> { applications: Application[], problem: null | "corrupt" | "unavailable" }`
  - `save(applications, storage) -> boolean`: `false` om sparningen misslyckas

- [ ] **Step 1: Skriv testerna**

```js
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
```

- [ ] **Step 2: Kör `npm test`.** Förväntat: FAIL, `save` exporteras inte.
- [ ] **Step 3: Implementera funktionerna i `js/store.js`**

`parse` kontrollerar att alla textfält är strängar innan `validate` anropas. `load` använder `parse`, så import och uppstart har samma krav.

- [ ] **Step 4: Kör `npm test`.** Förväntat: alla PASS.
- [ ] **Step 5: Commit** `feat: add storage and validation of saved data`

### Task 3: Tavla, formulär och flyttmeny

**Files:**
- Create: `index.html`, `js/board.js`, `js/main.js`, `css/style.css` (bara så mycket layout att fyra kolumner syns)

**Interfaces:**
- Consumes: allt från Task 1 och 2
- Produces:
  - `renderBoard(container, applications, handlers)` där `handlers = { onMove(id, status), onEdit(id), onRemove(id) }`
  - `focusCard(container, id)`: fokuserar kortets "Flytta till"-knapp
  - I `main.js`: `commit(nextApplications)` sätter listan, sparar, visar meddelande om sparningen misslyckas och ritar om. All dataändring går genom den.
  - I `main.js`: `showMessage(text)` skriver till ett element med `role="status"`, med en stängknapp bredvid.

- [ ] **Step 1: Skriv `index.html`**

`lang="sv"`, viewport-meta, sidhuvud med knapparna Ny ansökan, Exportera och Importera (de två sista kopplas i Task 5), meddelanderuta, `<main id="board">` och en `<dialog>` med formuläret. Formuläret har `novalidate`. Varje fält har en `<label>` och en felruta kopplad med `aria-describedby`.

- [ ] **Step 2: Implementera `renderBoard` och `focusCard` i `js/board.js`**

- Varje kolumn är en `<section data-status>` med rubrik och antal, samt "Inga ansökningar" när den är tom.
- Varje kort är en `<article data-id>` med företag, roll, länken "Annons ↗" (`target="_blank" rel="noopener"`), datum, anteckningar och knapparna Ändra och Ta bort. Tomma fält visas inte.
- "Flytta till" är ett `<details name="move-menu">` med en knapp per annan kolumn. En `<select>` duger inte, eftersom piltangenterna då kan flytta kortet direkt.

- [ ] **Step 3: Implementera `js/main.js`**

- Ny och Ändra använder samma dialog. Fel från `validate` visas vid fältet, första felaktiga fältet får fokus och dialogen stannar öppen.
- Ta bort använder `confirm()` med företagets namn. Efteråt får Ny ansökan fokus.
- Efter flytt med menyn och efter sparad ändring anropas `focusCard`.
- `load` med `"corrupt"` ger ett meddelande om att originalet finns i `jobbjakt-backup`. `"unavailable"` ger ett meddelande om att inget sparas.
- Misslyckad sparning ger ett meddelande som uppmanar till export.

- [ ] **Step 4: Webbläsare.** Prova och bekräfta:
  - Lägg till, ändra, flytta med menyn och ta bort. Korten finns kvar efter omladdning.
  - Tomt företag och länken `www.foretag.se` ger fel i formuläret och inget sparas.
  - Företagsnamnet `<img src=x onerror=alert(1)>` visas som text.
  - Hela flödet går med bara tangentbord, och fokus hamnar på kortet efter flytt.
  - `localStorage.jobbjakt = "{trasig"` följt av omladdning ger tom tavla, meddelande och backup.
- [ ] **Step 5: Kör `npm test`** (alla PASS) och **commit** `feat: add board, form and move menu`

### Task 4: Drag-and-drop

**Files:**
- Modify: `js/board.js`, `css/style.css`

**Interfaces:**
- Consumes: `handlers.onMove(id, status)`. Samma callback som menyn, `renderBoard` behåller sin signatur.

- [ ] **Step 1: Implementera i `js/board.js`**

Korten är `draggable`, länkar i korten är `draggable="false"`. Id:t skickas med den egna typen `application/x-findworkhelper-id`, och kolumnerna reagerar bara på den typen. Markeringsklassen `drag-over` tas bort i `dragleave` först när `relatedTarget` ligger utanför kolumnen, annars blinkar den.

- [ ] **Step 2: Webbläsare.** Prova och bekräfta:
  - Kort till annan kolumn flyttas, hamnar överst och finns kvar efter omladdning.
  - Släpp i samma kolumn eller utanför ändrar ingenting, och ingen markering hänger kvar.
  - Markerad text som släpps på en kolumn ändrar ingenting.
- [ ] **Step 3: Commit** `feat: add drag and drop`

### Task 5: Export, import och flera flikar

**Files:**
- Modify: `js/main.js`

**Interfaces:**
- Consumes: `serialize`, `parse`, `load`, `STORAGE_KEY`, `commit`, `showMessage`

- [ ] **Step 1: Implementera export.** `serialize` till en `Blob` som laddas ner som `findworkhelper-ÅÅÅÅ-MM-DD.json` med lokalt datum.
- [ ] **Step 2: Implementera import.** Dolt filfält, `parse`, sedan `confirm()` med antal kort före och efter, sedan `commit`. Filfältet nollställs efteråt så att samma fil kan väljas igen. Om `parse` kastar visas ett meddelande.
- [ ] **Step 3: Implementera `storage`-händelsen.** Reagera när `key` är `STORAGE_KEY` eller `null`: läs in med `load` och rita om. En öppen dialog lämnas orörd. Om kortet som redigeras inte längre finns vid Spara visas ett meddelande i dialogen och texten är kvar.
- [ ] **Step 4: Webbläsare.** Prova och bekräfta:
  - Exportera, ta bort alla kort och importera: samma kort är tillbaka.
  - Avbruten import och en trasig fil lämnar korten orörda. Den trasiga filen ger ett meddelande.
  - En ändring i flik A syns i flik B.
  - Ta bort i flik A medan kortet redigeras i flik B: texten i B är kvar och meddelandet visas.
- [ ] **Step 5: Kör `npm test`** (alla PASS) och **commit** `feat: add export, import and tab sync`

### Task 6: Utseende och slutkontroll

**Files:**
- Modify: `css/style.css`, vid behov `index.html`

- [ ] **Step 1: Skriv stilen.** Ljust och lugnt, en accentfärg och `system-ui`. Färger och avstånd som CSS-variabler i `:root`. Mobil först med staplade kolumner, fyra kolumner i grid från 900 px. Synlig `:focus-visible`, textkontrast minst 4,5:1, långa ord och länkar bryts inuti kortet.
- [ ] **Step 2: Webbläsare.** Prova och bekräfta:
  - 375 px och 1280 px: ingen vågrät rullning, även med ett företagsnamn på 60 tecken utan mellanslag. Flyttmenyn och dialogen får plats.
  - Hela listan under Mål i specen, en gång till, i Edge eller Chrome och i Firefox.
  - Inga fel i konsolen.
- [ ] **Step 3: Kör `npm test`** (alla PASS) och **commit** `feat: add visual design`
