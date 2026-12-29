(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  function formatCzechNumber(num, decimals) {
    return num.toLocaleString("cs-CZ", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
  }

  function createDonutSlicePath(cx, cy, outerR, innerR, startAngle, endAngle) {
    const startOuter = polarToCartesian(cx, cy, outerR, endAngle);
    const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
    const startInner = polarToCartesian(cx, cy, innerR, endAngle);
    const endInner = polarToCartesian(cx, cy, innerR, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? "0" : "1";

    return [
      "M", startOuter.x, startOuter.y,
      "A", outerR, outerR, 0, largeArc, 0, endOuter.x, endOuter.y,
      "L", endInner.x, endInner.y,
      "A", innerR, innerR, 0, largeArc, 1, startInner.x, startInner.y,
      "Z"
    ].join(" ");
  }

  function buildHeaderLogoSVG() {
    return `
      <svg class="enerkom-chart-header-logo" viewBox="0 0 120 120" aria-hidden="true">
        <path d="M 30 92 A 44 44 0 1 1 95 75" fill="none" stroke="#1e2221" stroke-width="14" stroke-linecap="butt"/>
        <g transform="translate(18, 72) rotate(42)">
          <rect x="0" y="6" width="22" height="24" rx="5" fill="#6f9c76"/>
          <rect x="22" y="10" width="12" height="5" rx="2.5" fill="#b8bec2"/>
          <rect x="22" y="21" width="12" height="5" rx="2.5" fill="#b8bec2"/>
        </g>
        <path d="M 46 42 C 74 34, 98 54, 96 86 C 68 92, 46 72, 46 42 Z" fill="#6f9c76" stroke="#ffffff" stroke-width="2"/>
        <path d="M 52 48 Q 74 64 91 81" fill="none" stroke="#486e4e" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M 64 56 Q 74 52 82 54" fill="none" stroke="#486e4e" stroke-width="2" stroke-linecap="round"/>
        <path d="M 73 65 Q 82 61 89 63" fill="none" stroke="#486e4e" stroke-width="2" stroke-linecap="round"/>
        <path d="M 61 55 Q 58 65 61 73" fill="none" stroke="#486e4e" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `;
  }

  function render(selector, config) {
    const container = typeof selector === "string" ? document.querySelector(selector) : selector;
    if (!container) return;

    const title = config.title || "ENERKOM JABLONECKO";
    const subtitle = config.subtitle || "Sdílení energie v komunitě";
    const currency = config.currency || "Kč";
    const items = Array.isArray(config.items) ? config.items : [];

    const totalAmount = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const enriched = items.map((item) => {
      const pct = totalAmount > 0 ? (Number(item.amount) / totalAmount) * 100 : 0;
      return {
        ...item,
        amount: Number(item.amount || 0),
        percent: pct
      };
    });

    const cx = 450;
    const cy = 265;
    const outerR = 176;
    const innerR = 96;
    const gapDeg = 1.6;

    let currentAngle = 0;
    let slicesMarkup = "";
    let labelsMarkup = "";

    enriched.forEach((item, index) => {
      const sweep = totalAmount > 0 ? (item.amount / totalAmount) * 360 : 0;
      const startAngle = currentAngle + gapDeg / 2;
      const endAngle = currentAngle + sweep - gapDeg / 2;
      const midAngle = currentAngle + sweep / 2;
      currentAngle += sweep;

      if (endAngle <= startAngle) return;

      const pathData = createDonutSlicePath(cx, cy, outerR, innerR, startAngle, endAngle);

      // Pozice pro vodoznak lístečku uvnitř výseče
      const wmRadius = (outerR + innerR) / 2;
      const wmPos = polarToCartesian(cx, cy, wmRadius, midAngle);
      const wmColor = item.watermarkColor || "rgba(0, 0, 0, 0.16)";

      slicesMarkup += `
        <g class="enerkom-slice">
          <title>${item.name}: ${formatCzechNumber(item.percent, 1)} % (${formatCzechNumber(item.amount, 2)} ${currency})</title>
          <path d="${pathData}" fill="${item.color}" stroke="#ffffff" stroke-width="3" />
          <g transform="translate(${wmPos.x.toFixed(1)}, ${wmPos.y.toFixed(1)}) rotate(-25) scale(0.55)" opacity="0.32" pointer-events="none">
            <path d="M -28 -18 C 4 -26, 30 -6, 28 26 C -2 32, -26 12, -28 -18 Z" fill="none" stroke="${wmColor}" stroke-width="3.5"/>
            <path d="M -22 -12 Q 2 4 22 20" fill="none" stroke="${wmColor}" stroke-width="3" stroke-linecap="round"/>
            <path d="M -8 -2 Q 4 -7 13 -5" fill="none" stroke="${wmColor}" stroke-width="2.5" stroke-linecap="round"/>
            <path d="M 2 7 Q 12 3 20 5" fill="none" stroke="${wmColor}" stroke-width="2.5" stroke-linecap="round"/>
            <path d="M -11 -3 Q -15 7 -11 15" fill="none" stroke="${wmColor}" stroke-width="2.5" stroke-linecap="round"/>
          </g>
        </g>
      `;

      // Ukazatel a popisek vně prstence
      const pEdge = polarToCartesian(cx, cy, outerR + 6, midAngle);
      const isRight = midAngle >= 0 && midAngle < 180;
      const elbowX = isRight ? cx + outerR + 34 : cx - outerR - 34;
      const elbowY = pEdge.y < cy ? Math.max(105, pEdge.y - 24) : Math.min(435, pEdge.y + 24);
      const dotX = isRight ? elbowX + 26 : elbowX - 26;
      const textX = isRight ? dotX + 16 : dotX - 16;
      const anchor = isRight ? "start" : "end";

      const line1 = item.name;
      const line2 = `${formatCzechNumber(item.percent, 1)} %`;
      const line3 = `${formatCzechNumber(item.amount, 2)} ${currency}`;

      labelsMarkup += `
        <g class="enerkom-label-group">
          <polyline points="${pEdge.x.toFixed(1)},${pEdge.y.toFixed(1)} ${elbowX.toFixed(1)},${elbowY.toFixed(1)} ${dotX.toFixed(1)},${elbowY.toFixed(1)}"
                    fill="none" stroke="${item.color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="${dotX.toFixed(1)}" cy="${elbowY.toFixed(1)}" r="5.5" fill="${item.color}" />
          <text x="${textX.toFixed(1)}" y="${(elbowY + 6).toFixed(1)}" text-anchor="${anchor}" class="enerkom-label-line">
            <tspan x="${textX.toFixed(1)}" dy="0">${line1}</tspan>
            <tspan x="${textX.toFixed(1)}" dy="26">${line2}</tspan>
            <tspan x="${textX.toFixed(1)}" dy="26">${line3}</tspan>
          </text>
        </g>
      `;
    });

    // Vnější černý oblouk loga ENERKOM kolem grafu + zástrčka vlevo dole + lístek nahoře
    const ringR = outerR + 16;
    const logoOverlayMarkup = `
      <g class="enerkom-logo-overlay" pointer-events="none">
        <!-- Černý oblouk obepínající graf -->
        <path d="M ${(cx - ringR * Math.cos((38 * Math.PI) / 180)).toFixed(1)} ${(cy + ringR * Math.sin((38 * Math.PI) / 180)).toFixed(1)}
                 A ${ringR} ${ringR} 0 1 1 ${(cx + ringR * Math.cos((46 * Math.PI) / 180)).toFixed(1)} ${(cy + ringR * Math.sin((46 * Math.PI) / 180)).toFixed(1)}"
              fill="none" stroke="#181b1a" stroke-width="18" stroke-linecap="butt" />

        <!-- Zelená vidlice vlevo dole -->
        <g transform="translate(${cx - 126}, ${cy + 146}) rotate(40)">
          <rect x="0" y="0" width="46" height="52" rx="10" fill="#6f9c76" stroke="#4d7353" stroke-width="1.5"/>
          <rect x="46" y="11" width="26" height="9" rx="4.5" fill="#c4c9cd" stroke="#8f969c" stroke-width="1.2"/>
          <rect x="46" y="32" width="26" height="9" rx="4.5" fill="#c4c9cd" stroke="#8f969c" stroke-width="1.2"/>
        </g>

        <!-- Zelený lístek nahoře přes okraj prstence -->
        <g transform="translate(${cx - 10}, ${cy - 138}) rotate(-18)">
          <path d="M 0 12 C 42 -6, 86 14, 92 58 C 52 72, 10 52, 0 12 Z" fill="#77a37d" stroke="#4c7051" stroke-width="2"/>
          <path d="M 8 18 Q 48 34 83 52" fill="none" stroke="#46694b" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M 32 25 Q 48 16 62 19" fill="none" stroke="#46694b" stroke-width="2" stroke-linecap="round"/>
          <path d="M 48 34 Q 63 26 76 29" fill="none" stroke="#46694b" stroke-width="2" stroke-linecap="round"/>
          <path d="M 27 24 Q 23 39 28 50" fill="none" stroke="#46694b" stroke-width="2" stroke-linecap="round"/>
        </g>
      </g>
    `;

    const totalText = `${formatCzechNumber(totalAmount, 2)} ${currency}`;

    container.innerHTML = `
      <header class="enerkom-chart-header">
        ${buildHeaderLogoSVG()}
        <div>
          <h2 class="enerkom-chart-title">${title}</h2>
          <p class="enerkom-chart-subtitle">${subtitle}</p>
        </div>
      </header>
      <div class="enerkom-chart-svg-wrap">
        <svg class="enerkom-chart-svg" viewBox="0 0 900 540" role="img" aria-label="${title} – celkem ${totalText}">
          <defs>
            <filter id="enerkom-center-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0f172a" flood-opacity="0.08" />
            </filter>
          </defs>
          ${slicesMarkup}
          <circle cx="${cx}" cy="${cy}" r="${innerR - 4}" fill="#ffffff" filter="url(#enerkom-center-shadow)" />
          ${logoOverlayMarkup}
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="enerkom-center-total">${totalText}</text>
          ${labelsMarkup}
        </svg>
      </div>
    `;
  }

  global.EnerkomDonutChart = { render };
})(window);
