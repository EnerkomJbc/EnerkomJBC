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

  const rotationControllers = new WeakMap();

  function render(selector, config) {
    const container = typeof selector === "string" ? document.querySelector(selector) : selector;
    if (!container) return;

    const titleLead = config.titleLead || "";
    const titleSuffix = config.titleSuffix || "";
    const title = config.title || (titleLead + titleSuffix) || "ENERKOM JABLONECKO";
    const titleMarkup = titleLead ? `<strong>${titleLead}</strong>${titleSuffix}` : title;
    const subtitle = config.subtitle || "Sdílení energie v komunitě";
    const currency = config.currency || "Kč";
    const watermark = config.watermark || "";
    const viewBox = config.viewBox || "0 0 900 540";
    const labelDetailsInline = config.labelDetailsInline === true;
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
    const outerR = Number(config.outerRadius) > 0 ? Number(config.outerRadius) : 176;
    const innerR = Number(config.innerRadius) > 0 ? Number(config.innerRadius) : 96;
    const gapDeg = 1.6;

    const rotation = Number.isFinite(Number(config.rotation)) ? Number(config.rotation) : 0;
    let currentAngle = rotation;
    let slicesMarkup = "";
    let labelsMarkup = "";
    const labelLayouts = [];

    enriched.forEach((item, index) => {
      const sweep = totalAmount > 0 ? (item.amount / totalAmount) * 360 : 0;
      const startAngle = currentAngle + gapDeg / 2;
      const endAngle = currentAngle + sweep - gapDeg / 2;
      const midAngle = currentAngle + sweep / 2;
      currentAngle += sweep;

      if (endAngle <= startAngle) return;

      const pathData = createDonutSlicePath(cx, cy, outerR, innerR, startAngle, endAngle);

      slicesMarkup += `
        <g class="enerkom-slice" data-item-index="${index}" ${typeof config.onItemClick === "function" ? 'role="button" tabindex="0" style="cursor:pointer"' : ""}>
          <title>${item.name}: ${formatCzechNumber(item.percent, 1)} % (${formatCzechNumber(item.amount, 2)} ${currency})</title>
          <path d="${pathData}" fill="${item.color}" stroke="#ffffff" stroke-width="3" />
        </g>
      `;

      const normalizedAngle = ((midAngle % 360) + 360) % 360;
      const isRight = normalizedAngle < 180;
      labelLayouts.push({
        item,
        pEdge: polarToCartesian(cx, cy, outerR + 6, midAngle),
        isRight,
        desiredY: polarToCartesian(cx, cy, outerR + 6, midAngle).y + (polarToCartesian(cx, cy, outerR + 6, midAngle).y < cy ? -24 : 24)
      });
    });

    // Popisky na každé straně se řadí s pevným odstupem, aby se jejich řádky nepřekrývaly.
    for (const side of [true, false]) {
      const sideLabels = labelLayouts.filter(label => label.isRight === side).sort((a, b) => a.desiredY - b.desiredY);
      const minLabelY = 105;
      const maxLabelY = 430;
      const minLabelGap = sideLabels.length > 1
        ? Math.min(82, (maxLabelY - minLabelY) / (sideLabels.length - 1))
        : 82;
      sideLabels.forEach((label, index) => {
        label.labelY = Math.max(minLabelY, Math.min(maxLabelY, label.desiredY));
        if (index > 0) label.labelY = Math.max(label.labelY, sideLabels[index - 1].labelY + minLabelGap);
      });
      if (sideLabels.length && sideLabels[sideLabels.length - 1].labelY > maxLabelY) {
        sideLabels[sideLabels.length - 1].labelY = maxLabelY;
        for (let index = sideLabels.length - 2; index >= 0; index--) {
          sideLabels[index].labelY = Math.min(sideLabels[index].labelY, sideLabels[index + 1].labelY - minLabelGap);
        }
      }
    }

    labelLayouts.forEach(({item, pEdge, isRight, labelY}) => {
      const elbowX = isRight ? cx + outerR + 34 : cx - outerR - 34;
      const dotX = isRight ? elbowX + 26 : elbowX - 26;
      const textX = isRight ? dotX + 16 : dotX - 16;
      const anchor = isRight ? "start" : "end";
      const line1 = item.name;
      const line2 = labelDetailsInline
        ? `${formatCzechNumber(item.percent, 1)} % · ${formatCzechNumber(item.amount, 2)} ${currency}`
        : `${formatCzechNumber(item.percent, 1)} %`;
      const line3 = `${formatCzechNumber(item.amount, 2)} ${currency}`;

      labelsMarkup += `
        <g class="enerkom-label-group">
          <polyline points="${pEdge.x.toFixed(1)},${pEdge.y.toFixed(1)} ${elbowX.toFixed(1)},${labelY.toFixed(1)} ${dotX.toFixed(1)},${labelY.toFixed(1)}"
                    fill="none" stroke="${item.color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="${dotX.toFixed(1)}" cy="${labelY.toFixed(1)}" r="5.5" fill="${item.color}" />
          <text x="${textX.toFixed(1)}" y="${(labelY + 6).toFixed(1)}" text-anchor="${anchor}" class="enerkom-label-line">
            <tspan x="${textX.toFixed(1)}" dy="0">${line1}</tspan>
            <tspan x="${textX.toFixed(1)}" dy="26">${line2}</tspan>
            ${labelDetailsInline ? "" : `<tspan x="${textX.toFixed(1)}" dy="26">${line3}</tspan>`}
          </text>
        </g>
      `;
    });

    const totalText = `${formatCzechNumber(totalAmount, 2)} ${currency}`;

    container.innerHTML = `
      <header class="enerkom-chart-header">
        <h2 class="enerkom-chart-title">${titleMarkup}</h2>
      </header>
      <div class="enerkom-chart-svg-wrap">
        <svg class="enerkom-chart-svg" viewBox="${viewBox}" role="img" aria-label="${title} – celkem ${totalText}">
          <defs>
            <filter id="enerkom-center-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0f172a" flood-opacity="0.08" />
            </filter>
          </defs>
          ${slicesMarkup}
          <circle cx="${cx}" cy="${cy}" r="${innerR - 4}" fill="#ffffff" filter="url(#enerkom-center-shadow)" />
          ${watermark ? `<image href="${watermark}" x="${cx - 66}" y="${cy - 66}" width="132" height="132" opacity="0.2" preserveAspectRatio="xMidYMid meet" />` : ""}
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="enerkom-center-total">${totalText}</text>
          ${labelsMarkup}
        </svg>
      </div>
    `;

    if (typeof config.onItemClick === "function") {
      container.querySelectorAll(".enerkom-slice[data-item-index]").forEach((slice) => {
        const item = enriched[Number(slice.getAttribute("data-item-index"))];
        const activate = () => config.onItemClick(item);
        slice.addEventListener("click", activate);
        slice.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
          }
        });
      });
    }

    if (config.autoRotate === true && config.__rotationFrame !== true) {
      let controller = rotationControllers.get(container);
      if (!controller) {
        controller = {angle: rotation, manual: false, pointerAngle: null, startAngle: null};
        rotationControllers.set(container, controller);
        container.style.touchAction = "none";
        container.addEventListener("pointerdown", (event) => {
          const svg = event.target.closest(".enerkom-chart-svg");
          if (!svg) return;
          controller.manual = true;
          const rect = svg.getBoundingClientRect();
          controller.pointerAngle = Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2) * 180 / Math.PI;
          controller.startAngle = controller.angle;
          if (container.setPointerCapture) container.setPointerCapture(event.pointerId);
          event.preventDefault();
        });
        container.addEventListener("pointermove", (event) => {
          if (!controller.manual || controller.pointerAngle === null) return;
          const svg = container.querySelector(".enerkom-chart-svg");
          if (!svg) return;
          const rect = svg.getBoundingClientRect();
          const pointerAngle = Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2) * 180 / Math.PI;
          let delta = pointerAngle - controller.pointerAngle;
          if (delta > 180) delta -= 360;
          if (delta < -180) delta += 360;
          controller.angle = controller.startAngle + delta;
          render(container, {...config, rotation: controller.angle, __rotationFrame: true});
        });
        const finishRotation = () => { controller.pointerAngle = null; controller.startAngle = null; };
        container.addEventListener("pointerup", finishRotation);
        container.addEventListener("pointercancel", finishRotation);
        global.setInterval(() => {
          if (controller.manual || document.hidden) return;
          controller.angle = (controller.angle + 0.15) % 360;
          render(container, {...config, rotation: controller.angle, __rotationFrame: true});
        }, 100);
      } else {
        controller.angle = rotation;
      }
    }
  }

  global.EnerkomDonutChart = { render };
})(window);
