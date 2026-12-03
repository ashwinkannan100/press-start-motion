"use strict";

const regions = {
  Global: "Worldwide", NA: "North America", EU: "Europe", JP: "Japan", Other: "Other markets"
};
const geographic = Object.keys(regions).slice(1);
const colors = { mint: "#78f2cb", violet: "#b6a0ff", gold: "#ffcb81", soft: "#bdbbd6" };
const $ = id => document.getElementById(id);
const percent = d3.format(".1%");
const units = d3.format(",.2~f");
const steps = [...document.querySelectorAll("[data-step]")];
const tabs = [...document.querySelectorAll("[data-scene]")];
const tooltip = $("tooltip");
const videoUrl = ""; // Add the team's YouTube URL here when it is available.
let rows, annual, ranked, prefix, total, genres;
let scene = 0;
let region = "Global";
let cutoff = 1;
let scrollTarget = null;
let scrollTimer;
let frame;

if (videoUrl) {
  const link = document.createElement("a");
  link.href = videoUrl;
  link.textContent = "Watch the project demo";
  $("video-link").append(link);
  $("video-link").hidden = false;
}

function positionTip(x, y) {
  tooltip.style.left = Math.max(8, Math.min(x + 12, innerWidth - tooltip.offsetWidth - 8)) + "px";
  tooltip.style.top = Math.max(8, Math.min(y + 12, innerHeight - tooltip.offsetHeight - 8)) + "px";
}

function hideTip() {
  tooltip.hidden = true;
}

function inspect(selection, describe) {
  function show(event, datum) {
    tooltip.textContent = describe(datum);
    tooltip.hidden = false;
    const box = this.getBoundingClientRect();
    if (event.type === "focus") positionTip(box.left + box.width / 2, box.top);
    else positionTip(event.clientX, event.clientY);
  }

  selection.attr("tabindex", 0).attr("role", "img").attr("aria-label", describe)
    .on("pointerenter pointermove focus", show)
    .on("pointerleave blur", hideTip)
    .on("keydown", event => { if (event.key === "Escape") hideTip(); });
}

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
function move(selection, duration = 360) {
  selection.interrupt("motion");
  return reduceMotion.matches ? selection : selection.transition("motion").duration(duration).ease(d3.easeCubicOut);
}

function playback(id, label, pauseLabel, interval, tick, start) {
  const button = $(id);
  let timer;
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    button.textContent = label;
  };
  button.onclick = () => {
    if (timer !== undefined) return stop();
    start?.();
    button.textContent = pauseLabel;
    timer = setInterval(() => { if (!tick()) stop(); }, interval);
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  return stop;
}

function plot(id, height, description, preserve = false) {
  const host = $(id);
  const width = Math.max(240, host.clientWidth);
  let svg = d3.select(host).select("svg");
  if (svg.empty()) svg = d3.select(host).append("svg");
  svg.attr("viewBox", [0, 0, width, height]).attr("aria-label", description);
  if (!preserve) svg.selectAll("*").remove();
  return { svg, width, height };
}

function horizontalGrid(svg, x, y, x0, x1, formatter) {
  svg.append("g").attr("transform", `translate(${x},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(x0 - x1).tickFormat(formatter))
    .call(g => g.select(".domain").remove());
}

function timeline(id, hero = false) {
  const mobile = innerWidth <= 760;
  const { svg, width, height } = plot(id, hero ? 315 : mobile ? 200 : 305, "Recorded global sales by the release year of each game");
  const left = 40, right = width - 12, top = 38, bottom = height - 32;
  const x = d3.scaleLinear([1980, 2016], [left, right]);
  const y = d3.scaleLinear([0, 750], [bottom, top]);
  const peak = d3.greatest(annual, d => d.sales);
  const gradient = svg.append("defs").append("linearGradient").attr("id", id + "-gradient")
    .attr("x2", "0%").attr("y2", "100%");
  gradient.append("stop").attr("offset", "0%").attr("stop-color", colors.mint).attr("stop-opacity", .45);
  gradient.append("stop").attr("offset", "100%").attr("stop-color", colors.mint).attr("stop-opacity", .015);
  horizontalGrid(svg, left, y, left, right, d => d + "M");
  svg.append("g").attr("transform", `translate(0,${bottom})`)
    .call(d3.axisBottom(x).tickValues(width < 400 ? [1980, 1990, 2000, 2010, 2016] : [1980, 1985, 1990, 1995, 2000, 2005, 2010, 2016]).tickFormat(d3.format("d")));
  svg.append("path").datum(annual).attr("fill", `url(#${id}-gradient)`)
    .attr("d", d3.area().x(d => x(d.year)).y0(bottom).y1(d => y(d.sales)).curve(d3.curveMonotoneX));
  svg.append("path").datum(annual).attr("fill", "none").attr("stroke", colors.mint).attr("stroke-width", 2.5)
    .attr("d", d3.line().x(d => x(d.year)).y(d => y(d.sales)).curve(d3.curveMonotoneX));
  svg.append("line").attr("x1", x(peak.year)).attr("x2", x(peak.year)).attr("y1", y(peak.sales)).attr("y2", bottom)
    .attr("stroke", colors.mint).attr("stroke-dasharray", "4 5").attr("opacity", .65);
  svg.append("circle").attr("cx", x(peak.year)).attr("cy", y(peak.sales)).attr("r", 4).attr("fill", colors.mint);
  svg.append("text").attr("class", "annotation").attr("x", x(peak.year) - 8).attr("y", y(peak.sales) - 11)
    .attr("text-anchor", "end").text(`${peak.year} · ${units(peak.sales)}M`);
  const bins = svg.append("g").selectAll("g").data(annual).join("g");
  bins.append("rect").attr("class", "row-fill").attr("x", d => Math.max(left, x(d.year - .5)))
    .attr("y", top).attr("width", d => Math.min(right, x(d.year + .5)) - Math.max(left, x(d.year - .5))).attr("height", bottom - top);
  inspect(bins, d => `${d.year}\n${units(d.sales)}M global units · ${d3.format(",")(d.count)} records`);
}

function concentration() {
  const { svg, width, height } = plot("story-chart", innerWidth <= 760 ? 170 : 260, "Cumulative share of global game sales ranked from highest to lowest");
  const left = 40, right = width - 14, bottom = height - 30;
  const x = d3.scaleLinear([0, 1], [left, right]);
  const y = d3.scaleLinear([0, 1], [bottom, 26]);
  const series = d3.range(101).map(p => [p / 100, prefix[Math.round(p * rows.length / 100)] / total]);
  const shareAt = value => prefix[Math.round(value * rows.length / 100)] / total;
  horizontalGrid(svg, left, y, left, right, d3.format(".0%"));
  svg.append("g").attr("transform", `translate(0,${bottom})`).call(d3.axisBottom(x).ticks(5).tickFormat(d3.format(".0%")));
  svg.append("path").datum(series).attr("fill", "#78f2cb25")
    .attr("d", d3.area().x(d => x(d[0])).y0(bottom).y1(d => y(d[1])));
  svg.append("line").attr("x1", left).attr("x2", right).attr("y1", bottom).attr("y2", y(1))
    .attr("stroke", colors.soft).attr("stroke-dasharray", "4 5");
  svg.append("path").datum(series).attr("fill", "none").attr("stroke", colors.mint).attr("stroke-width", 2.5)
    .attr("d", d3.line().x(d => x(d[0])).y(d => y(d[1])));
  const rule = svg.append("line").attr("stroke", colors.gold).attr("y2", bottom);
  const marker = svg.append("circle").attr("r", 5).attr("fill", colors.gold);
  const annotation = svg.append("text").attr("class", "annotation").attr("y", 16);
  const slider = $("cutoff");
  function update() {
    const xp = x(cutoff / 100), yp = y(shareAt(cutoff));
    rule.attr("x1", xp).attr("x2", xp).attr("y1", yp);
    marker.attr("cx", xp).attr("cy", yp);
    annotation.attr("x", left).text(`Top ${cutoff}% account for ${percent(shareAt(cutoff))} of units`);
    $("cutoff-value").textContent = cutoff + "%";
    slider.setAttribute("aria-valuetext", `Top ${cutoff} percent of records, ${percent(shareAt(cutoff))} of units`);
  }
  slider.oninput = () => { cutoff = +slider.value; update(); };
  update();
}

function genreShares(records, market) {
  const sums = d3.rollup(records, group => d3.sum(group, d => d[market]), d => d.genre);
  const denominator = d3.sum(sums.values());
  return {
    denominator,
    shares: new Map(genres.map(genre => [genre, denominator ? (sums.get(genre) ?? 0) / denominator : 0]))
  };
}

function bars(id, values, options) {
  const { svg, width, height } = plot(id, options.height, options.description, true);
  const left = Math.min(width * .32, 126), right = width - 46, bottom = height - 26;
  const x = d3.scaleLinear([0, options.max], [left, right]);
  const y = d3.scaleBand(values.map(d => d.label), [4, bottom - 5]).padding(.25);
  svg.selectAll(".bar-axis").data([null]).join("g").attr("class", "bar-axis").attr("transform", `translate(0,${bottom})`)
    .call(d3.axisBottom(x).ticks(width < 450 ? 3 : 6).tickSize(5 - bottom).tickFormat(d3.format(".0%")))
    .call(g => g.select(".domain").remove());
  const layer = svg.selectAll(".bar-rows").data([null]).join("g").attr("class", "bar-rows");
  const data = layer.selectAll(".bar-row").data(values, d => d.label);
  data.exit().remove();
  const position = d => `translate(0,${y(d.label)})`;
  const enter = data.enter().append("g").attr("class", "bar-row").attr("transform", position);
  enter.append("rect").attr("class", "row-fill");
  enter.append("text").attr("class", "bar-label").attr("dominant-baseline", "central").attr("text-anchor", "end");
  enter.append("rect").attr("class", "focus-outline").attr("width", 0).attr("rx", 2);
  enter.append("text").attr("class", "annotation").attr("dominant-baseline", "central");
  if (options.endpoints) {
    enter.append("circle").attr("r", 4).attr("fill", colors.violet).attr("stroke", "#151629");
    enter.append("path").attr("d", d3.symbol(d3.symbolDiamond, 40)).attr("fill", colors.gold).attr("stroke", "#151629");
  }
  const group = enter.merge(data).order();
  const duration = options.endpoints ? 210 : 430;
  move(group, duration).attr("transform", position);
  group.select(".row-fill").attr("width", width).attr("height", y.bandwidth());
  group.select(".bar-label").attr("x", left - 8).attr("y", y.bandwidth() / 2).text(d => d.label);
  const mark = group.select(".focus-outline").attr("x", left).attr("height", y.bandwidth());
  move(mark, duration).attr("width", d => x(d.value) - left).attr("fill", d => d.color || colors.mint);
  const label = group.select(".annotation").attr("y", y.bandwidth() / 2).text(d => percent(d.value));
  move(label, duration).attr("x", d => x(options.endpoints ? Math.max(d.value, d.a, d.b) : d.value) + 8);
  if (options.endpoints) {
    move(group.select("circle").attr("cy", y.bandwidth() * .29), duration).attr("cx", d => x(d.a));
    move(group.select("path"), duration).attr("transform", d => `translate(${x(d.b)},${y.bandwidth() * .71})`);
  }
  inspect(group, options.describe);
}

function regionalChart() {
  const share = genreShares(rows, region);
  const values = Array.from(share.shares, ([label, value]) => ({
    label, value, color: label === "Role-Playing" ? colors.violet : colors.mint
  })).sort((a, b) => b.value - a.value);
  bars("story-chart", values.slice(0, 6), {
    height: innerWidth <= 760 ? 180 : 280,
    max: .32,
    description: `Six leading genres in ${regions[region]} by share of recorded sales`,
    describe: d => `${d.label} · ${regions[region]}\n${percent(d.value)} of regional units · ${units(d.value * share.denominator)}M units`
  });
}

const scenes = [
  ["The console-era crest", "Global sales by release year · millions of units", "Hover over a year or tab through the chart to inspect it."],
  ["How much did the hits sell?", "Cumulative shares · records sorted by global sales", "Horizontal axis shows the top share of records. The dashed line shows equal sales per record."],
  ["Different markets, different favorites", "Six leading genres · share of the selected market’s units", "Role-playing is highlighted in lavender when it ranks in the top six."]
];

function renderScene() {
  hideTip();
  const [title, subtitle, caption] = scenes[scene];
  $("scene-title").textContent = title;
  $("scene-sub").textContent = subtitle;
  $("scene-caption").textContent = caption;
  d3.select("#story-chart svg").selectAll("*").remove();
  const controls = $("scene-controls");
  controls.replaceChildren();
  controls.className = "";
  if (scene === 0) timeline("story-chart");
  if (scene === 1) {
    controls.className = "chart-controls peak-control";
    controls.innerHTML = '<label for="cutoff">Top records</label><input type="range" id="cutoff" min="1" max="100"><output for="cutoff" id="cutoff-value"></output>';
    $("cutoff").value = cutoff;
    concentration();
  }
  if (scene === 2) {
    controls.className = "region-switch";
    Object.entries(regions).forEach(([key, name]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      button.setAttribute("aria-pressed", key === region);
      button.onclick = () => {
        region = key;
        [...controls.children].forEach(child => child.setAttribute("aria-pressed", child === button));
        $("scene-sub").textContent = `Six leading genres · share of ${regions[region]} units`;
        hideTip();
        regionalChart();
      };
      controls.append(button);
    });
    $("scene-sub").textContent = `Six leading genres · share of ${regions[region]} units`;
    regionalChart();
  }
  tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", i === scene));
  steps.forEach((step, i) => step.classList.toggle("current", i === scene));
}

const cohorts = {
  early: [1980, 1994], disc: [1995, 2004], boom: [2005, 2010], late: [2011, 2016]
};

function lab() {
  hideTip();
  const era = $("era").value;
  const a = $("market-a").value, b = $("market-b").value, weight = +$("weight").value / 100;
  const context = $("lab-context");
  const cohort = era === "all" ? rows : rows.filter(d => {
    if (era === "unknown") return d.year === null;
    const [start, end] = cohorts[era];
    return d.year >= start && d.year <= end;
  });
  const marketA = genreShares(cohort, a), marketB = genreShares(cohort, b);
  $("weight-value").textContent = d3.format(".0%")(weight);
  const values = genres.map(label => {
    const first = marketA.shares.get(label), second = marketB.shares.get(label);
    return { label, a: first, b: second, value: first * (1 - weight) + second * weight };
  }).sort((first, second) => d3.descending(first.value, second.value) || d3.ascending(first.label, second.label));
  const leaders = values.filter(d => Math.abs(d.value - values[0].value) < 1e-10);
  const labels = new Intl.ListFormat("en").format(leaders.map(d => d.label));
  $("lab-result").textContent = `${labels} ${leaders.length === 1 ? "leads" : "tie for the lead"} at ${percent(leaders[0].value)}`;
  context.textContent = `${d3.format(",")(cohort.length)} records in this cohort · ${regions[a]}: ${units(marketA.denominator)}M units · ${regions[b]}: ${units(marketB.denominator)}M units`;
  const winnerAt = share => d3.greatest(genres, genre =>
    marketA.shares.get(genre) * (1 - share) + marketB.shares.get(genre) * share);
  const initialWinner = winnerAt(0);
  const crossover = d3.range(1, 101).find(value => winnerAt(value / 100) !== initialWinner);
  const jump = $("weight-switch");
  jump.disabled = crossover === undefined;
  jump.textContent = crossover === undefined ? "Same leader across the blend" : `First lead change · ${crossover}% ${regions[b]}`;
  jump.onclick = () => {
    $("weight").value = crossover;
    lab();
  };
  const first = values[0], second = values[1];
  const margin = (100 * (first.value - second.value)).toFixed(1);
  const leaderA = d3.greatest(values, d => d.a);
  const leaderB = d3.greatest(values, d => d.b);
  $("lab-insight").textContent = leaders.length > 1
    ? "The blended ranking is tied at the top."
    : `${first.label} is ${margin} percentage points ahead of ${second.label} at this setting. ${regions[a]} alone favors ${leaderA.label}; ${regions[b]} alone favors ${leaderB.label}.`;
  blendLines(values, a, b, weight, crossover);
}

function gameChart() {
  hideTip();
  const game = ranked.find(d => String(d.rank) === $("game").value);
  if (!game) {
    $("game-chart").replaceChildren();
    $("game-status").textContent = "No game titles match that search.";
    return;
  }
  const sum = d3.sum(geographic, key => game[key]);
  $("game-status").textContent = `${game.year ?? "Unknown year"} · ${game.genre} · ${units(game.Global)}M global units`;
  if (!sum) {
    $("game-chart").replaceChildren();
    $("game-status").textContent += " · No positive regional units recorded";
    return;
  }
  bars("game-chart", geographic.map(key => ({ label: regions[key], value: game[key] / sum, sales: game[key] })), {
    height: 158, max: 1,
    description: `Distribution of ${game.name} sales across four regions`,
    describe: d => `${d.label}\n${percent(d.value)} of regional units · ${units(d.sales)}M units`
  });
}

function search() {
  const needle = $("game-search").value.trim().toLowerCase();
  const matches = ranked.filter(d => d.name.toLowerCase().includes(needle)).slice(0, 50);
  const select = $("game");
  select.replaceChildren(...matches.map(d => new Option(`${d.name} · ${d.platform}`, d.rank)));
  select.disabled = matches.length === 0;
  gameChart();
}

function syncScroll() {
  frame = undefined;
  const travel = document.documentElement.scrollHeight - innerHeight;
  document.querySelector(".progress").style.transform = `scaleX(${travel > 0 ? scrollY / travel : 0})`;
  if (scrollTarget !== null) return;
  const mobile = innerWidth <= 760;
  const trigger = innerHeight * (mobile ? .85 : .55);
  let active = 0;
  steps.forEach((step, index) => { if (step.getBoundingClientRect().top <= trigger) active = index; });
  if (scene !== active) {
    scene = active;
    renderScene();
  }
}

function requestScrollSync() {
  if (frame === undefined) frame = requestAnimationFrame(syncScroll);
  if (scrollTarget !== null) {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrollTarget = null; }, 170);
  }
}

const titleAliases = new Map([["Pokemon Red/Pokemon Blue", "Pokémon Red/Blue"]]);
const displayTitle = name => titleAliases.get(name) ?? name;
let atlasData;
let selectedYear = 2008;
let rankingMarket = "Global";
let duelGames;
let duelRevealed = false;

function atlasWall() {
  const { svg, width } = plot("atlas-chart", 232, "Platform sales heatmap by release year");
  const left = 42, right = width - 8;
  const years = annual.map(d => d.year);
  const x = d3.scaleBand(years, [left, right]).paddingInner(.12);
  const y = d3.scaleBand(atlasData.platforms, [8, 202]).padding(.13);
  const fill = d3.scaleSequentialSqrt([0, atlasData.max], d3.interpolateRgb("#272944", colors.mint));
  svg.append("g").attr("transform", "translate(0,205)")
    .call(d3.axisBottom(x).tickValues(width < 500 ? [1980, 1990, 2000, 2010, 2016] : [1980, 1985, 1990, 1995, 2000, 2005, 2010, 2016]))
    .call(g => g.select(".domain").remove());
  svg.append("g").attr("transform", `translate(${left - 3},0)`)
    .call(d3.axisLeft(y).tickSize(0)).call(g => g.select(".domain").remove());
  const rects = svg.append("g").selectAll("rect").data(atlasData.cells).join("rect")
    .attr("x", d => x(d.year)).attr("y", d => y(d.platform)).attr("width", x.bandwidth())
    .attr("height", y.bandwidth()).attr("rx", 1).attr("fill", d => fill(d.sales))
    .style("cursor", "pointer").on("click", (_, d) => {
      stopRoutes?.();
      stopYears?.();
      selectYear(d.year);
    });
  inspect(rects, d => `${d.year} · ${d.platform}\n${units(d.sales)}M recorded global units`);
  rects.attr("tabindex", null); // The year slider provides the equivalent keyboard control.
  svg.append("rect").attr("id", "atlas-highlight").attr("x", x(selectedYear) - 1)
    .attr("y", 8).attr("width", x.bandwidth() + 2).attr("height", 194).attr("fill", "none")
    .attr("stroke", colors.gold).attr("stroke-width", 1.5).attr("pointer-events", "none");
  $("heat-max").textContent = units(atlasData.max) + "M units";
  atlasData.yearPosition = year => x(year) - 1;
}

let stopYears;
function selectYear(year) {
  selectedYear = year;
  $("release-year").value = year;
  updateYear();
  consoleNetwork();
}

function updateYear() {
  hideTip();
  const cohort = atlasData.byYear.get(selectedYear);
  const topPlatforms = Array.from(d3.rollup(cohort, group => d3.sum(group, d => d.Global), d => d.platform),
    ([label, sales]) => ({ label, sales })).sort((a, b) => b.sales - a.sales).slice(0, 4);
  const summary = annual.find(d => d.year === selectedYear);
  const topGame = d3.greatest(cohort, d => d.Global);
  $("release-value").textContent = selectedYear;
  $("year-title").textContent = `Inside ${selectedYear}`;
  $("year-summary").textContent = `${d3.format(",")(summary.count)} records · ${units(summary.sales)}M global units`;
  $("year-hit").textContent = `Biggest release: ${displayTitle(topGame.name)} · ${topGame.platform} · ${units(topGame.Global)}M units.`;
  move(d3.select("#atlas-highlight"), 210).attr("x", atlasData.yearPosition(selectedYear));
  bars("year-chart", topPlatforms.map(d => ({ ...d, value: d.sales / summary.sales })), {
    height: 182, max: 1,
    description: `Leading platforms in ${selectedYear} by share of the year's global units`,
    describe: d => `${d.label} · ${units(d.sales)}M units\n${percent(d.value)} of the ${selectedYear} cohort`
  });
}

let rankJourney;
let chooseRankingMarket;
function rankingChart() {
  hideTip();
  const marketKeys = Object.keys(regions);
  const leaders = rankJourney.get(rankingMarket).leaders;
  const first = leaders[0];
  $("ranking-leader").textContent = `${displayTitle(first.name)} leads with ${units(first[rankingMarket])}M units.`;
  d3.select("#ranking-top").selectAll("li").data(leaders).join("li")
    .text(game => `${displayTitle(game.name)} · ${game.platform} · ${units(game[rankingMarket])}M`);
  const {svg, width} = plot("ranking-chart", 240, "Rank of Wii Sports and Pokémon Red/Blue in each market", true);
  const left = 34, right = width - 23, top = 23, bottom = 202;
  const x = d3.scalePoint(marketKeys, [left + 9, right - 5]).padding(.15);
  const y = d3.scaleLog([1, 100], [top, bottom]);
  const shortMarket = {Global:"World", NA:"N. Am.", EU:"Europe", JP:"Japan", Other:"Other"};
  const axis = svg.selectAll(".journey-axis").data([null]).join("g").attr("class","journey-axis");
  axis.attr("transform", `translate(${left},0)`).call(d3.axisLeft(y).tickValues([1, 2, 5, 10, 25, 50, 100])
    .tickFormat(d => "#" + d).tickSize(left - right)).call(g => g.select(".domain").remove());
  const guide = svg.selectAll(".journey-guide").data([rankingMarket]).join(
    enter => enter.append("line").attr("class","journey-guide").attr("x1", x).attr("x2", x)
  ).attr("y1", top - 9).attr("y2", bottom + 3).attr("stroke", colors.gold).attr("stroke-opacity", .55);
  move(guide, 430).attr("x1", x).attr("x2", x);
  const series = Object.entries(duelGames).map(([key, game]) => ({
    key, game, values: marketKeys.map(market => ({market, rank: rankJourney.get(market).ranks.get(game.rank)}))
  }));
  svg.selectAll(".journey-line").data(series, d => d.key).join("path").attr("class","journey-line").attr("fill","none")
    .attr("stroke-width", 2.5).attr("stroke", d => d.key === "wii" ? colors.mint : colors.violet)
    .attr("d", d => d3.line().x(p => x(p.market)).y(p => y(p.rank))(d.values));
  const points = series.flatMap(d => d.values.map(point => ({...point, game:d.game, key:d.key})));
  const dots = svg.selectAll(".journey-dot").data(points,d => d.key + d.market).join("circle").attr("class","journey-dot")
    .attr("cx",d => x(d.market)).attr("cy",d => y(d.rank)).attr("fill", d => d.key === "wii" ? colors.mint : colors.violet)
    .attr("stroke","#17182d").attr("stroke-width",2).attr("r",d => d.market === rankingMarket ? 8 : 5)
    .on("click", (_,d) => chooseRankingMarket(d.market));
  inspect(dots,d => `${displayTitle(d.game.name)} · ${regions[d.market]} · #${d.rank} · ${units(d.game[d.market])}M units`);
  dots.attr("role","button").on("keydown.choose",(event,d) => {
    if (event.key === "Enter" || event.key === " ") {event.preventDefault(); chooseRankingMarket(d.market);}
  });
  svg.selectAll(".journey-market").data(marketKeys).join("text").attr("class","journey-market")
    .attr("x",x).attr("y",225).attr("text-anchor","middle").text(d => shortMarket[d])
    .classed("annotation",d => d === rankingMarket).on("click",(_,d) => chooseRankingMarket(d));
  d3.select("#rank-pins").selectAll("div").data(series).join("div").text(d =>
    `${displayTitle(d.game.name)} · #${rankJourney.get(rankingMarket).ranks.get(d.game.rank)} in ${regions[rankingMarket]}`
  );
}

function blendLines(values, a, b, weight, crossover) {
  const {svg, width} = plot("lab-chart", 310, "Genre shares across every blend of the two selected markets", true);
  const left = 44, right = width - 19, top = 14, bottom = 268;
  const x = d3.scaleLinear([0, 1], [left, right]).clamp(true);
  const y = d3.scaleLinear([0, d3.max(values, d => Math.max(d.a, d.b)) * 1.1], [bottom, top]).nice();
  const focused = $("trace-genre").value;
  const emphasized = new Set(values.slice(0, 2).map(d => d.label));
  if (focused) emphasized.add(focused);
  const palette = d3.scaleOrdinal(genres, d3.schemeTableau10.concat(["#dbc0ff", "#b6dc89"]));
  svg.selectAll(".blend-axis-y").data([null]).join("g").attr("class","blend-axis-y")
    .attr("transform",`translate(${left},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(".0%")).tickSize(left - right))
    .call(g => g.select(".domain").remove());
  svg.selectAll(".blend-axis-x").data([null]).join("g").attr("class","blend-axis-x")
    .attr("transform",`translate(0,${bottom})`).call(d3.axisBottom(x).ticks(4).tickFormat(d3.format(".0%")));
  svg.selectAll(".blend-switch").data(crossover === undefined ? [] : [crossover / 100]).join("line")
    .attr("class","blend-switch").attr("x1",x).attr("x2",x).attr("y1",top).attr("y2",bottom)
    .attr("stroke",colors.soft).attr("stroke-dasharray","3 6").attr("stroke-opacity",.65);
  const ordered = [...values].sort((first,second) => Number(emphasized.has(first.label)) - Number(emphasized.has(second.label)));
  svg.selectAll(".blend-path").data(ordered,d => d.label).join("line").attr("class","blend-path").order()
    .attr("x1",left).attr("x2",right).attr("y1",d => y(d.a)).attr("y2",d => y(d.b))
    .attr("stroke",d => palette(d.label)).attr("stroke-opacity",d => emphasized.has(d.label) ? 1 : .23)
    .attr("stroke-width",d => emphasized.has(d.label) ? 3 : 1.3);
  svg.selectAll(".blend-guide").data([weight]).join("line").attr("class","blend-guide")
    .attr("x1",x).attr("x2",x).attr("y1",top).attr("y2",bottom).attr("stroke",colors.gold).attr("stroke-width",2);
  const dots = svg.selectAll(".blend-dot").data(ordered.filter(d => emphasized.has(d.label)),d => d.label).join("circle")
    .attr("class","blend-dot").attr("cx",x(weight)).attr("cy",d => y(d.value)).attr("r",5)
    .attr("fill",d => palette(d.label)).attr("stroke","#17182d").attr("stroke-width",1.5);
  inspect(dots,d => `${d.label} · ${percent(d.value)} in the blend · ${regions[a]} ${percent(d.a)} · ${regions[b]} ${percent(d.b)}`);
  svg.selectAll(".blend-caption").data([regions[b] + " weight"]).join("text").attr("class","blend-caption")
    .attr("x",(left + right) / 2).attr("y",302).attr("text-anchor","middle").text(d => d);
  const overlay = svg.selectAll(".blend-drag").data([null]).join("rect").attr("class","blend-drag")
    .attr("x",left).attr("y",top).attr("width",right-left).attr("height",bottom-top).attr("fill","transparent")
    .attr("aria-hidden","true");
  overlay.call(d3.drag().container(() => svg.node()).on("start drag",event => {
    const next = Math.round(100 * x.invert(event.x));
    if (+$("weight").value !== next) { $("weight").value = next; lab(); }
  }));
  dots.raise();
  const names = values.filter(d => emphasized.has(d.label));
  d3.select("#blend-legend").selectAll("span").data(names,d => d.label).join("span")
    .style("--trace-color",d => palette(d.label)).text(d => `${d.label} ${percent(d.value)}`);
}

function duelChart() {
  const { svg, width } = plot("duel-chart", 250, "Wii Sports and Pokémon Red/Blue sales side by side by market");
  const left = width < 340 ? 90 : 104, right = width - 38;
  const x = d3.scaleLinear([0, 45], [left, right]);
  const y = d3.scaleBand(geographic, [5, 220]).paddingInner(.17);
  svg.append("g").attr("transform", "translate(0,222)")
    .call(d3.axisBottom(x).tickValues(width < 350 ? [0, 20, 40] : [0, 10, 20, 30, 40]).tickFormat(d => d + "M"));
  const groups = svg.selectAll(".duel-row").data(geographic).join("g").attr("class", "duel-row")
    .attr("transform", d => `translate(0,${y(d)})`);
  groups.append("rect").attr("class", "row-fill").attr("width", width).attr("height", y.bandwidth());
  groups.append("text").attr("x", left - 7).attr("y", y.bandwidth() / 2)
    .attr("dominant-baseline", "central").attr("text-anchor", "end").text(d => regions[d]);
  const center = y.bandwidth() / 2;
  const connector = groups.append("line").attr("y1", center).attr("y2", center)
    .attr("x1", d => x(duelGames.wii[d])).attr("x2", d => x(duelGames.wii[d]))
    .attr("stroke",colors.soft).attr("stroke-width",2);
  move(connector, 700).attr("x2", d => x(duelGames.pokemon[d]));
  [[duelGames.wii, colors.mint], [duelGames.pokemon, colors.violet]].forEach(([game, fill], index) => {
    const point = groups.append("circle").attr("cy", center).attr("cx", d => x(duelGames.wii[d]))
      .attr("r", 5.5).attr("fill", fill).attr("stroke", "#17182d");
    move(point, 700).attr("cx", d => x(game[d]));
    groups.append("text").attr("x", d => x(game[d])).attr("text-anchor","middle")
      .attr("y", center + (index === 0 ? -10 : 17)).text(d => units(game[d]));
  });
  inspect(groups, d => `${regions[d]}\nWii Sports: ${units(duelGames.wii[d])}M\nPokémon Red/Blue: ${units(duelGames.pokemon[d])}M`);
}

const routeMarkets = ["NA", "EU", "JP"];
const routeColors = {NA: "#78d8ff", EU: "#78f2cb", JP: "#ffbd90"};
const consoleNames = {
  "2600":"Atari 2600", "3DS":"Nintendo 3DS", DS:"Nintendo DS", GB:"Game Boy", NES:"NES",
  PC:"PC", PS:"PlayStation", PS2:"PlayStation 2", PS3:"PlayStation 3", PS4:"PlayStation 4",
  SNES:"Super Nintendo", Wii:"Wii", X360:"Xbox 360"
};
const consoleTiles = Object.keys(consoleNames).sort((a,b) =>
  ["2600","3DS","DS","GB","NES","PC","PS","PS2","PS3","PS4","SNES","Wii","X360"].indexOf(a) -
  ["2600","3DS","DS","GB","NES","PC","PS","PS2","PS3","PS4","SNES","Wii","X360"].indexOf(b));
let activeRoute = "";
let stopRoutes;

function openRouteGame(game) {
  $("game-search").value = game.name;
  search();
  const select = $("game");
  if (![...select.options].some(option => option.value === String(game.rank))) {
    select.append(new Option(`${game.name} · ${game.platform}`, game.rank));
  }
  select.value = game.rank;
  gameChart();
  $("game-search").focus({preventScroll:true});
  $("game-search").scrollIntoView({block:"center"});
}

function consoleNetwork() {
  const host = $("console-network");
  const cohort = atlasData.byYear.get(selectedYear);
  const routes = routeMarkets.map(market => {
    const totals = d3.rollups(cohort, games => Math.round(100 * d3.sum(games, game => game[market])), game => game.platform)
      .sort((a,b) => b[1] - a[1] || d3.ascending(a[0],b[0]));
    const [platform, cents] = totals[0];
    const game = cents ? d3.greatest(cohort.filter(game => game.platform === platform), game => game[market]) : null;
    return {market, platform, sales:cents/100, game};
  });
  const global = d3.greatest(cohort, game => game.Global);
  const featured = routes.find(route => route.market === activeRoute);
  $("network-year").textContent = selectedYear;
  $("network-slider").value = selectedYear;
  $("network-world").textContent = displayTitle(global.name);
  $("network-world").onclick = () => openRouteGame(global);
  const live = routes.filter(route => route.game);
  const uniqueConsoles = new Set(live.map(route => route.platform)).size;
  const uniqueGames = new Set(live.map(route => route.game.name)).size;
  $("network-summary").textContent = featured
    ? featured.game
      ? `${regions[featured.market]} · ${consoleNames[featured.platform] ?? featured.platform} led with ${units(featured.sales)}M units. ${displayTitle(featured.game.name)} sold ${units(featured.game[featured.market])}M on that platform.`
      : `${regions[featured.market]} has no positive recorded sales for this release year.`
    : `${uniqueConsoles} leading ${uniqueConsoles === 1 ? "platform" : "platforms"} · ${uniqueGames} ${uniqueGames === 1 ? "bestselling title" : "different bestselling titles"}`;

  const {svg, width} = plot("console-network", 286, `Leading platforms and their bestselling releases in ${selectedYear}`, true);
  const x = [width * .145, width * .49, width * .825];
  const rowY = index => 50 + 92 * index;
  const groups = d3.groups(live, route => route.platform).map(([platform, matches]) => ({
    platform, y:d3.mean(matches, route => rowY(routeMarkets.indexOf(route.market)))
  }));
  const source = new Map(groups.map(d => [d.platform,d.y]));
  const edges = live.map(route => ({...route, y:rowY(routeMarkets.indexOf(route.market))}));
  const link = d3.linkHorizontal();
  function drawLinks(className, coordinates) {
    const paths = svg.selectAll("." + className).data(edges,d => d.market).join(
      enter => enter.append("path").attr("class",className).attr("d",coordinates).attr("opacity",0)
    ).attr("fill","none").attr("stroke",d => routeColors[d.market]).attr("stroke-width", 2.4);
    move(paths, 460).attr("d",coordinates).attr("opacity",d => activeRoute && d.market !== activeRoute ? .18 : .9);
  }
  drawLinks("console-link",d => link({source:[width*.28,source.get(d.platform)],target:[width*.35,d.y]}));
  drawLinks("title-link",d => link({source:[width*.63,d.y],target:[width*.685,d.y]}));

  const portraits = svg.selectAll(".console-node").data(groups,d => d.platform).join(enter => {
    const node = enter.append("foreignObject").attr("class","console-node").attr("height",84).attr("opacity",0);
    const box = node.append("xhtml:div").attr("class","console-portrait");
    box.append("div").attr("class","console-thumb").attr("aria-hidden","true");
    box.append("span");
    return node;
  }).attr("x",0).attr("width",width*.29);
  move(portraits, 420).attr("y",d => d.y - 40).attr("opacity",d => !featured || featured.platform === d.platform ? 1 : .38);
  portraits.select("span").text(d => consoleNames[d.platform] ?? d.platform);
  portraits.select(".console-thumb").style("background-position",d => {
    const tile = Math.max(0, consoleTiles.indexOf(d.platform));
    return `${(tile % 4) * 100 / 3}% ${Math.floor(tile / 4) * 100 / 3}%`;
  });

  const selectors = svg.selectAll(".route-market").data(routes,d => d.market).join(enter => {
    const node = enter.append("foreignObject").attr("class","route-market").attr("height",70);
    node.append("xhtml:button").attr("type","button");
    return node;
  }).attr("x",width*.35).attr("width",width*.28).attr("y",(_,i) => rowY(i)-35);
  selectors.select("button").style("--route-color",d => routeColors[d.market])
    .text(d => regions[d.market]).attr("aria-pressed",d => activeRoute === d.market)
    .on("click",(_,d) => {activeRoute = activeRoute === d.market ? "" : d.market; consoleNetwork();});

  const games = svg.selectAll(".route-title").data(routes,d => d.market).join(enter => {
    const node = enter.append("foreignObject").attr("class","route-title").attr("height",80);
    const button = node.append("xhtml:button").attr("type","button");
    button.append("strong");
    button.append("span");
    return node;
  }).attr("x",width*.685).attr("width",width*.315).attr("y",(_,i) => rowY(i)-40);
  const titles = games.select("button").attr("disabled",d => d.game ? null : true)
    .style("--route-color",d => routeColors[d.market])
    .on("click",(_,d) => {if (d.game) openRouteGame(d.game);});
  titles.select("strong").text(d => d.game ? displayTitle(d.game.name) : "No recorded sales");
  titles.select("span").text(d => d.game ? units(d.game[d.market]) + "M units" : "");
  d3.select("#network-ranks").selectAll("li").data(routeMarkets).join("li").text(market => {
    if (!global[market]) return `${regions[market]} · no recorded units`;
    const rank = 1 + d3.sum(cohort, game => game[market] > global[market]);
    return `${regions[market]} · #${rank}`;
  });
}

function initNetwork() {
  stopRoutes = playback("network-play", "Play years", "Pause years", 1050, () => {
    selectYear(selectedYear + 1);
    return selectedYear < 2016;
  }, () => {stopYears(); if(selectedYear === 2016) selectYear(1980);});
  const pick = year => {stopRoutes(); stopYears(); selectYear(year);};
  $("network-slider").oninput = event => pick(+event.currentTarget.value);
  document.querySelectorAll("[data-network-year]").forEach(button => {
    button.onclick = () => pick(+button.dataset.networkYear);
  });
  consoleNetwork();
}

function initChapters() {
  const byYear = d3.group(rows.filter(d => d.year >= 1980 && d.year <= 2016), d => d.year);
  const dated = Array.from(byYear.values()).flat();
  const platforms = d3.rollups(dated, group => d3.sum(group, d => d.Global), d => d.platform)
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(d => d[0]);
  const summed = d3.rollup(dated, group => d3.sum(group, d => d.Global), d => d.platform, d => d.year);
  const cells = platforms.flatMap(platform => annual.map(({ year }) => ({
    platform, year, sales: summed.get(platform).get(year) ?? 0
  })));
  atlasData = { byYear, platforms, cells, max: d3.max(cells, d => d.sales) };
  atlasWall();
  updateYear();
  $("release-year").oninput = event => {
    stopRoutes?.();
    stopYears();
    selectYear(+event.currentTarget.value);
  };

  document.querySelectorAll("[data-year]").forEach(button => {
    button.onclick = () => { stopRoutes?.(); stopYears(); selectYear(+button.dataset.year); };
  });
  stopYears = playback("year-play", "Play release years", "Pause years", 580, () => {
    selectYear(selectedYear + 1);
    return selectedYear < 2016;
  }, () => { stopRoutes?.(); if (selectedYear === 2016) selectYear(1980); });

  duelGames = {
    wii: rows.find(d => d.name === "Wii Sports" && d.platform === "Wii"),
    pokemon: rows.find(d => d.name === "Pokemon Red/Pokemon Blue" && d.platform === "GB")
  };
  const guesses = [...document.querySelectorAll("[data-guess]")];
  const wins = geographic.filter(key => duelGames.pokemon[key] > duelGames.wii[key]);
  guesses.forEach(button => {
    button.onclick = () => {
      guesses.forEach(item => item.setAttribute("aria-pressed", item === button));
      const correct = Number(button.dataset.guess) === wins.length;
      $("prediction-result").textContent = `${correct ? "You called it." : "The answer is " + wins.length + "."} Japan is the only region where Pokémon outsells Wii Sports: 10.22M to 3.77M. The same game also ranks first in Japan’s full leaderboard.`;
      duelRevealed = true;
      $("duel-chart").hidden = false;
      duelChart();
    };
  });

  const markets = Object.keys(regions);
  rankJourney = new Map(markets.map(key => {
    const ordered = [...rows].sort((a,b) => b[key] - a[key] || a.rank - b.rank);
    const ranks = new Map(Object.values(duelGames).map(game => [
      game.rank, 1 + d3.sum(rows, row => row[key] > game[key])
    ]));
    return [key, {leaders:ordered.slice(0,5), ranks}];
  }));
  const selectMarket = key => {
    rankingMarket = key;
    [...$("ranking-markets").children].forEach((item, index) => item.setAttribute("aria-pressed", key === markets[index]));
    rankingChart();
  };
  const tour = ["Global", "NA", "EU", "Other", "JP"];
  let marketIndex = 0;
  const stopMarkets = playback("market-play", "Play market tour", "Pause market tour", 1300, () => {
    selectMarket(tour[++marketIndex]);
    return marketIndex < tour.length - 1;
  }, () => { marketIndex = 0; selectMarket(tour[marketIndex]); });

  chooseRankingMarket = key => { stopMarkets(); selectMarket(key); };
  Object.entries(regions).forEach(([key, name]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.setAttribute("aria-pressed", key === rankingMarket);
    button.onclick = () => {
      chooseRankingMarket(key);
    };
    $("ranking-markets").append(button);
  });
  rankingChart();
}

async function init() {
  rows = await d3.csv("vgsales.csv", d => ({
    rank: +d.Rank, name: d.Name, platform: d.Platform, year: /^\d{4}$/.test(d.Year) ? +d.Year : null,
    genre: d.Genre, ...Object.fromEntries(Object.keys(regions).map(key => [key, +d[key + "_Sales"]]))
  }));
  ranked = [...rows].sort((a, b) => d3.descending(a.Global, b.Global) || d3.ascending(a.rank, b.rank));
  prefix = [0];
  ranked.forEach(d => prefix.push(prefix.at(-1) + d.Global));
  total = prefix.at(-1);
  genres = [...new Set(rows.map(d => d.genre))].sort();
  const byYear = d3.group(rows, d => d.year);
  annual = d3.range(1980, 2017).map(year => {
    const cohort = byYear.get(year) ?? [];
    return { year, count: cohort.length, sales: d3.sum(cohort, d => d.Global) };
  });
  $("total-rows").textContent = d3.format(",")(rows.length);
  $("total-sales").textContent = (total / 1000).toFixed(2) + "B";
  $("total-platforms").textContent = new Set(rows.map(d => d.platform)).size;
  const controls = document.createElement("div");
  controls.id = "scene-controls";
  $("story-chart").after(controls);

  tabs.forEach((tab, i) => {
    tab.onclick = () => {
      scrollTarget = i;
      scene = i;
      renderScene();
      const trigger = innerHeight * (innerWidth <= 760 ? .85 : .55);
      const step = steps[i].getBoundingClientRect();
      const destination = scrollY + step.top - Math.max(80, trigger - step.height * .25);
      window.scrollTo({ top: destination });
      requestScrollSync();
    };
  });
  ["market-a", "market-b"].forEach(id => {
    $(id).replaceChildren(...geographic.map(key => new Option(regions[key], key)));
    $(id).onchange = lab;
  });
  $("market-b").value = "JP";
  $("era").onchange = lab;
  $("weight").oninput = lab;
  $("trace-genre").append(...genres.map(genre => new Option(genre,genre)));
  $("trace-genre").onchange = lab;
  $("game-search").oninput = search;
  $("game").onchange = gameChart;

  timeline("hero-chart", true);
  renderScene();
  initChapters();
  initNetwork();
  lab();
  search();
  syncScroll();
  addEventListener("scroll", () => { hideTip(); requestScrollSync(); }, { passive: true });
  let resizeTimer;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      timeline("hero-chart", true);
      renderScene();
      atlasWall();
      updateYear();
      consoleNetwork();
      rankingChart();
      if (duelRevealed) duelChart();
      lab();
      gameChart();
      syncScroll();
    }, 100);
  });
}

init().catch(error => {
  console.error(error);
  $("load-error").hidden = false;
});
