(() => {
  "use strict";

  const canvas = document.getElementById("world");
  const ctx = canvas.getContext("2d");
  const W = 40;
  const H = 40;
  const T = 32;
  const DAY_DURATION = 60;
  const saveKey = "cozy_valley_safari_v2";

  const crops = {
    turnip: { name: "Репа", seed: "turnip_seed", emoji: "🥬", days: 3, price: 12, seedPrice: 4, color: "#e5b53c" },
    carrot: { name: "Морковь", seed: "carrot_seed", emoji: "🥕", days: 4, price: 19, seedPrice: 6, color: "#ed9144" },
    strawberry: { name: "Клубника", seed: "strawberry_seed", emoji: "🍓", days: 5, price: 32, seedPrice: 9, color: "#e85d72" }
  };

  const state = {
    x: 19 * T + 16,
    y: 22 * T + 16,
    coins: 80,
    energy: 100,
    day: 1,
    dayElapsed: 0,
    lastCountdown: null,
    selectedCrop: "turnip",
    cameraZoom: 1,
    inventory: { turnip_seed: 8, turnip: 0, carrot_seed: 0, carrot: 0, strawberry_seed: 0, strawberry: 0, egg: 0, feed: 2 },
    plots: {},
    keys: {},
    joystick: { x: 0, y: 0 },
    sprinting: false,
    last: 0,
    toastTimer: 0,
    weather: "Ясно",
    harvested: 0,
    questClaimed: false,
    chickensFed: false
  };
  let pendingPlotKey = null;
  let hoveredWorldCell = null;

  const plotCells = [];
  for (let y = 7; y < 12; y++) {
    for (let x = 7; x < 14; x++) plotCells.push([x, y]);
  }
  for (let y = 17; y < 22; y++) {
    for (let x = 17; x < 23; x++) plotCells.push([x, y]);
  }

  function cameraView() {
    const scale = Math.min(canvas.width / 480, canvas.height / 640) * state.cameraZoom;
    const viewWidth = canvas.width / scale;
    const viewHeight = canvas.height / scale;
    const cameraX = Math.max(0, Math.min(W * T - viewWidth, state.x - viewWidth / 2));
    const cameraY = Math.max(0, Math.min(H * T - viewHeight, state.y - viewHeight / 2));
    return { scale, viewWidth, viewHeight, cameraX, cameraY };
  }

  function setCameraZoom(zoom) {
    state.cameraZoom = Math.max(0.75, Math.min(1.5, Math.round(zoom * 100) / 100));
    updateUI();
    save();
  }

  for (const [x, y] of plotCells) {
    const key = plotKey(x, y);
    state.plots[key] = { tilled: true, crop: null, growth: 0, watered: false };
  }

  const trees = [];
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      if (
        ((x * 17 + y * 31) % 23 === 0) &&
        !plotCells.some(p => p[0] === x && p[1] === y) &&
        !(x >= 16 && x <= 23 && y >= 14 && y <= 23)
      ) {
        trees.push([x, y]);
      }
    }
  }
  const treeCells = new Set(trees.map(([x, y]) => plotKey(x, y)));
  const marketCrops = Object.keys(crops);

  const sites = [
    [7, 7, "⌂"],
    [32, 7, "≈"],
    [7, 31, "♣"],
    [33, 31, "◆"],
    [32, 20, "🧺"]
  ];

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(saveKey) || localStorage.getItem("cozy_valley_safari_v1") || "null");
      if (!saved) return;
      state.coins = Number.isFinite(saved.coins) ? saved.coins : state.coins;
      state.energy = Number.isFinite(saved.energy) ? Math.max(0, Math.min(100, saved.energy)) : state.energy;
      state.day = Number.isFinite(saved.day) ? Math.max(1, saved.day) : state.day;
      state.dayElapsed = Number.isFinite(saved.dayElapsed) ? Math.max(0, Math.min(DAY_DURATION - 0.01, saved.dayElapsed)) : 0;
      state.x = Number.isFinite(saved.x) ? saved.x : state.x;
      state.y = Number.isFinite(saved.y) ? saved.y : state.y;
      state.cameraZoom = Number.isFinite(saved.cameraZoom) ? Math.max(0.75, Math.min(1.5, saved.cameraZoom)) : state.cameraZoom;
      state.selectedCrop = crops[saved.selectedCrop] ? saved.selectedCrop : "turnip";
      state.weather = typeof saved.weather === "string" ? saved.weather : state.weather;
      state.harvested = Number.isFinite(saved.harvested) ? saved.harvested : 0;
      state.questClaimed = Boolean(saved.questClaimed);
      state.chickensFed = Boolean(saved.chickensFed);
      Object.assign(state.inventory, saved.inventory || {});
      for (const [key, value] of Object.entries(saved.plots || {})) {
        if (value && typeof value === "object") {
          state.plots[key] = {
            tilled: Boolean(value.tilled),
            crop: crops[value.crop] ? value.crop : null,
            growth: Number.isFinite(value.growth) ? Math.max(0, value.growth) : 0,
            watered: Boolean(value.watered)
          };
        }
      }
    } catch (error) {
      console.warn("Не удалось загрузить сохранение.", error);
    }
  }

  function save() {
    try {
      localStorage.setItem(saveKey, JSON.stringify({ ...state, keys: {} }));
    } catch (error) {
      console.warn("Не удалось сохранить игру.", error);
    }
  }

  function toast(message) {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.classList.remove("show"), 1900);
  }

  function plotKey(x, y) {
    return `${x},${y}`;
  }

  function cellAt(x, y) {
    return [Math.floor(x / T), Math.floor(y / T)];
  }

  function nearPlot() {
    const [cx, cy] = cellAt(state.x, state.y);
    let best = null;
    let distance = 999;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const key = plotKey(cx + dx, cy + dy);
        if (state.plots[key]) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d < distance) {
            distance = d;
            best = { x: cx + dx, y: cy + dy, p: state.plots[key] };
          }
        }
      }
    }
    return best;
  }

  function spend(energy) {
    if (state.energy < energy) {
      toast("Не хватает энергии!");
      return false;
    }
    state.energy -= energy;
    return true;
  }

  function nearChickenCoop() {
    const [x, y] = cellAt(state.x, state.y);
    return x >= 24 && x <= 32 && y >= 14 && y <= 23;
  }

  function feedChickens(fromWorldClick = false) {
    if (!fromWorldClick && !nearChickenCoop()) {
      toast("Подойди к курятнику, чтобы покормить кур.");
      return;
    }
    if (state.chickensFed) {
      toast("Куры уже накормлены на сегодня.");
      return;
    }
    if ((state.inventory.feed || 0) < 1) {
      toast("Корм закончился — купи его в магазине.");
      return;
    }
    state.inventory.feed--;
    state.chickensFed = true;
    updateUI();
    save();
    toast("Куры накормлены! Завтра будет 3 яйца 🐔");
  }

  function interactPlot(plot) {
    const p = plot.p;
    if (!p.crop && !p.tilled) {
      if (!spend(3)) return;
      p.tilled = true;
      updateUI();
      save();
      toast("Грядка подготовлена — выбери семена 🌱");
    }
    if (!p.crop) {
      showSeedPicker(plot);
      return;
    }
    const crop = crops[p.crop];
    if (p.growth >= crop.days) {
      state.inventory[p.crop] = (state.inventory[p.crop] || 0) + 1;
      state.harvested++;
      p.crop = null;
      p.growth = 0;
      p.watered = false;
      const completedQuest = state.harvested >= 3 && !state.questClaimed;
      if (completedQuest) {
        state.questClaimed = true;
        state.coins += 25;
      }
      updateUI();
      save();
      toast(completedQuest ? `Урожай ${crop.name}! Цель выполнена: +25 монет 🎉` : `Урожай: ${crop.name}! 🌾`);
      return;
    }
    if (!p.watered) {
      if (!spend(1)) return;
      p.watered = true;
      updateUI();
      save();
      toast(`Полито: ${crop.name} 💧`);
      return;
    }
    toast(`${crop.name}: рост ${p.growth}/${crop.days} дней. Уже полито сегодня.`);
  }

  function act() {
    if (nearChickenCoop()) {
      feedChickens();
      return;
    }
    const plot = nearPlot();
    if (!plot) {
      toast("Нажми на грядку, курятник или торговую лавку.");
      return;
    }
    interactPlot(plot);
  }

  function worldCellFromPointer(event) {
    const rect = canvas.getBoundingClientRect();
    const { scale, cameraX, cameraY } = cameraView();
    const pixelX = (event.clientX - rect.left) * canvas.width / rect.width;
    const pixelY = (event.clientY - rect.top) * canvas.height / rect.height;
    return cellAt(cameraX + pixelX / scale, cameraY + pixelY / scale);
  }

  function interactWithWorldObject(event) {
    const [x, y] = worldCellFromPointer(event);
    const plot = state.plots[plotKey(x, y)];
    if (plot) {
      interactPlot({ x, y, p: plot });
      return;
    }
    if (x >= 25 && x <= 31 && y >= 15 && y <= 21) {
      feedChickens(true);
      return;
    }
    if (x === 32 && y === 20) {
      showShop();
      return;
    }
    toast("Нажми на грядку, курятник или торговую лавку.");
  }

  canvas.addEventListener("click", interactWithWorldObject);
  canvas.addEventListener("pointermove", event => {
    const [x, y] = worldCellFromPointer(event);
    const isInteractive =
      Boolean(state.plots[plotKey(x, y)]) ||
      (x >= 25 && x <= 31 && y >= 15 && y <= 21) ||
      (x === 32 && y === 20);
    hoveredWorldCell = isInteractive ? [x, y] : null;
    canvas.style.cursor = isInteractive ? "pointer" : "default";
  });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    setCameraZoom(state.cameraZoom + (event.deltaY < 0 ? 0.05 : -0.05));
  }, { passive: false });
  canvas.addEventListener("pointerleave", () => {
    hoveredWorldCell = null;
    canvas.style.cursor = "default";
  });

  function nextDay() {
    state.day++;
    state.dayElapsed = 0;
    state.lastCountdown = null;
    state.energy = 100;
    const roll = (state.day * 7) % 5;
    state.weather = roll === 0 ? "Дождь" : roll === 1 ? "Ветер" : "Ясно";
    for (const plot of Object.values(state.plots)) {
      if (plot.crop && (plot.watered || state.weather === "Дождь")) plot.growth++;
      plot.watered = false;
    }
    const laidEggs = state.chickensFed;
    if (laidEggs) {
      state.inventory.egg = (state.inventory.egg || 0) + 3;
    }
    state.chickensFed = false;
    updateUI();
    save();
    const chickenMessage = laidEggs ? "Куры снесли 3 яйца 🥚" : "Покорми кур у курятника, чтобы они снесли яйца.";
    toast(state.weather === "Дождь" ? `Доброе утро! Дождь полил грядки. ${chickenMessage} 🌧` : `Доброе утро! ${chickenMessage}`);
  }

  function featuredCrop() {
    return marketCrops[Math.floor((state.day - 1) / 7) % marketCrops.length];
  }

  function updateUI() {
    document.getElementById("coins").textContent = state.coins;
    document.getElementById("energy").textContent = state.energy;
    const season = state.day <= 28 ? "Весна" : state.day <= 56 ? "Лето" : state.day <= 84 ? "Осень" : "Зима";
    document.getElementById("season").textContent = `${season} · День ${state.day}`;
    updateDayTimer();
    document.getElementById("weather").textContent = `${state.weather === "Дождь" ? "🌧" : state.weather === "Ветер" ? "🍃" : "☀"} ${state.weather}`;
    document.getElementById("zoomLevel").textContent = `${Math.round(state.cameraZoom * 100)}%`;
    const cropId = state.selectedCrop;
    const crop = crops[cropId];
    let bestGrowth = 0;
    for (const plot of Object.values(state.plots)) {
      if (plot.crop === cropId) bestGrowth = Math.max(bestGrowth, plot.growth);
    }
    document.getElementById("previewIcon").textContent = crop.emoji;
    document.getElementById("previewName").textContent = crop.name;
    const previewPrice = crop.price * (cropId === featuredCrop() ? 1.5 : 1);
    document.getElementById("previewDetails").textContent =
      `${bestGrowth ? `${Math.min(bestGrowth, crop.days)}/${crop.days}` : crop.days} дн. · ${previewPrice} 🪙 · семян ${state.inventory[crop.seed] || 0}`;
    document.getElementById("previewProgress").style.width = `${Math.min(100, (bestGrowth / crop.days) * 100)}%`;
    const featured = crops[featuredCrop()];
    document.getElementById("marketEvent").textContent = `🧺 Рынок недели · ${featured.emoji} ${featured.name} продаётся на 50% дороже`;
    document.getElementById("hint").textContent =
      state.questClaimed ? "Цель готова · тапни грядку, кур или лавку" : `Урожай ${state.harvested}/3 · тапни грядку, кур или лавку`;
    document.getElementById("action").innerHTML =
      nearChickenCoop() ? `🐔 ${state.chickensFed ? "Куры накормлены" : "Покормить кур"} <kbd>E</kbd>` : `Действие <kbd>E</kbd>`;
    document.getElementById("forecast").textContent = `Погода сегодня: ${state.weather.toLowerCase()}`;
  }

  function updateDayTimer() {
    const remaining = Math.max(0, Math.ceil(DAY_DURATION - state.dayElapsed));
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    document.getElementById("dayTimer").textContent =
      `Новый день через ${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    state.lastCountdown = remaining;
  }

  function drawTile(x, y, sx, sy) {
    ctx.fillStyle = (x + y) % 2 ? "#84c96f" : "#8bd477";
    ctx.fillRect(sx, sy, T, T);
    ctx.fillStyle = "#77bd66";
    ctx.fillRect(sx + ((x * 7 + y * 3) % 23), sy + ((y * 11 + x) % 24), 2, 2);
    if ((x * 13 + y * 7) % 17 === 0) {
      ctx.fillStyle = "#f4e7a4";
      ctx.fillRect(sx + 15, sy + 10, 3, 3);
    }
  }

  function drawTree(x, y, sx, sy) {
    ctx.fillStyle = "#775239";
    ctx.fillRect(sx + 13, sy + 15, 7, 17);
    ctx.fillStyle = "#39734b";
    ctx.fillRect(sx + 3, sy + 3, 27, 22);
    ctx.fillStyle = "#4e9658";
    ctx.fillRect(sx + 7, sy, 19, 23);
    ctx.fillStyle = "#72b96a";
    ctx.fillRect(sx + 8, sy + 4, 7, 6);
  }

  function draw() {
    const { scale, viewWidth: vw, viewHeight: vh, cameraX: camX, cameraY: camY } = cameraView();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    for (let y = Math.floor(camY / T); y <= Math.ceil((camY + vh) / T); y++) {
      for (let x = Math.floor(camX / T); x <= Math.ceil((camX + vw) / T); x++) {
        const sx = x * T - camX;
        const sy = y * T - camY;
        drawTile(x, y, sx, sy);
        const plot = state.plots[plotKey(x, y)];
        if (plot) {
          ctx.fillStyle = "#95613e";
          ctx.fillRect(sx + 2, sy + 4, 28, 24);
          ctx.fillStyle = "#b77c50";
          for (let i = 0; i < 3; i++) ctx.fillRect(sx + 5, sy + 8 + i * 7, 22, 2);
          if (plot.crop) {
            const crop = crops[plot.crop];
            ctx.fillStyle = "#3c8b4e";
            ctx.fillRect(sx + 13, sy + 13, 5, 9);
            ctx.fillStyle = crop.color;
            ctx.fillRect(sx + 8, sy + 7, 14, 9);
            if (plot.growth >= crop.days) ctx.fillRect(sx + 6, sy + 3, 18, 8);
          }
          if (plot.watered) {
            ctx.fillStyle = "#77c8e8";
            ctx.fillRect(sx + 24, sy + 4, 4, 4);
          }
        }
      }
    }

    for (const [x, y] of trees) {
      const sx = x * T - camX;
      const sy = y * T - camY;
      if (sx > -40 && sy > -40 && sx < vw && sy < vh) drawTree(x, y, sx, sy);
    }

    const hx = 18 * T - camX;
    const hy = 14 * T - camY;
    ctx.fillStyle = "#e8d5a5";
    ctx.fillRect(hx, hy + 10, 5 * T, 3 * T);
    ctx.fillStyle = "#9b5b4c";
    ctx.fillRect(hx - 5, hy, 5 * T + 10, 20);
    ctx.fillStyle = "#bd7658";
    ctx.fillRect(hx + 12, hy + 17, 35, 25);
    ctx.fillStyle = "#6a493c";
    ctx.fillRect(hx + 61, hy + 37, 19, 37);
    ctx.fillStyle = "#f1d98b";
    ctx.fillRect(hx + 100, hy + 37, 25, 22);

    const fx = 25 * T - camX;
    const fy = 15 * T - camY;
    ctx.strokeStyle = "#f0dfb0";
    ctx.lineWidth = 4;
    ctx.strokeRect(fx, fy, 6 * T, 7 * T);
    for (const [x, y] of [[26, 17], [29, 19], [27, 21]]) {
      const cx = x * T - camX;
      const cy = y * T - camY;
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(cx + 7, cy + 10, 17, 12);
      ctx.fillStyle = "#e8a94b";
      ctx.fillRect(cx + 20, cy + 12, 6, 4);
      ctx.fillRect(cx + 12, cy + 22, 2, 4);
      ctx.fillRect(cx + 19, cy + 22, 2, 4);
      ctx.fillStyle = "#d9775a";
      ctx.fillRect(cx + 12, cy + 7, 5, 4);
    }

    for (const [x, y, symbol] of sites) {
      const sx = x * T - camX;
      const sy = y * T - camY;
      ctx.fillStyle = "#d8b66c";
      ctx.fillRect(sx + 3, sy + 3, 26, 26);
      ctx.fillStyle = "#fff1c6";
      ctx.font = "20px serif";
      ctx.fillText(symbol, sx + 7, sy + 23);
    }

    const px = state.x - camX;
    const py = state.y - camY;
    ctx.fillStyle = "#42633c";
    ctx.fillRect(px - 9, py + 10, 18, 5);
    ctx.fillStyle = "#6a4432";
    ctx.fillRect(px - 7, py - 12, 14, 21);
    ctx.fillStyle = "#f1c48b";
    ctx.fillRect(px - 6, py - 23, 12, 12);
    ctx.fillStyle = "#76513b";
    ctx.fillRect(px - 7, py - 25, 14, 5);
    ctx.fillStyle = "#e8b65d";
    ctx.fillRect(px - 8, py - 2, 16, 5);

    const plot = nearPlot();
    if (plot) {
      ctx.strokeStyle = "#ffe58c";
      ctx.lineWidth = 2;
      ctx.strokeRect(plot.x * T - camX + 2, plot.y * T - camY + 2, 28, 28);
    }
    if (hoveredWorldCell) {
      ctx.strokeStyle = "#fff8d8";
      ctx.lineWidth = 2;
      ctx.strokeRect(hoveredWorldCell[0] * T - camX + 2, hoveredWorldCell[1] * T - camY + 2, 28, 28);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function isBlocked(x, y) {
    if (x < T || y < T || x > W * T - T || y > H * T - T) return true;
    const [cx, cy] = cellAt(x, y);
    if (treeCells.has(plotKey(cx, cy))) return true;
    if (cx >= 17 && cx <= 23 && cy >= 14 && cy <= 18) return true;
    if (cx >= 25 && cx <= 31 && cy >= 15 && cy <= 22) return true;
    return false;
  }

  function move(dt) {
    const wasNearCoop = nearChickenCoop();
    let dx = (state.keys.right ? 1 : 0) - (state.keys.left ? 1 : 0);
    let dy = (state.keys.down ? 1 : 0) - (state.keys.up ? 1 : 0);
    if (Math.hypot(state.joystick.x, state.joystick.y) > 0) {
      dx = state.joystick.x;
      dy = state.joystick.y;
    }
    const inputLength = Math.hypot(dx, dy);
    if (!inputLength) return;
    const length = Math.hypot(dx, dy);
    const speed = state.sprinting || state.keys.sprint ? 175 : 115;
    const scale = Math.min(1, inputLength) / length * speed * dt;
    dx *= scale;
    dy *= scale;
    const nextX = state.x + dx;
    const nextY = state.y + dy;
    if (!isBlocked(nextX, state.y)) state.x = nextX;
    if (!isBlocked(state.x, nextY)) state.y = nextY;
    if (wasNearCoop !== nearChickenCoop()) updateUI();
  }

  function loop(time) {
    const dt = Math.min(0.04, (time - state.last) / 1000 || 0);
    state.last = time;
    move(dt);
    state.dayElapsed += dt;
    if (state.dayElapsed >= DAY_DURATION) {
      nextDay();
    } else {
      const countdown = Math.ceil(DAY_DURATION - state.dayElapsed);
      if (countdown !== state.lastCountdown) updateDayTimer();
    }
    draw();
    requestAnimationFrame(loop);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const density = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * density);
    canvas.height = Math.round(rect.height * density);
  }

  function showSeedPicker(plot) {
    pendingPlotKey = plotKey(plot.x, plot.y);
    const choices = document.getElementById("seedChoices");
    choices.innerHTML = "";
    document.getElementById("seedHelp").textContent =
      `Семена: ${Object.values(crops).reduce((total, crop) => total + (state.inventory[crop.seed] || 0), 0)} · посадка стоит 2 энергии`;
    for (const [id, crop] of Object.entries(crops)) {
      const count = state.inventory[crop.seed] || 0;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "seed-button";
      button.disabled = count < 1 || state.energy < 2;
      button.setAttribute("aria-label", `${crop.name}, ${crop.days} дней, ${count} семян`);
      button.innerHTML = `${crop.emoji}<small>${crop.name}<br>${crop.days} дн. · ${crop.price} 🪙<br>Семян: ${count}</small>`;
      button.onclick = () => plantCropAt(id);
      choices.append(button);
    }
    document.getElementById("seedModal").classList.remove("hidden");
  }

  function plantCropAt(cropId) {
    const plot = state.plots[pendingPlotKey];
    const crop = crops[cropId];
    if (!plot || !crop || plot.crop || !plot.tilled) {
      document.getElementById("seedModal").classList.add("hidden");
      toast("Эта грядка больше недоступна.");
      return;
    }
    if ((state.inventory[crop.seed] || 0) < 1) {
      toast("Семена закончились — купи их в магазине.");
      return;
    }
    if (!spend(2)) return;
    state.inventory[crop.seed]--;
    state.selectedCrop = cropId;
    plot.crop = cropId;
    plot.growth = 0;
    plot.watered = false;
    pendingPlotKey = null;
    document.getElementById("seedModal").classList.add("hidden");
    updateUI();
    save();
    toast(`Посажено: ${crop.name} 🌱`);
  }

  function showInventory() {
    const inventory = document.getElementById("inventory");
    const picker = document.getElementById("cropPicker");
    inventory.innerHTML = "";
    picker.innerHTML = "";

    const names = {
      turnip_seed: "Семена репы",
      turnip: "Репа",
      carrot_seed: "Семена моркови",
      carrot: "Морковь",
      strawberry_seed: "Семена клубники",
      strawberry: "Клубника",
      egg: "Яйцо",
      feed: "Корм для кур"
    };
    for (const [id, count] of Object.entries(state.inventory)) {
      const row = document.createElement("div");
      row.className = "item";
      row.innerHTML = `<span>${names[id] || id}</span><b>${count}</b>`;
      inventory.append(row);
    }
    for (const [id, crop] of Object.entries(crops)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `crop-button${state.selectedCrop === id ? " active" : ""}`;
      button.innerHTML = `${crop.emoji}<small>${crop.name}</small>`;
      button.onclick = () => {
        state.selectedCrop = id;
        save();
        showInventory();
        toast(`Выбрано: ${crop.name}`);
      };
      picker.append(button);
    }
    document.getElementById("inventoryModal").classList.remove("hidden");
  }

  function showShop() {
    const seedShop = document.getElementById("seedShop");
    seedShop.innerHTML = "";
    for (const [id, crop] of Object.entries(crops)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "seed-button";
      button.disabled = state.coins < crop.seedPrice;
      button.innerHTML = `${crop.emoji}<small>${crop.name}<br>${crop.seedPrice} монет</small>`;
      button.onclick = () => {
        if (state.coins < crop.seedPrice) return;
        state.coins -= crop.seedPrice;
        state.inventory[crop.seed] = (state.inventory[crop.seed] || 0) + 1;
        state.selectedCrop = id;
        updateUI();
        save();
        showShop();
        toast(`Куплено семя: ${crop.name}`);
      };
      seedShop.append(button);
    }
    const feedButton = document.createElement("button");
    feedButton.type = "button";
    feedButton.className = "seed-button";
    feedButton.disabled = state.coins < 4;
    feedButton.title = feedButton.disabled ? "Нужно 4 монеты" : "Корм на один день для всех кур";
    feedButton.innerHTML = `🌾<small>Корм для кур<br>4 монеты</small>`;
    feedButton.onclick = () => {
      if (state.coins < 4) return;
      state.coins -= 4;
      state.inventory.feed = (state.inventory.feed || 0) + 1;
      updateUI();
      save();
      showShop();
      toast("Куплен корм для кур 🐔");
    };
    seedShop.append(feedButton);
    document.getElementById("shopModal").classList.remove("hidden");
  }

  function sell(openInventory) {
    let total = 0;
    for (const [id, crop] of Object.entries(crops)) {
      const count = state.inventory[id] || 0;
      const marketMultiplier = id === featuredCrop() ? 1.5 : 1;
      total += Math.floor(count * crop.price * marketMultiplier);
      state.inventory[id] = 0;
    }
    const eggs = state.inventory.egg || 0;
    total += eggs * 8;
    state.inventory.egg = 0;
    if (!total) {
      toast("Пока нечего продавать.");
      return;
    }
    state.coins += total;
    updateUI();
    save();
    if (openInventory) showInventory();
    toast(`Продано на ${total} монет!`);
  }

  const joystick = document.getElementById("joystick");
  const joystickThumb = document.getElementById("joystickThumb");
  let joystickPointer = null;
  function resetJoystick() {
    joystickPointer = null;
    state.joystick.x = 0;
    state.joystick.y = 0;
    joystickThumb.style.transform = "translate(-50%, -50%)";
  }
  function updateJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width / 2 - joystickThumb.offsetWidth / 2;
    const rawX = (event.clientX - (rect.left + rect.width / 2)) / radius;
    const rawY = (event.clientY - (rect.top + rect.height / 2)) / radius;
    const magnitude = Math.hypot(rawX, rawY);
    if (!magnitude) {
      resetJoystick();
      return;
    }
    const limited = Math.min(1, magnitude);
    const deadzone = 0.16;
    const strength = limited <= deadzone ? 0 : (limited - deadzone) / (1 - deadzone);
    state.joystick.x = rawX / magnitude * strength;
    state.joystick.y = rawY / magnitude * strength;
    joystickThumb.style.transform =
      `translate(calc(-50% + ${(rawX / magnitude) * limited * radius}px), calc(-50% + ${(rawY / magnitude) * limited * radius}px))`;
  }
  joystick.addEventListener("pointerdown", event => {
    event.preventDefault();
    joystickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    updateJoystick(event);
  });
  joystick.addEventListener("pointermove", event => {
    if (event.pointerId === joystickPointer) updateJoystick(event);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(eventName => {
    joystick.addEventListener(eventName, resetJoystick);
  });

  document.getElementById("action").onclick = act;
  document.getElementById("skipDay").onclick = nextDay;
  document.getElementById("zoomIn").onclick = () => setCameraZoom(state.cameraZoom + 0.1);
  document.getElementById("zoomOut").onclick = () => setCameraZoom(state.cameraZoom - 0.1);
  document.getElementById("bag").onclick = showInventory;
  document.getElementById("shop").onclick = showShop;
  document.getElementById("shopFromSeeds").onclick = () => {
    document.getElementById("seedModal").classList.add("hidden");
    showShop();
  };
  document.getElementById("cropPreview").onclick = showInventory;
  document.getElementById("run").onclick = event => {
    state.sprinting = !state.sprinting;
    event.currentTarget.setAttribute("aria-pressed", String(state.sprinting));
    toast(state.sprinting ? "Бег включён 🏃" : "Обычная скорость");
  };
  document.getElementById("sell").onclick = () => sell(true);
  document.getElementById("sell2").onclick = () => sell(false);
  document.querySelectorAll("[data-close]").forEach(button => {
    button.onclick = () => button.closest(".modal").classList.add("hidden");
  });
  document.querySelectorAll(".modal").forEach(modal => {
    modal.addEventListener("click", event => {
      if (event.target === modal) modal.classList.add("hidden");
    });
  });

  const movementKeys = {
    w: "up", W: "up",
    s: "down", S: "down",
    a: "left", A: "left",
    d: "right", D: "right"
  };

  window.addEventListener("keydown", event => {
    const openModal = document.querySelector(".modal:not(.hidden)");
    if (openModal) {
      if (event.key === "Escape") openModal.classList.add("hidden");
      return;
    }
    if (movementKeys[event.key]) {
      state.keys[movementKeys[event.key]] = true;
      event.preventDefault();
    }
    if (event.key === "Shift") state.keys.sprint = true;
    if (event.key === "+" || event.key === "=") setCameraZoom(state.cameraZoom + 0.1);
    if (event.key === "-") setCameraZoom(state.cameraZoom - 0.1);
    if (event.key === " " || event.key === "Enter" || event.key.toLowerCase() === "e") {
      event.preventDefault();
      act();
    }
    if (event.key.toLowerCase() === "b") showInventory();
    if (event.key.toLowerCase() === "m") showShop();
  });
  window.addEventListener("keyup", event => {
    if (movementKeys[event.key]) state.keys[movementKeys[event.key]] = false;
    if (event.key === "Shift") state.keys.sprint = false;
  });
  window.addEventListener("blur", () => {
    state.keys = {};
    resetJoystick();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save();
  });
  window.addEventListener("beforeunload", save);

  load();
  for (const [x, y] of plotCells) {
    const key = plotKey(x, y);
    if (!state.plots[key]) state.plots[key] = { tilled: true, crop: null, growth: 0, watered: false };
  }
  updateUI();
  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(loop);
})();
