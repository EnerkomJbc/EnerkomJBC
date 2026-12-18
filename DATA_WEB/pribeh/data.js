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
    { id: "zalozeni", titulek: "Založení<br>ENERKOMu", datum: "Prosinec 2025" },
    { id: "20-clenu", titulek: "20 členů", datum: "Duben 2026" },
    { id: "5-mwh", titulek: "5 MWh<br>sdílení", datum: "Červen 2026" },
    { id: "40-clenu", titulek: "40 členů", datum: "Září 2026" },
    { id: "10-mwh", titulek: "10 MWh<br>sdílení", datum: "Podzim 2026" },
    { id: "soucasnost", titulek: "Současnost", datum: "44 členů · 12,31 MWh" }
  ],
  statistiky: {
    zdroje: { cislo: "10", popisek: "zdrojů" },
    odbernaMista: { cislo: "34", popisek: "odběrných míst" },
    sdilenaEnergie: { hodnota: "12,31", jednotka: "MWh", popisek: "sdílené energie" },
    clenove: { cislo: "44", popisek: "členů" }
  }
};
