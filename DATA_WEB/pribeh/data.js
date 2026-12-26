// ENERKOM – příběh: historické milníky jsou pevně uložené zde.
// Poslední položka „Současnost“ se aktualizuje z aktualni-stav.json.
// Nový milník přidejte jako další objekt do pole milniky; animace se přizpůsobí počtu položek.
const WEB_DATA = {
  budik: {
    cilovyStupen: "posledni",
    dobaPohybuMs: 8000,
    kmitaniStupne: 1.6
  },
  odkazPoZavreni: "",
  milniky: [
    {
      id: "zalozeni",
      titulek: "Založení<br>ENERKOMu",
      datum: "Prosinec 2025 · 0 zdrojů · 0 odběrů · 0,00 MWh",
      statistiky: { zdroje: 0, odbernaMista: 0, sdilenaEnergieMWh: 0, clenove: 0 }
    },
    {
      id: "20-clenu",
      titulek: "20 členů",
      datum: "Duben 2026 · 5 zdrojů · 15 odběrů · 1,90 MWh",
      statistiky: { zdroje: 5, odbernaMista: 15, sdilenaEnergieMWh: 1.90, clenove: 20 }
    },
    {
      id: "5-mwh",
      titulek: "5 MWh<br>sdílení",
      datum: "9. července 2026 · 5 zdrojů · 20 odběrů · 5,00 MWh",
      statistiky: { zdroje: 5, odbernaMista: 20, sdilenaEnergieMWh: 5.00, clenove: null }
    },
    {
      id: "40-clenu",
      titulek: "40 členů",
      datum: "Září 2026 · 10 zdrojů · 31 odběrů · 9,79 MWh",
      statistiky: { zdroje: 10, odbernaMista: 31, sdilenaEnergieMWh: 9.79, clenove: 40 }
    },
    {
      id: "10-mwh",
      titulek: "10 MWh<br>sdílení",
      datum: "Říjen 2026 · 10 zdrojů · 33 odběrů · 10,75 MWh",
      statistiky: { zdroje: 10, odbernaMista: 33, sdilenaEnergieMWh: 10.75, clenove: null }
    },
    {
      id: "soucasnost",
      titulek: "Současnost",
      datum: "Načítání aktuálního stavu…",
      statistiky: { zdroje: null, odbernaMista: null, sdilenaEnergieMWh: null, clenove: null }
    }
  ],
};
