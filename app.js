const menuContainer = document.getElementById("menu-container");
const tabsContainer = document.getElementById("category-tabs");
const searchInput = document.getElementById("menu-search");
const noticeEl = document.getElementById("preview-notice");
const statusTextEl = document.getElementById("open-status-text");
const statusDotEl = document.getElementById("open-status-dot");
const openStatusBtn = document.getElementById("open-status-btn");
const hoursCardEl = document.getElementById("oeffnungszeiten");

const desktopMql = window.matchMedia("(min-width: 1024px)");

let menuData = { categories: [] };
let activeCategory = "all";
let highlightTimer = null;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function updateOpenStatus() {
  if (!statusTextEl || !statusDotEl) return;

  // Immer nach deutscher Ortszeit (Munster / Europe/Berlin) berechnen
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const day = weekdayMap[map.weekday] ?? new Date().getDay();
  const hour = Number(map.hour === "24" ? 0 : map.hour);
  const minute = Number(map.minute);
  const minutes = hour * 60 + minute;

  const closeHour = day === 2 ? 14 : 19;
  const isOpen = minutes >= 7 * 60 && minutes < closeHour * 60;

  if (isOpen) {
    statusTextEl.textContent = `Jetzt geöffnet · bis ${closeHour}:00 Uhr`;
    statusDotEl.classList.remove("closed");
  } else {
    statusTextEl.textContent = "Derzeit geschlossen · täglich ab 07:00 Uhr";
    statusDotEl.classList.add("closed");
  }
}

function setupHoursScrollButton() {
  if (!openStatusBtn || !hoursCardEl) return;
  openStatusBtn.addEventListener("click", (e) => {
    e.preventDefault();
    hoursCardEl.scrollIntoView({ behavior: "smooth", block: "center" });
    hoursCardEl.classList.remove("is-highlighted");
    // Reflow, damit der Highlight-Impuls bei erneutem Klick neu startet
    void hoursCardEl.offsetWidth;
    hoursCardEl.classList.add("is-highlighted");
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => {
      hoursCardEl.classList.remove("is-highlighted");
    }, 1800);
  });
}

function renderTabs() {
  const buttons = [
    { id: "all", name: "Alle" },
    ...menuData.categories.map((c) => ({ id: c.id, name: c.name })),
  ];

  tabsContainer.innerHTML = buttons
    .map(
      (btn) =>
        `<button class="tab-btn ${btn.id === activeCategory ? "active" : ""}" data-cat="${escapeHtml(btn.id)}" type="button">${escapeHtml(btn.name)}</button>`
    )
    .join("");

  tabsContainer.querySelectorAll(".tab-btn").forEach((el) => {
    el.addEventListener("click", () => {
      activeCategory = el.dataset.cat;
      renderTabs();
      renderMenu();
    });
  });
}

function buildSectionHtml(cat) {
  return `
    <section class="menu-section" id="${escapeHtml(cat.id)}">
      <div class="section-head">
        <h2 class="section-title">${escapeHtml(cat.name)}</h2>
        ${cat.subtitle ? `<p class="section-sub">${escapeHtml(cat.subtitle)}</p>` : ""}
      </div>
      <ul class="menu-list">
        ${cat.items
          .map(
            (item) => `
          <li class="menu-item">
            <div class="item-top">
              <div class="item-title-group">
                <span class="item-name">${escapeHtml(item.name)}</span>
                ${item.tag ? `<span class="item-tag">${escapeHtml(item.tag)}</span>` : ""}
              </div>
              ${item.price ? `<span class="item-price">${escapeHtml(item.price)}</span>` : ""}
            </div>
            ${item.description ? `<p class="item-desc">${escapeHtml(item.description)}</p>` : ""}
          </li>
        `
          )
          .join("")}
      </ul>
    </section>
  `;
}

function partitionBalancedColumns(heights, gap) {
  const n = heights.length;
  if (n <= 1) return { leftIdx: [0], rightIdx: [], diff: 0 };

  // Für <= 14 Kategorien exakte optimale Höhenbalance (Kategorie 0 startet oben links)
  if (n <= 14) {
    let bestMask = 1;
    let bestDiff = Infinity;
    const limit = 1 << n;
    for (let mask = 1; mask < limit - 1; mask += 2) {
      // Bit 0 ist immer 1 (erste Kategorie links oben)
      let leftH = 0;
      let rightH = 0;
      let leftCount = 0;
      let rightCount = 0;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          leftH += heights[i];
          leftCount++;
        } else {
          rightH += heights[i];
          rightCount++;
        }
      }
      if (leftCount === 0 || rightCount === 0) continue;
      leftH += (leftCount - 1) * gap;
      rightH += (rightCount - 1) * gap;
      const diff = Math.abs(leftH - rightH);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestMask = mask;
      }
    }
    const leftIdx = [];
    const rightIdx = [];
    for (let i = 0; i < n; i++) {
      if (bestMask & (1 << i)) leftIdx.push(i);
      else rightIdx.push(i);
    }
    return { leftIdx, rightIdx, diff: bestDiff };
  }

  // Fallback für sehr große Listen: immer in die aktuell kürzere Spalte
  const leftIdx = [];
  const rightIdx = [];
  let leftH = 0;
  let rightH = 0;
  for (let i = 0; i < n; i++) {
    if (leftH <= rightH) {
      leftIdx.push(i);
      leftH += heights[i] + gap;
    } else {
      rightIdx.push(i);
      rightH += heights[i] + gap;
    }
  }
  return { leftIdx, rightIdx, diff: Math.abs(leftH - rightH) };
}

function renderMenu() {
  const query = (searchInput.value || "").trim().toLowerCase();

  const filteredCategories = menuData.categories
    .filter((cat) => activeCategory === "all" || cat.id === activeCategory)
    .map((cat) => {
      const items = cat.items.filter((item) => {
        if (!query) return true;
        return (
          item.name.toLowerCase().includes(query) ||
          (item.description && item.description.toLowerCase().includes(query))
        );
      });
      return { ...cat, items };
    })
    .filter((cat) => cat.items.length > 0);

  if (filteredCategories.length === 0) {
    menuContainer.classList.remove("is-single", "is-two-col", "is-balanced");
    menuContainer.innerHTML = `<div class="empty-state">Keine passenden Einträge gefunden.</div>`;
    return;
  }

  const isSingle = filteredCategories.length === 1;
  const useTwoCols = desktopMql.matches && !isSingle;

  menuContainer.classList.toggle("is-single", isSingle);
  menuContainer.classList.toggle("is-two-col", useTwoCols);
  menuContainer.classList.remove("is-balanced");

  if (!useTwoCols) {
    menuContainer.innerHTML = filteredCategories.map(buildSectionHtml).join("");
    return;
  }

  // Desktop 2-Spalten-Masonry: Erst in Spaltenbreite messen, dann lückenlos & höhenbalanciert verteilen
  const gap = 18;
  menuContainer.innerHTML = `
    <div class="menu-col" id="menu-col-left">${filteredCategories.map(buildSectionHtml).join("")}</div>
    <div class="menu-col" id="menu-col-right"></div>
  `;

  const leftCol = document.getElementById("menu-col-left");
  const rightCol = document.getElementById("menu-col-right");
  const sectionEls = Array.from(leftCol.children);
  const heights = sectionEls.map((el) => el.offsetHeight);

  const { leftIdx, rightIdx, diff } = partitionBalancedColumns(heights, gap);

  leftCol.replaceChildren(...leftIdx.map((i) => sectionEls[i]));
  rightCol.replaceChildren(...rightIdx.map((i) => sectionEls[i]));

  // Wenn beide Spalten ähnlich hoch sind, letzte Karte unten pixelgenau bündig abschließen lassen
  if (leftIdx.length > 0 && rightIdx.length > 0 && diff <= 180) {
    menuContainer.classList.add("is-balanced");
  }
}

async function init() {
  updateOpenStatus();
  setupHoursScrollButton();
  try {
    const res = await fetch("menu.json", { cache: "no-store" });
    menuData = await res.json();
    if (menuData.notice && noticeEl) {
      noticeEl.textContent = menuData.notice;
      noticeEl.hidden = false;
    }
    renderTabs();
    renderMenu();
  } catch (err) {
    menuContainer.innerHTML = `<div class="empty-state">Speisekarte konnte nicht geladen werden.</div>`;
  }
}

searchInput.addEventListener("input", renderMenu);
desktopMql.addEventListener("change", renderMenu);
init();
