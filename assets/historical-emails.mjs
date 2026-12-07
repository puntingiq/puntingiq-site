const panel = document.querySelector(".historical-emails");
const list = document.querySelector("#historical-emails-list");
const endpoint = "https://api.github.com/repos/puntingiq/puntingiq-site/releases/tags/historical-tipping-sheets";
const prefix = "https://github.com/puntingiq/puntingiq-site/releases/download/historical-tipping-sheets/";

panel.addEventListener("toggle", async () => {
  if (!panel.open || panel.dataset.loaded === "true") return;
  list.textContent = "Loading historical emails…";
  try {
    const response = await fetch(endpoint, { headers: { Accept: "application/vnd.github+json" } });
    if (response.status === 404) {
      list.textContent = "No historical emails are available yet.";
      panel.dataset.loaded = "true";
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const release = await response.json();
    if (!Array.isArray(release.assets)) throw new Error("Invalid archive response");
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const today = `${fields.year}-${fields.month}-${fields.day}`;
    const first = new Date(`${today}T00:00:00Z`);
    first.setUTCDate(first.getUTCDate() - 29);
    const cutoff = first.toISOString().slice(0, 10);
    const assets = release.assets.filter((asset) => {
      const match = /^tipping-sheet-(\d{4}-\d{2}-\d{2})\.pdf$/.exec(asset.name);
      return match && match[1] >= cutoff && match[1] <= today &&
        asset.browser_download_url === prefix + asset.name;
    }).sort((a, b) => b.name.localeCompare(a.name));
    list.replaceChildren();
    if (!assets.length) {
      list.textContent = "No historical emails are available yet.";
    } else {
      const ul = document.createElement("ul");
      for (const asset of assets) {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = asset.browser_download_url;
        link.textContent = `Tipping sheet — ${asset.name.slice(14, 24)} (PDF)`;
        li.appendChild(link);
        ul.appendChild(li);
      }
      list.appendChild(ul);
    }
    panel.dataset.loaded = "true";
  } catch (error) {
    console.error("Could not load historical emails:", error);
    list.textContent = "The archive could not be loaded. Please try again later.";
  }
});
