# FindWorkHelper

En kanban-tavla för att hålla koll på jobbansökningar, från annons till svar. Byggd i HTML, CSS och JavaScript utan ramverk.

![Tavlan med fyra kolumner: Att söka, Skickad, Intervju och Avslutad](docs/screenshot.png)

## Funktioner

- Spara företag, roll, länk till annonsen, datum och anteckningar
- Flytta kort genom att dra dem, eller med en meny på mobil och tangentbord
- Ångra när ett kort har flyttats eller tagits bort av misstag
- Exportera till en JSON-fil och importera den igen
- Påminnelse när det har gått två veckor sedan senaste exporten
- Kort intro vid första besöket
- Animationer som tonas ner för den som har valt minskad rörelse

Ansökningarna sparas i webbläsarens `localStorage`. Det finns ingen server och inget konto, så för att byta dator eller webbläsare exporterar du och importerar på nya stället. Rensar du webbläsarens data försvinner korten, så exportera då och då.

## Köra lokalt

Sidan använder ES-moduler och måste öppnas via en server. Med VS Code räcker tillägget Live Server. Annars fungerar till exempel:

```
python -m http.server 5500
```

Öppna sedan http://localhost:5500.

Testerna kräver Node men inga paket:

```
npm test
```

## Så hänger koden ihop

| Fil | Gör |
| --- | --- |
| `js/store.js` | Regler, validering och lagring. Rör aldrig sidan, så den går att testa i Node. |
| `js/board.js` | Ritar tavlan och sköter drag-and-drop. |
| `js/motion.js` | Låter korten glida till sin nya plats. |
| `js/main.js` | Formulär, import och export. Kopplar ihop de andra filerna. |

Varje ändring går samma väg: uppdatera listan, spara, rita om hela tavlan. Det är mer arbete för webbläsaren än att bara ändra ett kort, men det märks inte med några hundra ansökningar och skärmen visar alltid det som finns i datan.

## Att göra

- Sök och filter
- Påminnelser om att följa upp ansökningar
- Statistik, bland annat hur lång tid det tar att få svar
- Mörkt läge
- Hämta annonser från Arbetsförmedlingens JobSearch-API

Safari är inte testat än. Chrome och Firefox fungerar.
