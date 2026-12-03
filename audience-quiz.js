(() => {
  "use strict";

  const get = id => document.getElementById(id);
  const markets = [
    {key:"NA", label:"North America", color:"#78d8ff"},
    {key:"EU", label:"Europe", color:"#78f2cb"},
    {key:"JP", label:"Japan", color:"#ffbd90"},
    {key:"Other", label:"Other markets", color:"#b6a0ff"}
  ];
  const search = get("game-search");
  const select = get("game");
  const check = get("quiz-check");
  const next = get("quiz-next");
  const reveal = get("quiz-reveal");
  const result = get("quiz-result");
  let records, pool, rankByMarket, current;
  let guess = "";
  let answered = false;
  let attempts = 0;
  let correct = 0;
  let seen = new Set();

  const choices = d3.select("#quiz-choices").selectAll("button").data(markets).join("button")
    .attr("type","button").attr("disabled",true).style("--market-color",market => market.color)
    .text(market => market.label).on("click",(_,market) => {
      if (answered) return;
      guess = market.key;
      refreshChoices();
    });

  function refreshChoices(winners = []) {
    choices.attr("aria-pressed",market => market.key === guess)
      .property("disabled",!current || answered)
      .classed("quiz-correct",market => winners.includes(market.key));
    check.disabled = !guess || answered;
  }

  function chooseGame(name, rank) {
    search.value = name;
    search.dispatchEvent(new Event("input",{bubbles:true}));
    if (rank && [...select.options].some(option => option.value === String(rank))) {
      select.value = rank;
      select.dispatchEvent(new Event("change",{bubbles:true}));
    }
    syncGame();
  }

  function syncGame() {
    const match = records.get(select.value);
    if (match === current) return;
    current = match && markets.some(market => match[market.key] > 0) ? match : undefined;
    guess = "";
    answered = false;
    reveal.hidden = true;
    get("quiz-title").textContent = current ? `${current.title} · ${current.platform}` : "Choose a release with recorded market sales";
    result.textContent = current ? "Pick the market you think bought the most copies." : "Try another title to start a round.";
    refreshChoices();
  }

  function drawBreakdown(game) {
    const sum = d3.sum(markets, market => game[market.key]);
    const shares = markets.map(market => {
      const exact = 100 * game[market.key] / sum;
      return {...market, count:Math.floor(exact), remainder:exact % 1};
    });
    const available = 100 - d3.sum(shares, share => share.count);
    [...shares].sort((a,b) => b.remainder - a.remainder).slice(0,available).forEach(share => share.count++);
    const tiles = shares.flatMap(share => Array.from({length:share.count},() => share.color));
    const tileWidth = 24, tileHeight = 18;
    const svg = d3.select("#quiz-waffle").selectAll("svg").data([null]).join("svg")
      .attr("viewBox","0 0 480 90").attr("role","img")
      .attr("aria-label",shares.map(share => `${share.label} ${share.count} of 100`).join(", "));
    const squares = svg.selectAll("rect").data(tiles).join("rect")
      .attr("x",(_,i) => i % 20 * tileWidth).attr("y",(_,i) => Math.floor(i / 20) * tileHeight)
      .attr("width",tileWidth-2).attr("height",tileHeight-2).attr("rx",2).attr("fill",color => color);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      squares.interrupt().attr("opacity",.2).transition().delay((_,i) => i * 5).duration(200).attr("opacity",1);
    } else {
      squares.attr("opacity",1);
    }
    const items = d3.select("#quiz-breakdown").selectAll("li").data(shares,share => share.key).join(enter => {
      const row = enter.append("li");
      row.append("strong");
      row.append("span");
      return row;
    });
    items.select("strong").style("color",share => share.color).text(share => share.label);
    items.select("span").text(share => {
      const copies = game[share.key];
      const rank = rankByMarket.get(share.key).get(copies);
      return `${share.count} of 100 · ${d3.format(".2~f")(copies)}M units${copies ? ` · #${rank} locally` : ""}`;
    });
  }

  check.onclick = () => {
    if (!current || !guess || answered) return;
    answered = true;
    attempts++;
    seen.add(current.rank);
    const highest = d3.max(markets, market => current[market.key]);
    const winners = markets.filter(market => current[market.key] === highest);
    const right = winners.some(market => market.key === guess);
    if (right) correct++;
    const selected = markets.find(market => market.key === guess).label;
    const labels = new Intl.ListFormat("en").format(winners.map(market => market.label));
    result.textContent = right
      ? `You called it. ${labels} ${winners.length === 1 ? "led" : "tied for the lead"}.`
      : `You picked ${selected}. ${labels} ${winners.length === 1 ? "led" : "tied for the lead"}.`;
    get("quiz-score").textContent = `${correct} correct / ${attempts} ${attempts === 1 ? "guess" : "guesses"}`;
    drawBreakdown(current);
    reveal.hidden = false;
    refreshChoices(winners.map(market => market.key));
  };

  next.onclick = () => {
    let available = pool.filter(game => game !== current && !seen.has(game.rank));
    if (!available.length) {
      seen = new Set();
      available = pool.filter(game => game !== current);
    }
    const game = available[Math.floor(Math.random() * available.length)];
    chooseGame(game.name, game.rank);
  };

  d3.csv("vgsales.csv", row => ({
    rank:row.Rank, name:row.Name, title:row.Name === "Pokemon Red/Pokemon Blue" ? "Pokémon Red/Blue" : row.Name,
    platform:row.Platform, global:+row.Global_Sales,
    ...Object.fromEntries(markets.map(market => [market.key,+row[market.key + "_Sales"]]))
  })).then(games => {
    records = new Map(games.map(game => [game.rank,game]));
    pool = games.filter(game => game.global >= 1 && markets.some(market => game[market.key] > 0));
    rankByMarket = new Map(markets.map(({key}) => {
      const sales = games.map(game => game[key]).sort((a,b) => b-a);
      const ranks = new Map();
      sales.forEach((value,index) => { if (!ranks.has(value)) ranks.set(value,index+1); });
      return [key,ranks];
    }));
    new MutationObserver(syncGame).observe(select,{childList:true});
    new MutationObserver(syncGame).observe(get("game-status"),{childList:true});
    select.addEventListener("change",syncGame);
    search.addEventListener("input",syncGame);
    document.querySelectorAll("[data-quiz-game]").forEach(button => {
      button.onclick = () => chooseGame(button.dataset.quizGame);
    });
    next.disabled = pool.length < 2;
    syncGame();
  }).catch(error => {
    console.error(error);
    result.textContent = "The guessing challenge could not load.";
  });
})();
