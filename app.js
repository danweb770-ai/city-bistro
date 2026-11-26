const menuContainer = document.getElementById("menu-container");
const tabsContainer = document.getElementById("category-tabs");
const searchInput = document.getElementById("menu-search");
const noticeEl = document.getElementById("preview-notice");
const statusTextEl = document.getElementById("open-status-text");
const statusDotEl = document.getElementById("open-status-dot");

let menuData = { categories: [] };
let activeCategory = "all";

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

  let isOpen = false;
  if (day >= 1 && day <= 5) {
    isOpen = minutes >= 7 * 60 && minutes < 17 * 60;
  } else if (day === 6) {
    isOpen = minutes >= 8 * 60 && minutes < 14 * 60;
  }

  if (isOpen) {
    statusTextEl.textContent = day === 6 ? "Jetzt geöffnet · bis 14:00 Uhr" : "Jetzt geöffnet · bis 17:00 Uhr";
    statusDotEl.classList.remove("closed");
  } else {
    statusTextEl.textContent = day === 0 ? "Sonntags geschlossen" : "Derzeit geschlossen";
    statusDotEl.classList.add("closed");
  }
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
    menuContainer.classList.remove("is-single");
    menuContainer.innerHTML = `<div class="empty-state">Keine passenden Einträge gefunden.</div>`;
    return;
  }

  menuContainer.classList.toggle("is-single", filteredCategories.length === 1);

  menuContainer.innerHTML = filteredCategories
    .map(
      (cat) => `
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
                <span class="item-price">${escapeHtml(item.price)}</span>
              </div>
              ${item.description ? `<p class="item-desc">${escapeHtml(item.description)}</p>` : ""}
            </li>
          `
            )
            .join("")}
        </ul>
      </section>
    `
    )
    .join("");
}

async function init() {
  updateOpenStatus();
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
init();
