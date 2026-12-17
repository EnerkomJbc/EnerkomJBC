// =========================================================================
// SNADNÁ EDITACE OBSAHU STRÁNKY ENERKOM JABLONECKO
// Stačí přepsat hodnoty v uvozovkách a soubor uložit.
// =========================================================================

const WEB_DATA = {
  // Hlavní nadpis a podnadpis
  nadpis: "Energie, která roste s námi.",
  podnadpis: "Společně sdílíme energii, podporujeme udržitelnou budoucnost a budujeme silnou komunitu na Jablonecku.",

  // Nastavení budíku a animace (5 stupňů odpovídá 5 milníkům na ose)
  budik: {
    cilovyStupen: 5,       // Který z 5 stupňů je cíl (1 = začátek, 2, 3, 4, 5 = konec / maximum)
    dobaPohybuMs: 3600,    // Jak pomalu ručička pojede a osa se bude vybarvovat (v ms, 3600 = 3,6 sekundy)
    kmitaniStupne: 1.6     // O kolik stupňů bude ručička na konci jemně kmitat
  },

  // Kam má vést tlačítko vypnutí v pravém horním rohu
  // Pokud necháte prázdné "", karta se po kliknutí skryje (s možností ji znovu otevřít).
  // Pokud zadáte adresu (např. "https://www.enerkomjablonecko.cz"), přesměruje to tam.
  odkazPoZavreni: "",

  // 5 milníků na prohnuté časové ose (odpovídají 5 stupňům na budíku)
  milniky: [
    {
      titulek: "Založení<br>ENERKOMu",
      datum: "Prosinec 2025"
    },
    {
      titulek: "20 členů",
      datum: "Duben 2026"
    },
    {
      titulek: "40 členů",
      datum: "Září 2026"
    },
    {
      titulek: "10 MWh<br>sdílení",
      datum: "Podzim 2026"
    },
    {
      titulek: "Současnost",
      datum: "44 členů / 12,31MWh"
    }
  ],

  // 4 statistiky ve spodní tmavě zelené liště (přepisujte libovolně)
  statistiky: {
    zdroje: {
      cislo: "10",
      popisek: "zdrojů"
    },
    odbernaMista: {
      cislo: "34",
      popisek: "odběrných míst"
    },
    sdilenaEnergie: {
      hodnota: "12,31",
      jednotka: "MWh",
      popisek: "sdílené energie"
    },
    clenove: {
      cislo: "44",
      popisek: "členů"
    }
  }
};
