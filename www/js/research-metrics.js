const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short"
});
const dateOnlyFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone: "UTC"
});
const trackedPackages = ["np", "npRmpi", "crs"];

function requireObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} is invalid`);
  }
  return value;
}

function requireCount(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new TypeError(`${label} is invalid`);
  }
  return value;
}

function requireInteger(value, label) {
  const count = requireCount(value, label);
  if (!Number.isSafeInteger(count)) {
    throw new TypeError(`${label} is invalid`);
  }
  return count;
}

function requireDate(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    throw new TypeError(`${label} is invalid`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new TypeError(`${label} is invalid`);
  }
  return value;
}

function validateSummary(value) {
  const summary = requireObject(value, "summary");
  if (summary.schemaVersion !== 1 || !Number.isFinite(Date.parse(summary.generatedAt))) {
    throw new TypeError("summary metadata is invalid");
  }
  if (summary.status !== "current" && summary.status !== "stale") {
    throw new TypeError("summary status is invalid");
  }
  const totals = requireObject(summary.totals, "summary totals");
  ["last7Days", "last30Days"].forEach((period) => {
    const current = requireObject(totals[period], period);
    requireCount(current.visits, `${period} visits`);
    requireCount(current.pageViews, `${period} page views`);
  });
  [summary.topPages, summary.topCountries, summary.topReferrers].forEach((rows) => {
    if (!Array.isArray(rows)) {
      throw new TypeError("summary table is invalid");
    }
  });
  const sampling = requireObject(summary.sampling, "summary sampling");
  if (typeof sampling.applied !== "boolean"
      || typeof sampling.sampleInterval !== "number"
      || !Number.isFinite(sampling.sampleInterval)
      || sampling.sampleInterval < 1) {
    throw new TypeError("summary sampling is invalid");
  }
  return summary;
}

function validatePackageReach(value) {
  const summary = requireObject(value, "package reach summary");
  if (summary.schemaVersion !== 1 || !Number.isFinite(Date.parse(summary.generatedAt))) {
    throw new TypeError("package reach metadata is invalid");
  }
  if (summary.status !== "current" && summary.status !== "stale") {
    throw new TypeError("package reach status is invalid");
  }
  requireDate(summary.sourceThrough, "source-through date");
  requireDate(summary.rankDate, "rank date");
  if (summary.sourceThrough !== summary.rankDate || !Array.isArray(summary.packages)
      || summary.packages.length !== trackedPackages.length) {
    throw new TypeError("package reach dates or rows are invalid");
  }
  summary.packages.forEach((item, index) => {
    const row = requireObject(item, `package row ${index}`);
    if (row.package !== trackedPackages[index]) {
      throw new TypeError("package reach rows are unsupported or out of order");
    }
    ["downloads30", "downloads365", "downloadsOnRankDate", "dailyRank", "dailyRankTotal"]
      .forEach((field) => requireInteger(row[field], `${row.package} ${field}`));
    if (row.dailyRank < 1 || row.dailyRank > row.dailyRankTotal
        || typeof row.dailyPercentile !== "number"
        || !Number.isFinite(row.dailyPercentile)
        || row.dailyPercentile < 0 || row.dailyPercentile > 100) {
      throw new TypeError(`${row.package} daily position is invalid`);
    }
    const reverse = requireObject(row.reverseDependencies, `${row.package} reverse dependencies`);
    requireInteger(reverse.required, `${row.package} required reverse dependencies`);
    requireInteger(reverse.all, `${row.package} all reverse dependencies`);
    if (reverse.required > reverse.all) {
      throw new TypeError(`${row.package} reverse dependencies are invalid`);
    }
  });
  return summary;
}

function setMetric(root, name, value) {
  const element = root.querySelector(`[data-metric="${name}"]`);
  if (element) {
    element.textContent = numberFormatter.format(value);
  }
}

function emptyRow(message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = 2;
  cell.className = "research-metrics__empty";
  cell.textContent = message;
  row.append(cell);
  return row;
}

const regionNames = typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames("en", { type: "region", fallback: "none" })
  : null;

function countryLabel(code) {
  if (!/^[A-Z]{2}$/.test(code) || code === "XX") return code;
  const name = regionNames?.of(code);
  return name ? `${code} (${name})` : code;
}

function pageLabel(relativePath) {
  if (!relativePath || relativePath === "index.html") return "Home page";

  // Use the same titles as the navigation, including in a local preview.
  const path = new URL(relativePath, document.baseURI).pathname;
  for (const link of document.querySelectorAll("#quarto-sidebar a.sidebar-link[href]")) {
    if (link.pathname === path && link.textContent.trim()) return link.textContent.trim();
  }
  const name = relativePath.replace(/\.html$/i, "").replace(/[_-]+/g, " ").trim();
  return name ? name[0].toUpperCase() + name.slice(1) : relativePath;
}

function fillTable(root, selector, rows, labelKey, metricKey, pathPrefix = null) {
  const body = root.querySelector(selector);
  if (!body) {
    return;
  }
  body.replaceChildren();
  if (rows.length === 0) {
    body.append(emptyRow("No rows meet the public reporting threshold."));
    return;
  }
  rows.forEach((item) => {
    const row = document.createElement("tr");
    const labelCell = document.createElement("td");
    const countCell = document.createElement("td");
    const label = item[labelKey];
    if (typeof label !== "string" || !label.trim()) {
      throw new TypeError("summary label is invalid");
    }
    if (pathPrefix && !label.startsWith(pathPrefix)) {
      throw new TypeError("summary path is outside the Research site");
    }
    if (pathPrefix) {
      const link = document.createElement("a");
      link.href = label;
      link.textContent = pageLabel(label.slice(pathPrefix.length));
      labelCell.append(link);
    } else {
      labelCell.textContent = labelKey === "country" ? countryLabel(label) : label;
    }
    countCell.textContent = numberFormatter.format(requireCount(item[metricKey], `${label} count`));
    countCell.className = "research-metrics__number";
    row.append(labelCell, countCell);
    body.append(row);
  });
}

async function fetchJson(endpoint) {
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    cache: "no-cache"
  });
  if (!response.ok) {
    throw new Error(`metrics endpoint returned ${response.status}`);
  }
  return response.json();
}

function showTraffic(root, summary, total, pathPrefix) {
  const other = requireCount(summary.otherPageViews, "other page views");
  const shown = summary.topPages.reduce((n, row) => n + row.pageViews, 0);
  if (shown + other !== total || !summary.coverage?.length) {
    throw new TypeError("Incomplete traffic summary");
  }
  const utc = value => new Date(value).toISOString().slice(0, 16).replace("T", " ");
  const periods = summary.coverage.map(({ from, until }) => utc(from) + " to " + utc(until));
  fillTable(root, "[data-table='pages']", summary.topPages, "path", "pageViews", pathPrefix);
  const body = root.querySelector("[data-table='pages']");
  if (!summary.topPages.length) body.replaceChildren();
  for (const [label, count] of [["Other pages", other], ["Total", total]]) {
    const row = body.insertRow();
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = label;
    row.append(heading);
    const cell = row.insertCell();
    cell.className = "research-metrics__number";
    cell.textContent = numberFormatter.format(count);
  }
  fillTable(root, "[data-table='countries']", summary.topCountries, "country", "visits");
  fillTable(root, "[data-table='referrers']", summary.topReferrers, "host", "visits");
  return "Coverage (UTC): " + periods.join("; ") + ".";
}

function configurePeriods(root, summary, pathPrefix) {
  if (summary.sampling.applied) throw new TypeError("Expected unsampled traffic");
  const select = root.querySelector("[data-period]");
  const coverage = root.querySelector("[data-coverage]");
  const display = () => {
    const historical = select?.value === "allTime";
    const tables = historical ? summary.allTime : summary;
    const counts = historical ? summary.totals.allTime : summary.totals.last30Days;
    const text = showTraffic(root, tables, counts.pageViews, pathPrefix);
    if (coverage) coverage.textContent = text;
  };

  if (select) select.value = "last30Days";
  display();
  // Older cached snapshots still provide the rolling summary.
  if (!select || !summary.allTime) return;
  const first = new Date(summary.allTime.coverage[0].from);
  const date = first.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  root.querySelector("[data-history-start]").textContent = "Since " + date;
  setMetric(root, "visits-all", summary.totals.allTime.visits);
  setMetric(root, "pageviews-all", summary.totals.allTime.pageViews);
  root.querySelector("[data-history-row]").hidden = false;
  root.querySelector("[data-history-note]").hidden = false;
  root.querySelector("[data-period-control]").hidden = false;
  select.addEventListener("change", display);
}

async function renderUsage(root) {
  const status = root.querySelector("[data-usage-status]");
  const content = root.querySelector("[data-usage-content]");
  if (!status) {
    return;
  }
  try {
    const endpoint = root.dataset.endpoint;
    const pathPrefix = root.dataset.pathPrefix;
    if (!endpoint || !content || !/^\/[a-z0-9_-]+\/$/u.test(pathPrefix)) {
      throw new TypeError("Research usage component is not configured");
    }
    const summary = validateSummary(await fetchJson(endpoint));
    setMetric(root, "visits-7", summary.totals.last7Days.visits);
    setMetric(root, "pageviews-7", summary.totals.last7Days.pageViews);
    setMetric(root, "visits-30", summary.totals.last30Days.visits);
    setMetric(root, "pageviews-30", summary.totals.last30Days.pageViews);
    configurePeriods(root, summary, pathPrefix);
    const refreshed = dateFormatter.format(new Date(summary.generatedAt));
    status.textContent = summary.status === "stale"
      ? `Last successful refresh: ${refreshed}. The current refresh is delayed.`
      : `Last refreshed: ${refreshed}.`;
    status.classList.toggle("research-metrics__status--stale", summary.status === "stale");
    content.hidden = false;
  } catch {
    status.textContent = "The usage summary is temporarily unavailable. The rest of the site is unaffected.";
    status.classList.add("research-metrics__status--unavailable");
  }
}

function profileLink(label, href) {
  const link = document.createElement("a");
  link.href = href;
  link.textContent = label;
  return link;
}

function fillPackageTable(root, summary) {
  const body = root.querySelector("[data-package-table]");
  if (!body) {
    return;
  }
  body.replaceChildren();
  summary.packages.forEach((item) => {
    const row = document.createElement("tr");
    const packageCell = document.createElement("th");
    packageCell.scope = "row";
    const name = document.createElement("strong");
    name.className = "research-package-reach__package-name";
    name.textContent = item.package;
    const links = document.createElement("div");
    links.className = "research-package-reach__profile-links";
    links.append(
      profileLink("CRAN", `https://CRAN.R-project.org/package=${item.package}`),
      profileLink("R Observatory", `https://observe.rstats.dev/cran/${item.package}`),
      profileLink("R-universe", `https://jeffreyracine.r-universe.dev/${item.package}`)
    );
    packageCell.append(name, links);

    const values = [
      numberFormatter.format(item.downloads30),
      numberFormatter.format(item.downloads365),
      `${item.dailyPercentile.toFixed(1)}%`,
      `${numberFormatter.format(item.dailyRank)} of ${numberFormatter.format(item.dailyRankTotal)}`,
      numberFormatter.format(item.reverseDependencies.required),
      numberFormatter.format(item.reverseDependencies.all)
    ];
    const cells = values.map((value, index) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      cell.className = index === 3
        ? "research-package-reach__rank-value"
        : "research-metrics__number";
      return cell;
    });
    row.append(packageCell, ...cells);
    body.append(row);
  });
}

async function renderPackageReach(root) {
  const status = root.querySelector("[data-package-status]");
  const content = root.querySelector("[data-package-content]");
  if (!status) {
    return;
  }
  try {
    if (!root.dataset.endpoint || !content) {
      throw new TypeError("Package reach component is not configured");
    }
    const summary = validatePackageReach(await fetchJson(root.dataset.endpoint));
    fillPackageTable(root, summary);
    const through = dateOnlyFormatter.format(new Date(`${summary.sourceThrough}T00:00:00Z`));
    status.textContent = summary.status === "stale"
      ? `Figures through ${through}. The daily refresh is delayed.`
      : `Figures through ${through}.`;
    status.classList.toggle("research-metrics__status--stale", summary.status === "stale");
    content.hidden = false;
  } catch {
    status.textContent = "The package summary is temporarily unavailable. Package profiles remain available.";
    status.classList.add("research-metrics__status--unavailable");
  }
}

document.querySelectorAll("[data-research-usage]").forEach(renderUsage);
document.querySelectorAll("[data-package-reach]").forEach(renderPackageReach);
