const profileCache = new Map();
const observedProfileTables = new WeakSet();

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
    .horse-profile-panel{grid-column:1/-1;min-width:0;margin-top:10px;padding:12px;border:1px solid #405776;border-radius:8px;background:#101d2e;color:#edf3ff;font-size:12px;line-height:1.55;overflow-wrap:anywhere;container-type:inline-size}
    .horse-profile-panel[hidden]{display:none}
    .horse-profile-details-row[hidden]{display:none}
    .horse-profile-details-row>td{padding:0}
    .horse-profile-details-row .horse-profile-panel{position:sticky;left:0;box-sizing:border-box;width:100%;max-width:var(--horse-profile-viewport-width,100%);margin:0}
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
    .horse-profile-verdict{margin-top:10px;padding:12px;border:1px solid #527aa6;border-radius:8px;background:#172e49;color:#fff}
    .horse-profile-panel .horse-profile-verdict strong{margin:0 0 4px;color:#fff}
    .horse-profile-panel .horse-profile-verdict p{margin:0;color:#fff}
    .horse-profile-selection{margin-top:8px;padding:8px 12px;border:1px solid #6c91bd;border-left:4px solid #6c91bd;border-radius:6px;background:#172b40}
    .horse-profile-selection.value-edge{border-left-color:#58c99a}
    .horse-profile-selection.system-bets{border-left-color:#76a9ff}
    .horse-profile-selection.best-bets{border-left-color:#e7bc6c}
    .horse-profile-selection.founders-premium{border-left-color:#bca2ed}
    .horse-profile-panel .horse-profile-selection strong{margin:0 0 2px;color:#fff;font-size:11px}
    .horse-profile-panel .horse-profile-selection p{margin:0}
    .horse-profile-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
    @container (max-width:760px){.horse-profile-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @container (max-width:460px){.horse-profile-grid{grid-template-columns:minmax(0,1fr)}}
    .horse-profile-stat-group{min-width:0;padding:8px;border:1px solid #405776;border-radius:6px}
    .horse-profile-stat-group strong{margin:0 0 4px}
    .horse-profile-stat{display:flex;justify-content:space-between;gap:8px}
    .horse-profile-stat span:last-child{text-align:right}
    .horse-profile-stat-subheading{display:block;color:#d4e7fa;font-weight:700;margin:8px 0 2px}
    .horse-profile-record-key{color:#bdcfe1;font-size:11px}
    .horse-profile-note{color:#bdcfe1}
    .horse-profile-long-form{margin-top:12px!important}
    .horse-profile-long-form>summary{font-weight:700}
    .horse-profile-panel .horse-profile-run{margin:3px 0;border:1px solid #344a65;border-radius:5px;background:#16253a}
    .horse-profile-panel .horse-profile-run:nth-of-type(even){background:#1b2c43}
    .horse-profile-run>summary{padding:5px 8px;line-height:1.4}
    .horse-profile-panel .horse-profile-run>p{margin:6px 8px}
  `;
  document.head.append(style);
}

function renderProfile(panel, profile, sourceRow) {
  if (!Array.isArray(profile.assessment) || !Array.isArray(profile.context) ||
      !Array.isArray(profile.details) || !Array.isArray(profile.recent_runs) ||
      !profile.metrics || typeof profile.metrics !== "object") {
    throw new Error("The saved profile is incomplete.");
  }
  const writeups = Array.isArray(profile.selection_writeups) ? profile.selection_writeups : [];
  panel.replaceChildren();
  if (writeups.length) {
    const human = item("div", "horse-profile-verdict");
    human.append(item("strong", "", "WHY THIS HORSE?"));
    const displayed = new Set();
    writeups.forEach(writeup => {
      human.append(item("strong", "", writeup.system));
      writeup.paragraphs.forEach(text => {
        if (!displayed.has(text)) human.append(item("p", "", text));
        displayed.add(text);
      });
    });
    (profile.selection_context || []).forEach(text => human.append(item("p", "", text)));
    if (profile.recent_runs.length) {
      human.append(item("strong", "", "Recent runs"));
      profile.recent_runs.slice(0, 5).forEach(run => human.append(item("p", "", run.detail)));
    }
    if (profile.ai_comparison) {
      human.append(item("strong", "", "AI Race-by-Race comparison"),
        item("p", "", profile.ai_comparison));
    }
    panel.append(human);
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
  const selectionDetails = Array.isArray(profile.factors) ? assessment.filter(line =>
    /^(?:System Bet|Best Bet|Value Edge|Value Hunt|Top Pick|Founder's Premium|Trophy Horses?|Elite Winner)\b/i.test(line)) : [];
  const supportingFactors = Array.isArray(profile.factors) ? profile.factors.filter(factor =>
    factor.tone !== "caution" && !selectionDetails.includes(factor.text)) :
    assessment.map(text => ({ tone: "neutral", text }));
  const factors = supportingFactors.filter(factor => !profile.summary?.startsWith(factor.text));
  if (factors.length) {
    banner.append(item("strong", "", writeups.length ? "Additional form and model factors" : "Why this horse?"));
    factors.slice(0, 3).forEach(factor => banner.append(item("p", `horse-profile-factor-${factor.tone}`, factor.text)));
  }
  if (Array.isArray(profile.factors)) {
    if (selectionDetails.length && !writeups.length) {
      const details = item("details");
      details.append(item("summary", "", "Published selection details"));
      selectionDetails.forEach(line => details.append(item("p", "", line)));
      banner.append(details);
    }
  }
  panel.append(banner);
  const cautions = Array.isArray(profile.factors) ? profile.factors.filter(factor => factor.tone === "caution") : [];
  if (cautions.length) {
    panel.append(item("strong", "", "Factors to watch"));
    cautions.slice(0, 2).forEach(factor => panel.append(item("p", "horse-profile-factor-caution", factor.text)));
  }
  if (profile.summary) {
    const verdict = item("div", "horse-profile-verdict");
    verdict.append(item("strong", "", writeups.length ? "AI MODEL ASSESSMENT" : "PUNTINGIQ VERDICT"),
      item("p", "", profile.summary));
    panel.append(verdict);
  }
  const selectionStatuses = [];
  if (Array.isArray(profile.published_selections)) {
    profile.published_selections.forEach(selection => {
      const classes = {
        "Value Edge": "value-edge", "Best Bets": "best-bets",
        "System Bets": "system-bets", "Founder's Premium": "founders-premium",
      };
      if (!classes[selection.system]) return;
      const strip = item("div", `horse-profile-selection ${classes[selection.system]}`);
      const title = `PUBLISHED ${selection.system.toUpperCase()} SELECTION`;
      const units = typeof selection.units === "number" ?
        `${selection.units} UNIT${selection.units === 1 ? "" : "S"}` : "Units not recorded";
      const bet = selection.bet ?
        (/\d+(?:\.\d+)?\s*(?:u\b|units?\b)/i.test(selection.bet) ?
          selection.bet : `${units} ${selection.bet}`) :
        `${units} ${selection.bet_type || "Bet type not recorded"}`;
      const odds = [];
      if (typeof selection.win_odds === "number") odds.push(`PUBLISHED WIN ODDS $${selection.win_odds.toFixed(2)}`);
      else odds.push("Published WIN odds not recorded");
      if (typeof selection.place_odds === "number" &&
          (!selection.bet_type && !selection.bet || /\bPLACE\b/i.test(selection.bet || selection.bet_type))) {
        odds.push(`PUBLISHED PLACE ODDS $${selection.place_odds.toFixed(2)}`);
      }
      const status = item("span");
      selectionStatuses.push({ status, scratched: selection.scratched });
      const details = item("p");
      details.append(status, item("span", "", [bet, ...odds].join(" | ")));
      strip.append(item("strong", "", title), details);
      panel.append(strip);
    });
  }
  panel.append(item("strong", "", profile.statistics ? "Form & statistics" : "Form and conditions"));
  if (profile.statistics) renderStatistics(panel, profile.statistics);
  if (!profile.statistics) {
    profile.context.forEach(line => panel.append(item("p", "", line)));
    if (profile.details.length) panel.append(item("p", "", profile.details.join(" · ")));
  }
  const longForm = item("details", "horse-profile-long-form");
  longForm.append(item("summary", "", "Long form"));
  if (profile.racecard_comment) {
    longForm.append(item("strong", "", "RacingAPI racecard comment"),
      item("p", "", profile.racecard_comment));
  }
  if (!profile.recent_runs.length) longForm.append(item("p", "", "No verified prior race history available."));
  profile.recent_runs.forEach(run => {
    const detail = item("details", "horse-profile-run");
    detail.append(item("summary", "", formatRunSummary(run)), item("p", "", run.detail));
    if (run.position !== undefined) {
      detail.append(item("p", "", `Field size: N/A · Days since previous start: ${
        run.days_since_previous ?? "N/A"} · Starting price: ${run.starting_price || "N/A"}`));
    }
    if (run.comment) detail.append(item("p", "", `RacingAPI result comment: ${run.comment}`));
    longForm.append(detail);
  });
  panel.append(longForm);
  const updateSelectionStatus = () => selectionStatuses.forEach(({ status, scratched }) => {
    status.textContent = scratched || sourceRow?.dataset?.scratched === "true" ? "SCRATCHED — NO BET | " : "";
  });
  updateSelectionStatus();
  return updateSelectionStatus;
}

function formatRunSummary(run) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T\S+)? · (.+) R(\d+) · position (\d+)$/.exec(run.summary);
  if (!match) return run.summary;
  const position = Number(match[4]);
  const suffix = position % 100 >= 11 && position % 100 <= 13 ? "th" :
    ({ 1: "st", 2: "nd", 3: "rd" }[position % 10] || "th");
  const date = new Date(`${match[1]}T00:00:00Z`);
  const formattedDate = Number.isNaN(date.getTime()) ? match[1] :
    new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric",
      timeZone: "UTC" }).format(date);
  return [`${match[2]} R${match[3]}`, `${position}${suffix}`, formattedDate,
    ...[run.distance, run.condition, run.race_class].filter(Boolean)].join(" | ");
}

function formatRecord(record) {
  if (!record) return "N/A";
  return `${record.starts}:${record.wins}-${record.seconds}-${record.thirds}`;
}

function renderStatistics(panel, stats) {
  const grid = item("div", "horse-profile-grid");
  const rate = value => typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(1)}%` : "N/A";
  const show = value => value === null || value === undefined || value === "" ? "N/A" : String(value);
  const group = (title, rows, key = "") => {
    const box = item("div", "horse-profile-stat-group");
    box.append(item("strong", "", title));
    if (key) box.append(item("p", "horse-profile-record-key", key));
    rows.forEach(([label, value]) => {
      if (value === null) {
        box.append(item("span", "horse-profile-stat-subheading", label));
        return;
      }
      const row = item("div", "horse-profile-stat");
      row.append(item("span", "", label), item("span", "", value));
      box.append(row);
    });
    grid.append(box);
  };
  group("Recorded career", [
    ["Starts", show(stats.career?.starts)], ["Wins", show(stats.career?.wins)],
    ["Seconds", show(stats.career?.seconds)], ["Thirds", show(stats.career?.thirds)],
    ["Win rate", rate(stats.career?.win_rate)], ["Place rate", rate(stats.career?.place_rate)],
  ]);
  group("Recorded Conditions", [
    ["Track", formatRecord(stats.track)], ["Distance", formatRecord(stats.distance)],
    ...(stats.distance?.starts > 0 ?
      [["Distance win", rate(stats.distance.win_rate)], ["Distance place", rate(stats.distance.place_rate)]] : []),
    ["Track / distance", formatRecord(stats.track_distance)],
    ...["firm", "good", "soft", "heavy", "synthetic"].map(key =>
      [key[0].toUpperCase() + key.slice(1), formatRecord(stats.conditions[key])]),
  ], "Record format: starts : wins-seconds-thirds");
  group("Race profile", [
    ["Age", show(stats.race.age)], ["Sex", show(stats.race.sex)],
    ["Barrier", show(stats.race.barrier)], ["Weight", show(stats.race.weight)],
    ["Jockey", show(stats.race.jockey)], ["Trainer", show(stats.race.trainer)],
    ["Days since last start", show(stats.race.days_since_last_start)],
    ["Distance", show(stats.race.distance)], ["Track condition", show(stats.race.condition)],
    ...[["Recent form (oldest first)", "recent_form"], ["Recent distances (oldest first)", "recent_distances"],
      ["Race grade", "race_class"],
      ["Last-start grade", "previous_class"], ["Last-start weight", "previous_weight"],
      ["Last-start distance", "previous_distance"], ["Last-start condition", "previous_condition"]]
      .filter(([, key]) => Object.hasOwn(stats.race, key))
      .map(([label, key]) => [label, show(stats.race[key])]),
  ]);
  const connectionRows = [];
  for (const role of ["jockey", "trainer"]) {
    const label = role[0].toUpperCase() + role.slice(1);
    const record = stats.connections[role];
    connectionRows.push([`${label}: ${show(stats.race[role])}`, null],
      ["Starts", show(record?.starts)], ["Wins", show(record?.wins)],
      ["Seconds", show(record?.seconds)], ["Thirds", show(record?.thirds)],
      ["Win rate", rate(record?.win_rate)], ["Place rate", rate(record?.place_rate)]);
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

export function horseProfileControl(label, tier, raceId, runnerId, sourceRow = null) {
  addStyles();
  const button = item("button", "horse-profile-button");
  button.type = "button";
  button.append(label);
  button.setAttribute("aria-expanded", "false");
  const panel = item("div", "horse-profile-panel");
  panel.hidden = true;
  let updateSelectionStatus = () => {};
  if (sourceRow) {
    new MutationObserver(() => updateSelectionStatus()).observe(sourceRow, {
      attributes: true, attributeFilter: ["data-scratched"],
    });
  }
  button.addEventListener("click", async () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden || panel.dataset.loaded === "true") return;
    panel.setAttribute("aria-busy", "true");
    panel.textContent = "Loading saved horse profile…";
    try {
      const profile = await loadProfile(tier, String(raceId), String(runnerId));
      updateSelectionStatus = renderProfile(panel, profile, sourceRow);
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
    if (identity.dataset.horseProfileMounted === "true") return;
    const name = identity.querySelector("strong");
    if (!name) return;
    const row = identity.closest("tr");
    const { button, panel } = horseProfileControl(name.cloneNode(true), tier,
      identity.dataset.profileRace, identity.dataset.profileRunner, row);
    const table = row?.closest("table");
    if (row && table) {
      const detailsRow = item("tr", "horse-profile-details-row");
      const cell = item("td");
      detailsRow.hidden = true;
      cell.append(panel);
      detailsRow.append(cell);
      const updateSpan = () => {
        cell.colSpan = Array.from(row.cells).reduce((total, current) => total + current.colSpan, 0);
      };
      updateSpan();
      new MutationObserver(updateSpan).observe(row, { childList: true });
      const wrapper = table.parentElement;
      if (wrapper && !observedProfileTables.has(wrapper)) {
        observedProfileTables.add(wrapper);
        const updateWidth = () => {
          if (wrapper.clientWidth) {
            wrapper.style.setProperty("--horse-profile-viewport-width", `${wrapper.clientWidth}px`);
          }
        };
        updateWidth();
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(updateWidth).observe(wrapper);
        else window.addEventListener("resize", updateWidth);
      }
      button.addEventListener("click", () => {
        updateSpan();
        detailsRow.hidden = panel.hidden;
      });
      row.after(detailsRow);
    } else {
      name.after(panel);
    }
    name.replaceWith(button);
    identity.dataset.horseProfileMounted = "true";
  });
}

if (typeof document !== "undefined") mountBriefProfiles();
