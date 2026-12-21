const profileCache = new Map();

function item(tag, className = "", text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function addStyles() {
  if (document.getElementById("horse-profile-styles")) return;
  const style = item("style");
  style.id = "horse-profile-styles";
  style.textContent = `
    .horse-profile-button{background:none;border:0;padding:0;color:#a8ddff;font:inherit;font-weight:700;text-decoration:underline;text-align:left;cursor:pointer}
    .horse-profile-button:focus-visible{outline:3px solid #76a9ff;outline-offset:3px}
    .horse-profile-panel{grid-column:1/-1;min-width:0;margin-top:10px;padding:12px;border:1px solid #405776;border-radius:8px;background:#101d2e;color:#edf3ff;font-size:12px;line-height:1.55;overflow-wrap:anywhere}
    .horse-profile-panel[hidden]{display:none}
    .horse-profile-panel strong{display:block;color:#d4e7fa;margin:10px 0 4px}
    .horse-profile-panel p{margin:5px 0}
    .horse-profile-panel details{margin:6px 0}
    .horse-profile-panel summary{cursor:pointer;color:#a8ddff}
    .horse-profile-banner{margin-bottom:12px;padding:12px;border:1px solid #6c91bd;border-radius:8px;background:#1a3451}
    .horse-profile-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    .horse-profile-metric-label{display:block;color:#c5ddf6;font-size:10px;font-weight:700;line-height:1.3}
    .horse-profile-metric-value{display:block;margin-top:3px;color:#fff;font-size:17px;font-weight:700}
    .horse-profile-factor-positive{color:#9fe0bb}
    .horse-profile-factor-caution{color:#f2cc82}
    .horse-profile-factor-neutral{color:#d4e7fa}
    .horse-profile-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px}
    .horse-profile-stat-group{min-width:0;padding:8px;border:1px solid #405776;border-radius:6px}
    .horse-profile-stat-group strong{margin:0 0 4px}
    .horse-profile-stat{display:flex;justify-content:space-between;gap:8px}
    .horse-profile-stat span:last-child{text-align:right}
    .horse-profile-note{color:#bdcfe1}
    .horse-profile-long-form{margin-top:12px!important}
    .horse-profile-long-form>summary{font-weight:700}
  `;
  document.head.append(style);
}

function renderProfile(panel, profile) {
  if (!Array.isArray(profile.assessment) || !Array.isArray(profile.context) ||
      !Array.isArray(profile.details) || !Array.isArray(profile.recent_runs) ||
      !profile.metrics || typeof profile.metrics !== "object") {
    throw new Error("The saved profile is incomplete.");
  }
  const banner = item("div", "horse-profile-banner");
  const metrics = item("div", "horse-profile-metrics");
  for (const [label, value, percent] of [
    ["WIN %", profile.metrics.win_probability, true],
    ["PLACE %", profile.metrics.place_probability, true],
    ["TOTAL MODEL RATING", profile.metrics.model_rating, false],
  ]) {
    const metric = item("div");
    metric.append(item("span", "horse-profile-metric-label", label),
      item("span", "horse-profile-metric-value", formatProfileMetric(value, percent)));
    metrics.append(metric);
  }
  banner.append(metrics);
  const repeatedMetrics = [
    ["win_probability", /^Model win chance: [-+]?\d+(?:\.\d+)?%\.$/],
    ["place_probability", /^Model place chance: [-+]?\d+(?:\.\d+)?%\.$/],
    ["model_rating", /^Model rating: [-+]?\d+(?:\.\d+)?\.$/],
  ];
  const assessment = profile.assessment.filter(line => !repeatedMetrics.some(([key, pattern]) =>
    typeof profile.metrics[key] === "number" && Number.isFinite(profile.metrics[key]) && pattern.test(line)));
  const factors = Array.isArray(profile.factors) ? profile.factors.filter(factor => factor.tone !== "caution") :
    assessment.map(text => ({ tone: "neutral", text }));
  if (factors.length) {
    banner.append(item("strong", "", "Why this horse?"));
    factors.forEach(factor => banner.append(item("p", `horse-profile-factor-${factor.tone}`, factor.text)));
  }
  panel.replaceChildren(banner);
  const cautions = Array.isArray(profile.factors) ? profile.factors.filter(factor => factor.tone === "caution") : [];
  if (cautions.length) {
    panel.append(item("strong", "", "Factors to watch"));
    cautions.slice(0, 3).forEach(factor => panel.append(item("p", "horse-profile-factor-caution", factor.text)));
  }
  if (profile.summary) {
    panel.append(item("strong", "", "PuntingIQ assessment"), item("p", "", profile.summary));
  }
  panel.append(item("strong", "", profile.statistics ? "Form & statistics" : "Form and conditions"));
  if (profile.statistics) renderStatistics(panel, profile.statistics);
  profile.context.forEach(line => panel.append(item("p", "", line)));
  if (profile.details.length) panel.append(item("p", "", profile.details.join(" · ")));
  if (profile.racecard_comment) {
    panel.append(item("strong", "", "RacingAPI racecard comment"),
      item("p", "", profile.racecard_comment));
  }
  const longForm = item("details", "horse-profile-long-form");
  longForm.append(item("summary", "", "Long form"));
  if (!profile.recent_runs.length) longForm.append(item("p", "", "No verified prior race history available."));
  profile.recent_runs.forEach(run => {
    const detail = item("details");
    detail.append(item("summary", "", run.summary), item("p", "", run.detail));
    if (run.position !== undefined) {
      detail.append(item("p", "", `Field size: N/A · Days since previous start: ${
        run.days_since_previous ?? "N/A"} · Starting price: ${run.starting_price || "N/A"}`));
    }
    if (run.comment) detail.append(item("p", "", `RacingAPI result comment: ${run.comment}`));
    longForm.append(detail);
  });
  panel.append(longForm);
}

function formatRecord(record) {
  if (!record) return "N/A";
  return `${record.starts}:${record.wins}-${record.seconds}-${record.thirds}`;
}

function renderStatistics(panel, stats) {
  const grid = item("div", "horse-profile-grid");
  const rate = value => typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(1)}%` : "N/A";
  const show = value => value === null || value === undefined || value === "" ? "N/A" : String(value);
  const group = (title, rows) => {
    const box = item("div", "horse-profile-stat-group");
    box.append(item("strong", "", title));
    rows.forEach(([label, value]) => {
      const row = item("div", "horse-profile-stat");
      row.append(item("span", "", label), item("span", "", value));
      box.append(row);
    });
    grid.append(box);
  };
  group("Recorded career", [
    ["Starts: 1st-2nd-3rd", formatRecord(stats.career)],
    ["Win", rate(stats.career?.win_rate)], ["Place", rate(stats.career?.place_rate)],
  ]);
  group("Conditions", [
    ["Track", formatRecord(stats.track)], ["Distance", formatRecord(stats.distance)],
    ["Distance win", rate(stats.distance?.win_rate)], ["Distance place", rate(stats.distance?.place_rate)],
    ["Track / distance", formatRecord(stats.track_distance)],
    ...["firm", "good", "soft", "heavy", "synthetic"].map(key =>
      [key[0].toUpperCase() + key.slice(1), formatRecord(stats.conditions[key])]),
  ]);
  group("Race profile", [
    ["Age", show(stats.race.age)], ["Sex", show(stats.race.sex)],
    ["Barrier", show(stats.race.barrier)], ["Weight", show(stats.race.weight)],
    ["Jockey", show(stats.race.jockey)], ["Trainer", show(stats.race.trainer)],
    ["Days since last start", show(stats.race.days_since_last_start)],
  ]);
  const connectionRows = [];
  for (const role of ["jockey", "trainer"]) {
    const label = role[0].toUpperCase() + role.slice(1);
    const record = stats.connections[role];
    connectionRows.push([`${label} starts: 1st-2nd-3rd`, formatRecord(record)],
      [`${label} win`, rate(record?.win_rate)], [`${label} place`, rate(record?.place_rate)]);
  }
  group("Connections · prior 12 months", connectionRows);
  panel.append(item("p", "horse-profile-note",
    "Statistics use verified recorded results; the available history may be incomplete."),
  grid);
}

export function formatProfileMetric(value, percent) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Not available";
  return `${(percent ? value * 100 : value).toFixed(1)}${percent ? "%" : ""}`;
}

async function loadProfile(tier, raceId, runnerId) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const key = `${day}:${tier}:${raceId}:${runnerId}`;
  if (!profileCache.has(key)) {
    const pending = (async () => {
      const query = new URLSearchParams({ race: raceId, runner: runnerId });
      const response = await fetch(`/premium-content/${tier}/horse-profile.json?${query}`, {
        credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json" }, signal: AbortSignal.timeout(25000),
      });
      if (response.redirected || !response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("Please sign in again to view this profile.");
      }
      if (!response.ok) throw new Error(response.status === 404 ?
        "This horse's profile is not available yet." : "The horse profile could not be loaded. Please try again.");
      const profile = await response.json();
      if (profile.business_date !== day) throw new Error("The horse profile is not from today.");
      return profile;
    })();
    profileCache.set(key, pending);
    pending.catch(() => profileCache.delete(key));
  }
  return profileCache.get(key);
}

export function horseProfileControl(label, tier, raceId, runnerId) {
  addStyles();
  const button = item("button", "horse-profile-button");
  button.type = "button";
  button.append(label);
  button.setAttribute("aria-expanded", "false");
  const panel = item("div", "horse-profile-panel");
  panel.hidden = true;
  button.addEventListener("click", async () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden || panel.dataset.loaded === "true") return;
    panel.setAttribute("aria-busy", "true");
    panel.textContent = "Loading saved horse profile…";
    try {
      const profile = await loadProfile(tier, String(raceId), String(runnerId));
      renderProfile(panel, profile);
      panel.dataset.loaded = "true";
    } catch (error) {
      panel.textContent = error.message;
      console.error("TrackIQ horse profile:", error);
    } finally {
      panel.removeAttribute("aria-busy");
    }
  });
  return { button, panel };
}

function mountBriefProfiles() {
  const script = document.querySelector("script[data-profile-tier]");
  const tier = script?.dataset.profileTier;
  if (!["starter", "value", "pro"].includes(tier)) return;
  document.querySelectorAll(".runner-identity[data-profile-race][data-profile-runner]").forEach(identity => {
    const name = identity.querySelector("strong");
    if (!name) return;
    const { button, panel } = horseProfileControl(name.cloneNode(true), tier,
      identity.dataset.profileRace, identity.dataset.profileRunner);
    name.replaceWith(button);
    button.after(panel);
  });
}

if (typeof document !== "undefined") mountBriefProfiles();
