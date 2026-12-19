# FindWorkHelper version 1: design

Punkter märkta **(förslag)** är Claudes val, inte uttalade önskemål.

## Syfte

En kanban-tavla där David håller koll på sina jobbansökningar. Den ska vara användbar direkt i jobbsökandet och fungera som portfolioprojekt för en junior frontendroll. Claude skriver koden och David granskar, så koden måste vara lätt att läsa och förklara på en intervju.

## Mål

- Fyra kolumner: Att söka, Skickad, Intervju, Avslutad.
- Lägga till ansökningar med företag, roll, länk, datum och anteckningar.
- Redigera och ta bort ansökningar **(förslag)**.
- Flytta kort med drag-and-drop (HTML5 Drag and Drop API).
- Flytta kort med en "Flytta till"-meny, för mobil och tangentbord **(förslag)**.
- Spara i `localStorage`.
- Exportera och importera som JSON **(förslag, flyttat från version 2)**.

## Ingår inte

- Sök, filter, påminnelser, statistik och mörkt läge (version 2).
- Hämtning av annonser från JobSearch-API:t (version 3).
- Inloggning, backend och synk mellan enheter.
- Manuell sortering inom en kolumn **(förslag)**.

## Får inte hända

- Sparade ansökningar försvinner utan förvarning.
- Koden blir så avancerad att David inte kan förklara den.

## Begränsningar

- Ren HTML, CSS och JavaScript. Inga ramverk, bibliotek eller byggsteg.
- ES-moduler kräver en server. Live Server används lokalt, GitHub Pages vid publicering. Alla sökvägar är relativa.
- `localStorage` är knutet till adressen. Data flyttas mellan adresser med export och import.
- Senaste versionerna av Chrome, Edge, Firefox och Safari.

## Tillvägagångssätt

1. **Rita om från data (valt av David).** Varje ändring går: ändra datan, spara, rita om tavlan. Skärm och data stämmer alltid överens. Hela tavlan ritas om varje gång, vilket är försumbart vid några hundra kort.
2. **Ändra bara det berörda kortet.** Mindre omritning, men skärm och data måste hållas i synk för hand.
3. **Web Components.** Tydlig uppdelning, men mer kod och sämre passform med filstrukturen.

## Filer

```
FindWorkHelper/
├── index.html
├── package.json        // bara "type": "module" och testkommandot
├── css/style.css
├── js/
│   ├── main.js         // init, formulär, händelser, export/import
│   ├── store.js        // data, validering, localStorage. Rör aldrig DOM
│   └── board.js        // ritar tavlan, drag-and-drop
└── tests/store.test.js // körs med node --test, inga beroenden
```

`stats.js` och `api.js` skapas först i version 2 och 3. Kod och variabelnamn är på engelska, gränssnitt och kommentarer på svenska **(förslag)**.

## Datamodell

```js
{
  id: "…",                  // crypto.randomUUID()
  company: "Företag AB",    // krävs
  role: "Frontendutvecklare", // krävs
  url: "https://…",         // valfri, bara http/https
  date: "2026-12-19",       // ansökningsdatum, valfritt
  notes: "",                // valfri
  status: "todo",           // todo | applied | interview | closed
  history: [{ status: "todo", at: "2026-12-19T10:00:00.000Z" }]
}
```

`history` får en ny rad vid varje statusbyte. Den visas inte i version 1, men behövs för "tid till svar" i version 2 och går inte att återskapa i efterhand.

I `localStorage` och i exportfilen sparas `{ version: 1, applications: [...] }` under nyckeln `jobbjakt`. Nyckeln har kvar projektets första namn, så att redan sparade ansökningar hittas.

## Beteende

```
FindWorkHelper                     [+ Ny ansökan] [Exportera] [Importera]

Att söka (1)    Skickad (1)     Intervju (0)     Avslutad (0)
┌────────────┐  ┌────────────┐
│ Företag AB │  │ Bolaget    │  Inga             Inga
│ Frontend   │  │ Webb       │  ansökningar      ansökningar
│ Annons ↗   │  │ 2026-12-15 │
│ [Flytta ▾] │  │ [Flytta ▾] │
│ Ändra  Ta… │  │ Ändra  Ta… │
└────────────┘  └────────────┘
```

- **Ny och Ändra** använder samma formulär i ett `<dialog>`. Nya kort hamnar i Att söka om inget annat väljs.
- **Flytt till Skickad** fyller i dagens datum om datum saknas.
- **Ordning:** senast flyttade eller tillagda kortet överst.
- **Drag-and-drop:** kolumnen markeras när ett kort hålls över den. Släpp utanför eller i samma kolumn ändrar ingenting.
- **Ta bort** kräver bekräftelse.
- **Export** laddar ner `findworkhelper-ÅÅÅÅ-MM-DD.json`.
- **Import** ersätter all data efter en bekräftelse som visar antal kort före och efter.
- **Fokus** återställs till kortet efter flytt med menyn, eftersom tavlan ritas om.
- **Utseende:** ljust, lugnt, en accentfärg och systemtypsnitt. Fyra kolumner på bred skärm, staplade på mobil.

## Felhantering

- Saknat företag, saknad roll eller ogiltig länk: felet visas i formuläret och inget sparas.
- Sparning misslyckas: ett meddelande visas och användaren uppmanas att exportera.
- Skadad data i `localStorage`: originalet kopieras till `jobbjakt-backup`, tavlan startar tom och ett meddelande visas.
- Ogiltig importfil: ett meddelande visas och befintlig data lämnas orörd.
- Text från användaren skrivs ut med `textContent`, aldrig `innerHTML`.
- Ändringar i en annan flik läses in via `storage`-händelsen.

## Klart när

- Testerna för `store.js` går igenom: skapa, ändra, flytta, ta bort, validera, importera och skadad data.
- Allt under Mål har provats i en riktig webbläsare, och korten finns kvar efter omladdning.
- Tavlan går att använda med enbart tangentbord och på 375 px bredd.

## Lämnas till byggaren

Exakta färger, avstånd, meddelandetexter och funktionsnamn.
