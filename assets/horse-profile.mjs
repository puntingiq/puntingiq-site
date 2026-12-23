const profileCache = new Map();
const observedProfileTables = new WeakSet();
const resultContexts = new WeakMap();

function resultContext(doc) {
  if (!resultContexts.has(doc)) {
    const context = { detail: doc[Symbol.for("puntingiq.profile-results")] || null, listeners: new Set() };
    doc.addEventListener?.("puntingiq:profile-results", event => {
      context.detail = event.detail;
      for (const listener of context.listeners) listener(context.detail);
    });
    resultContexts.set(doc, context);
  }
  return resultContexts.get(doc);
}

export function verifiedProfileResult(data, runner, selections) {
  if (!data?.systems) return null;
  const found = [];
  for (const selection of selections) {
    const rows = data.systems[selection.system]?.rows || [];
    const matches = rows.filter(row => row.venue === runner.venue && row.number === runner.race_number &&
      row.runner_number === runner.number && row.horse === runner.horse);
    if (matches.length > 1) return { status: "conflict" };
    if (matches.length) found.push({ selection, row: matches[0] });
  }
  const final = found.filter(entry => entry.row.status === "final");
  if (final.length && found.some(entry => entry.row.status === "refunded")) return { status: "conflict" };
  if (final.length) {
    const first = final[0].row;
    if (!(Number.isInteger(first.position) && first.position > 0) && first.label !== "Did not finish") {
      return { status: "conflict" };
    }
    if (final.some(entry => entry.row.position !== first.position || entry.row.label !== first.label)) {
      return { status: "conflict" };
    }
    return { status: "final", label: first.label, position: first.position,
      returns: final.filter(({ selection, row }) =>
        Number.isFinite(row.hypothetical_win_return) && row.hypothetical_win_return >= 0 &&
        Number.isFinite(row.hypothetical_win_price) && row.hypothetical_win_price > 1 &&
        row.hypothetical_win_price === selection.win_odds)
        .map(({ selection, row }) => ({ system: selection.system, value: row.hypothetical_win_return })) };
  }
  const refunds = found.filter(entry => entry.row.status === "refunded");
  if (refunds.length) return { status: "refunded", label: refunds[0].row.label };
  return null;
}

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
    .selection-analysis{display:grid;gap:12px}
    .selection-analysis>*{min-width:0}
    .sa-header,.sa-verdict,.sa-section{padding:16px;border:1px solid #405776;border-radius:10px;background:#17283f}
    .sa-header{background:linear-gradient(120deg,#203f61,#14273e)}
    .sa-header-top{display:flex;align-items:center;gap:14px}
    .sa-silk{width:48px;height:55px;object-fit:contain;flex:none}
    .horse-profile-panel .sa-eyebrow{margin:0;color:#a8ddff;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
    .horse-profile-panel .sa-name{margin:2px 0;color:#fff;font-size:21px;line-height:1.2}
    .sa-badges{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
    .sa-badge{padding:3px 8px;border-radius:4px;background:#315879;color:#fff;font-size:10px;font-weight:700;letter-spacing:.04em}
    .sa-badge.best-bets{background:#755b2f}
    .horse-profile-panel .sa-heading{margin:0 0 8px;color:#fff;font-size:15px;line-height:1.3}
    .sa-verdict{border-left:4px solid #e7bc6c;background:#1a304a}
    .horse-profile-panel .sa-verdict p{margin:6px 0;line-height:1.65}
    .sa-odds{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:7px;margin-top:12px}
    .sa-odds-card,.sa-compare-card,.sa-factor,.sa-run,.sa-performance-card{min-width:0;padding:10px;border:1px solid #405776;border-radius:7px;background:#102238}
    .horse-profile-panel .sa-odds-card strong,.horse-profile-panel .sa-factor strong,.horse-profile-panel .sa-compare-card strong,.horse-profile-panel .sa-performance-card strong{margin:0 0 4px;color:#fff}
    .sa-factor-grid,.sa-comparison,.sa-performance-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .sa-factor-status{display:block;color:#a8ddff;font-size:10px;text-transform:uppercase}
    .sa-factor-status.not-qualified{color:#f2cc82}
    .sa-factor-status.not-assessed,.sa-factor-status.not-recorded{color:#bdcfe1}
    .horse-profile-panel .sa-factor p,.horse-profile-panel .sa-run p,.horse-profile-panel .sa-compare-card p,.horse-profile-panel .sa-performance-card p{margin:4px 0}
    .sa-runs{display:grid;gap:6px}
    .sa-note{color:#bdcfe1;font-size:11px;line-height:1.5}
    .sa-performance-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 8px}
    .sa-secondary{margin-top:0!important}
    .sa-premium-header{border:0;background:#1a3451}
    .sa-premium-header .sa-verdict{margin-top:14px;padding:12px 0 0;border:0;border-top:1px solid #57718c;border-radius:0;background:transparent}
    .sa-highlights{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
    .sa-highlight{padding:4px 8px;border-radius:4px;background:#214f45;color:#c5f7df;font-size:11px;font-weight:700}
    .sa-risk{color:#f7d593}
    .sa-intelligence,.sa-connections,.sa-filter-section{border:0;background:#17283f}
    .sa-intelligence .sa-factor,.sa-connections .sa-factor{border:0;border-top:2px solid #526981;border-radius:0;background:transparent}
    .sa-intelligence .sa-factor.positive{border-top-color:#6dc69a}
    .sa-intelligence-label{color:#a7e8c2;font-size:10px;font-weight:700;text-transform:uppercase}
    .sa-filter-row{padding:9px 0;border-bottom:1px solid #405776}
    .sa-filter-row:last-child{border-bottom:0}
    .sa-filter-status{display:block;color:#bdcfe1;font-size:11px}
    .sa-filter-status.pass{color:#a7e8c2}
    .sa-filter-status.fail{color:#ffb4a9}
    @container (max-width:500px){.sa-factor-grid,.sa-comparison,.sa-performance-grid{grid-template-columns:minmax(0,1fr)}}
  `;
  document.head.append(style);
}

function renderProfile(panel, profile, sourceRow) {
  if (!Array.isArray(profile.assessment) || !Array.isArray(profile.context) ||
      !Array.isArray(profile.details) || !Array.isArray(profile.recent_runs) ||
      !profile.metrics || typeof profile.metrics !== "object") {
    throw new Error("The saved profile is incomplete.");
  }
  if (profile.selection_analysis) return renderSelectionAnalysis(panel, profile, sourceRow);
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

function renderSelectionAnalysis(panel, profile, sourceRow) {
  const analysis = profile.selection_analysis;
  const enhanced = Array.isArray(analysis.positives) && Array.isArray(analysis.intelligence) &&
    Array.isArray(analysis.risks);
  const runner = analysis.runner;
  const race = profile.statistics?.race || {};
  const selected = (profile.published_selections || []).filter(selection =>
    ["Best Bets", "System Bets"].includes(selection.system));
  const root = item("article", "selection-analysis");
  const header = item("header", enhanced ? "sa-header sa-premium-header" : "sa-header");
  const top = item("div", "sa-header-top");
  if (/^https:\/\//i.test(runner.silk_url || "")) {
    const silk = item("img", "sa-silk");
    silk.src = runner.silk_url;
    silk.alt = "";
    silk.loading = "lazy";
    top.append(silk);
  }
  const identity = item("div");
  identity.append(item("p", "sa-eyebrow", [runner.venue, runner.race_number ? `Race ${runner.race_number}` : ""]
    .filter(Boolean).join(" | ")),
  item("h3", "sa-name", `${runner.number ? `#${runner.number} ` : ""}${runner.horse}`));
  const badges = item("div", "sa-badges");
  profile.selection_writeups.forEach(writeup => badges.append(item("span",
    `sa-badge ${writeup.system === "Best Bets" ? "best-bets" : "system-bets"}`,
    `${writeup.system === "Best Bets" ? "BEST BET" : "SYSTEM BET"}${enhanced ? " | QUALIFIED" : ""}`)));
  identity.append(badges, item("p", "", [
    race.jockey && `Jockey: ${race.jockey}`, race.trainer && `Trainer: ${race.trainer}`,
    race.barrier && `Barrier: ${race.barrier}`,
  ].filter(Boolean).join(" · ")), item("p", "sa-note",
    analysis.model_rank ? `Archived AI rank: #${analysis.model_rank}` : "Archived AI rank unavailable"));
  top.append(identity);
  header.append(top);
  let verdict;
  if (enhanced) {
    verdict = item("section", "sa-verdict");
    verdict.append(item("h4", "sa-heading", "WHY PUNTINGIQ SELECTED THIS HORSE"),
      item("p", "", analysis.verdict[0] || analysis.overview));
    if (analysis.positives.length) {
      const highlights = item("div", "sa-highlights");
      analysis.positives.forEach(positive => highlights.append(item("span", "sa-highlight", `✓ ${positive.label}`)));
      verdict.append(highlights);
    }
    if (analysis.risks.length) verdict.append(item("p", "sa-risk", `TO WATCH: ${analysis.risks.slice(0, 2).join(" ")}`));
  }
  const statuses = [];
  if (selected.length) {
    const odds = item("div", "sa-odds");
    selected.forEach(selection => {
      const card = item("div", "sa-odds-card");
      const units = typeof selection.units === "number" ?
        `${selection.units} unit${selection.units === 1 ? "" : "s"}` : "";
      const bet = selection.bet ? (units && !/\d+(?:\.\d+)?\s*(?:u\b|units?\b)/i.test(selection.bet) ?
        `${units} ${selection.bet}` : selection.bet) : [units, selection.bet_type].filter(Boolean).join(" ");
      const prices = [
        typeof selection.win_odds === "number" ? `WIN $${selection.win_odds.toFixed(2)}` : "",
        typeof selection.place_odds === "number" ? `PLACE $${selection.place_odds.toFixed(2)}` : "",
      ].filter(Boolean).join(" · ");
      const status = item("span");
      statuses.push({ status, scratched: selection.scratched });
      card.append(item("strong", "", `PUBLISHED ${selection.system.toUpperCase()}`), status);
      if (prices) card.append(item("p", "", prices));
      if (bet) card.append(item("p", "", bet));
      odds.append(card);
    });
    header.append(odds, item("p", "sa-note",
      "Prices and recommendations are from the archived email; website prices may differ. Publication time was not recorded."));
  } else {
    header.append(item("p", "sa-note", "Published odds and bet structure were not recorded."));
  }
  if (verdict) header.append(verdict);
  root.append(header);
  if (!enhanced) {
    const verdict = item("section", "sa-verdict");
    verdict.append(item("h4", "sa-heading", "WHY WE LIKE THIS HORSE"));
    analysis.verdict.forEach(text => verdict.append(item("p", "", text)));
    (profile.factors || []).filter(factor => factor.tone === "caution" &&
      !factor.text.startsWith("The morning price")).slice(0, 2)
      .forEach(factor => verdict.append(item("p", "horse-profile-factor-caution", factor.text)));
    root.append(verdict);
  }

  if (enhanced) {
    const intelligence = item("section", "sa-section sa-intelligence");
    intelligence.append(item("h4", "sa-heading", "KEY RACING INTELLIGENCE"));
    const grid = item("div", "sa-factor-grid");
    analysis.intelligence.forEach(factor => {
      const positive = analysis.positives.some(entry => entry.name === factor.name);
      const card = item("div", `sa-factor${positive ? " positive" : ""}`);
      card.append(item("strong", "", factor.name.toUpperCase()));
      card.append(item("span", positive ? "sa-intelligence-label" : "sa-note",
        positive ? "VERIFIED POSITIVE" :
          factor.name === "Tempo" ? "RACE TEMPO: NOT EVALUATED" : "INFORMATIONAL"));
      card.append(item("p", "", factor.text));
      grid.append(card);
    });
    intelligence.append(grid);
    root.append(intelligence, renderSelectionConnections(profile.statistics));
  } else {
    const factors = item("section", "sa-section");
    factors.append(item("h4", "sa-heading", "KEY SELECTION FACTORS"));
    const grid = item("div", "sa-factor-grid");
    analysis.factors.forEach(factor => {
      const card = item("div", "sa-factor");
      card.append(item("strong", "", factor.name.toUpperCase()));
      factor.statuses.forEach(status => card.append(item("span",
        `sa-factor-status ${status.status.replaceAll(" ", "-")}`, `${status.system}: ${status.status}`)));
      card.append(item("p", "", factor.evidence));
      grid.append(card);
    });
    factors.append(grid, item("p", "sa-note",
      "Qualification labels reflect recorded checks. Supporting statistics provide context and may differ from those used by the original check."));
    root.append(factors);
  }

  const comparison = item("section", "sa-section");
  comparison.append(item("h4", "sa-heading", "PUNTINGIQ SELECTION vs AI MODEL"));
  const cards = item("div", "sa-comparison");
  const human = item("div", "sa-compare-card");
  human.append(item("strong", "", "PUNTINGIQ SELECTION"));
  if (enhanced) {
    human.append(item("p", "", profile.selection_writeups.map(writeup => writeup.system).join(" · ")));
    selected.forEach(selection => {
      if (selection.bet) human.append(item("p", "", selection.bet));
      else if (selection.bet_type || typeof selection.units === "number") {
        human.append(item("p", "", [typeof selection.units === "number" ?
          `${selection.units} units` : "", selection.bet_type].filter(Boolean).join(" ")));
      }
    });
  } else {
    profile.selection_writeups.forEach(writeup => {
      human.append(item("p", "", writeup.system === "Best Bets" ? "WHY THIS IS A BEST BET" : "WHY THIS IS A SYSTEM BET"));
      writeup.paragraphs.filter(text => !text.startsWith("Barrier")).forEach(text => human.append(item("p", "", text)));
    });
  }
  human.append(item("p", "sa-note", "Published odds and bet structures are shown above."));
  const ai = item("div", "sa-compare-card");
  ai.append(item("strong", "", "AI MODEL ASSESSMENT"),
    item("p", "", runner.horse),
    item("p", "", `Saved model rank: ${analysis.model_rank ?? "Not available"}`),
    item("p", "", `WIN ${formatProfileMetric(profile.metrics.win_probability, true)} · PLACE ${
      formatProfileMetric(analysis.model_values_at ? profile.metrics.place_probability : null, true)} · Rating ${
      formatProfileMetric(analysis.model_values_at ? profile.metrics.model_rating : null, false)}`),
    item("p", "sa-note", `Rank and WIN snapshot: ${analysis.model_snapshot_at}. ${
      analysis.model_values_at ? `PLACE and rating archive last modified ${analysis.model_values_at}. ` :
        "PLACE and rating lack a verified pre-race archive. "}` +
      "Archive timestamps do not independently verify delivery; original model version was not recorded."));
  cards.append(human, ai);
  comparison.append(cards, item("p", "", profile.ai_comparison || "AI comparison was not recorded."));
  root.append(comparison);
  const result = item("section", "sa-section sa-result");
  result.setAttribute("aria-live", "polite");
  root.append(result);

  const form = item("details", "sa-section");
  form.append(item("summary", "", "RECENT RACING FORM"));
  const runs = item("div", "sa-runs");
  if (!profile.recent_runs.length) runs.append(item("p", "sa-note", "No verified prior race history available."));
  profile.recent_runs.slice(0, 5).forEach(run => {
    const card = item("article", "sa-run");
    card.append(item("strong", "", formatRunSummary(run)));
    const details = [run.weight && `Weight ${run.weight}`, run.barrier && `Barrier ${run.barrier}`,
      run.jockey && `Jockey ${run.jockey}`].filter(Boolean).join(" · ");
    if (details) card.append(item("p", "", details));
    if (run.comment) card.append(item("p", "", `Provider note recorded for this race: ${run.comment}`));
    runs.append(card);
  });
  form.append(runs, item("p", "sa-note", "Most recent first. Provider notes may describe earlier form, not the result of that race."));
  root.append(form);
  if (enhanced) root.append(renderSelectionFilters(analysis.factors));
  if (analysis.performance) root.append(renderSelectionPerformance(analysis.performance));
  const secondary = item("details", "sa-section sa-secondary");
  secondary.append(item("summary", "", "ADDITIONAL RECORDED STATISTICS"));
  selected.forEach(selection => {
    const missing = [];
    if (selection.units === null || selection.units === undefined) missing.push("units");
    if (!selection.bet && !selection.bet_type) missing.push("bet type");
    if (selection.win_odds === null || selection.win_odds === undefined) missing.push("WIN price");
    if (selection.place_odds === null || selection.place_odds === undefined) missing.push("PLACE price");
    if (missing.length) secondary.append(item("p", "sa-note",
      `${selection.system} archive: ${missing.join(", ")} not recorded.`));
  });
  if (profile.statistics) renderStatistics(secondary, profile.statistics);
  root.append(secondary);
  panel.replaceChildren(root);
  const context = resultContext(document);
  const update = () => {
    statuses.forEach(({ status, scratched }) => {
      status.textContent = scratched || sourceRow?.dataset?.scratched === "true" ? "SCRATCHED — NO BET" : "";
    });
    renderProfileOutcome(result, context.detail, runner, selected,
      selected.some(selection => selection.scratched) || sourceRow?.dataset?.scratched === "true");
  };
  const listener = () => {
    if (panel.isConnected === false) context.listeners.delete(listener);
    else update();
  };
  context.listeners.add(listener);
  update();
  return update;
}

function renderProfileOutcome(section, detail, runner, selections, scratched) {
  section.replaceChildren(item("h4", "sa-heading", "POST-RACE RESULT"));
  if (scratched) {
    section.append(item("p", "", "Scratched — no bet."));
    return;
  }
  if (detail?.error) {
    section.append(item("p", "sa-note", `Result unavailable: ${detail.error}`));
    return;
  }
  const result = verifiedProfileResult(detail?.data, runner, selections);
  if (!result) {
    section.append(item("p", "sa-note", "Awaiting a verified result."));
    return;
  }
  if (result.status === "conflict") {
    section.append(item("p", "sa-risk", "Result records conflict and need review."));
    return;
  }
  if (result.status === "refunded") {
    section.append(item("p", "", result.label));
    return;
  }
  section.append(item("p", "", Number.isInteger(result.position) ?
    `Finishing position: ${result.position}` : result.label));
  selections.forEach(selection => {
    const prices = [
      Number.isFinite(selection.win_odds) ? `WIN $${selection.win_odds.toFixed(2)}` : "",
      Number.isFinite(selection.place_odds) ? `PLACE $${selection.place_odds.toFixed(2)}` : "",
    ].filter(Boolean);
    if (prices.length) section.append(item("p", "", `${selection.system} archived email: ${prices.join(" · ")}`));
  });
  if (result.returns.length) {
    result.returns.forEach(entry => section.append(item("p", "",
      `${entry.system}: hypothetical 1-unit WIN return ${entry.value.toFixed(2)} units.`)));
    section.append(item("p", "sa-note",
      "At the archived WIN price, before deductions; dead heats are apportioned. Not an actual member return or a guarantee the price was available."));
  } else {
    section.append(item("p", "sa-note",
      "Hypothetical WIN return is unavailable until the complete field and matching archived price are verified."));
  }
  if (detail?.delayed) section.append(item("p", "sa-note", "Live result updates are delayed."));
}

function renderSelectionConnections(stats) {
  const section = item("section", "sa-section sa-connections");
  section.append(item("h4", "sa-heading", "JOCKEY & TRAINER"));
  const grid = item("div", "sa-factor-grid");
  for (const [role, label] of [["jockey", "JOCKEY"], ["trainer", "TRAINER"]]) {
    const card = item("div", "sa-factor");
    const name = stats.race[role];
    const record = stats.connections[role];
    card.append(item("strong", "", name ? `${label}: ${name}` : `${label}: not recorded`));
    if (record && !validProfileRecord(record)) {
      card.append(item("p", "sa-risk", "Recorded statistics are inconsistent and need review."));
    } else if (record?.starts) {
      card.append(item("span", "sa-note", "INFORMATIONAL"));
      const topThree = record.wins + record.seconds + record.thirds;
      const rate = value => typeof value === "number" && Number.isFinite(value) ?
        `${value.toFixed(1)}%` : "rate unavailable";
      card.append(item("p", "", `${record.wins} win${record.wins === 1 ? "" : "s"} from ${
        record.starts} start${record.starts === 1 ? "" : "s"} (${rate(record.win_rate)}); ` +
        `${topThree} top-three finish${topThree === 1 ? "" : "es"} (${rate(record.place_rate)}) in the past 12 months.`));
    } else {
      card.append(item("span", "sa-note", "DATA UNAVAILABLE"),
        item("p", "", "No verified 12-month record was available."));
    }
    grid.append(card);
  }
  section.append(grid, item("p", "sa-note",
    "These records provide context; no comparable field benchmark was recorded."));
  return section;
}

function renderSelectionFilters(factors) {
  const section = item("details", "sa-section sa-filter-section");
  section.append(item("summary", "", "VIEW SELECTION FILTERS"));
  const labels = { qualified: "PASS", "not qualified": "FAIL",
    "not assessed": "NOT EVALUATED", "not recorded": "DATA UNAVAILABLE" };
  factors.forEach(factor => {
    const row = item("div", "sa-filter-row");
    row.append(item("strong", "", factor.name.toUpperCase()));
    factor.statuses.forEach(status => {
      const label = labels[status.status];
      row.append(item("span", `sa-filter-status ${label.toLowerCase().replaceAll(" ", "-")}`,
        `${status.system}: ${label}`));
    });
    row.append(item("p", "", factor.evidence));
    section.append(row);
  });
  section.append(item("p", "sa-note",
    "Supporting statistics provide context and may differ from those used by the original checks."));
  return section;
}

function renderSelectionPerformance(performance) {
  const section = item("details", "sa-section");
  section.append(item("summary", "", "HYPOTHETICAL HISTORICAL PERFORMANCE"));
  section.append(item("p", "sa-note",
    `Hypothetical 1-unit WIN bets at archived prices, ${performance.start} to ${performance.end}; ${
      performance.included_days} eligible days. Not actual member returns. Before deductions; dead heats are excluded. ` +
      "Archive modification times were checked against recorded race start times; delivery itself is not independently verified."));
  const grid = item("div", "sa-performance-grid");
  for (const [key, label] of [["Best Bets", "BEST BETS"], ["System Bets", "SYSTEM BETS"],
    ["Race Summary", "AI RACE-BY-RACE"]]) {
    const data = performance.products[key];
    const card = item("div", "sa-performance-card");
    card.append(item("strong", "", label));
    const stats = item("div", "sa-performance-stats");
    for (const [name, value] of [
      ["Selections", data.selections], ["Winners", data.wins], ["Win strike rate", `${data.win_rate}%`],
      ["Top-three rate", `${data.place_rate}%`], ["Units staked", data.staked],
      ["Units returned", data.returned.toFixed(2)], ["Net units", data.net.toFixed(2)], ["ROI", `${data.roi}%`],
    ]) stats.append(item("span", "", name), item("span", "", String(value)));
    card.append(stats, item("p", "sa-note", `Excluded records: ${data.excluded}`));
    const reasons = Object.entries(data.excluded_reasons || {}).map(([reason, count]) => `${reason}: ${count}`);
    if (reasons.length) card.append(item("p", "sa-note", reasons.join(" · ")));
    grid.append(card);
  }
  section.append(grid, item("p", "sa-note",
    `Excluded days with incomplete archives or unavailable archive timestamps: ${performance.excluded_days.length}${
      performance.excluded_days.length ? ` (${performance.excluded_days.join(", ")})` : ""}. Top-three is not necessarily a paid place.`));
  return section;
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

function validProfileRecord(record) {
  if (!record || !["starts", "wins", "seconds", "thirds"].every(key =>
    Number.isSafeInteger(record[key]) && record[key] >= 0)) return false;
  const places = record.wins + record.seconds + record.thirds;
  if (places > record.starts) return false;
  for (const [key, count] of [["win_rate", record.wins], ["place_rate", places]]) {
    const value = record[key];
    if (value !== null && value !== undefined &&
        (!Number.isFinite(value) || !record.starts ||
          Math.abs(value - 100 * count / record.starts) >= 0.001)) return false;
  }
  return true;
}

function formatRecord(record) {
  if (!record) return "N/A";
  return `${record.starts}:${record.wins}-${record.seconds}-${record.thirds}`;
}

function renderStatistics(panel, stats) {
  const grid = item("div", "horse-profile-grid");
  const inconsistent = [];
  const checked = (name, record) => {
    if (record && !validProfileRecord(record)) {
      inconsistent.push(name);
      return null;
    }
    return record;
  };
  const career = checked("career", stats.career);
  const track = checked("track", stats.track);
  const distance = checked("distance", stats.distance);
  const trackDistance = checked("track/distance", stats.track_distance);
  const conditions = Object.fromEntries(["firm", "good", "soft", "heavy", "synthetic"]
    .map(key => [key, checked(key, stats.conditions[key])]));
  const connections = Object.fromEntries(["jockey", "trainer"]
    .map(key => [key, checked(key, stats.connections[key])]));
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
    ["Starts", show(career?.starts)], ["Wins", show(career?.wins)],
    ["Seconds", show(career?.seconds)], ["Thirds", show(career?.thirds)],
    ["Win rate", rate(career?.win_rate)], ["Place rate", rate(career?.place_rate)],
  ]);
  group("Recorded Conditions", [
    ["Track", formatRecord(track)], ["Distance", formatRecord(distance)],
    ...(distance?.starts > 0 ?
      [["Distance win", rate(distance.win_rate)], ["Distance place", rate(distance.place_rate)]] : []),
    ["Track / distance", formatRecord(trackDistance)],
    ...["firm", "good", "soft", "heavy", "synthetic"].map(key =>
      [key[0].toUpperCase() + key.slice(1), formatRecord(conditions[key])]),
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
    const record = connections[role];
    connectionRows.push([`${label}: ${show(stats.race[role])}`, null],
      ["Starts", show(record?.starts)], ["Wins", show(record?.wins)],
      ["Seconds", show(record?.seconds)], ["Thirds", show(record?.thirds)],
      ["Win rate", rate(record?.win_rate)], ["Place rate", rate(record?.place_rate)]);
  }
  group("Connections · prior 12 months", connectionRows);
  panel.append(item("p", "horse-profile-note",
    "Statistics use verified recorded results; the available history may be incomplete."),
  grid);
  if (inconsistent.length) panel.append(item("p", "sa-risk",
    `Inconsistent recorded statistics need review: ${inconsistent.join(", ")}.`));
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

if (typeof document !== "undefined") {
  resultContext(document);
  mountBriefProfiles();
}
