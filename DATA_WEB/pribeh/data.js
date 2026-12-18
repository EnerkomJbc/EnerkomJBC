// ENERKOM – příběh: historické milníky jsou pevně uložené zde.
// Poslední položka „Současnost“ se aktualizuje z aktualni-stav.json.
// Nový milník přidejte jako další objekt do pole milniky; animace se přizpůsobí počtu položek.
const WEB_DATA = {
  budik: {
    cilovyStupen: "posledni",
    dobaPohybuMs: 3600,
    kmitaniStupne: 1.6
  },
  odkazPoZavreni: "",
  milniky: [
    { id: "zalozeni", titulek: "Založení<br>ENERKOMu", datum: "Prosinec 2025 · 0 zdrojů · 0 odběrů · 0,00 MWh" },
    { id: "20-clenu", titulek: "20 členů", datum: "Duben 2026 · 5 zdrojů · 15 odběrů · 1,90 MWh" },
    { id: "5-mwh", titulek: "5 MWh<br>sdílení", datum: "9. července 2026 · 5 zdrojů · 20 odběrů · 5,00 MWh" },
    { id: "40-clenu", titulek: "40 členů", datum: "Září 2026 · 10 zdrojů · 31 odběrů · 9,79 MWh" },
    { id: "10-mwh", titulek: "10 MWh<br>sdílení", datum: "Říjen 2026 · 10 zdrojů · 33 odběrů · 10,75 MWh" },
    { id: "soucasnost", titulek: "Současnost", datum: "44 členů · 12,31 MWh" }
  ],
  statistiky: {
    zdroje: { cislo: "10", popisek: "zdrojů" },
    odbernaMista: { cislo: "34", popisek: "odběrných míst" },
    sdilenaEnergie: { hodnota: "12,31", jednotka: "MWh", popisek: "sdílené energie" },
    clenove: { cislo: "44", popisek: "členů" }
  }
};
