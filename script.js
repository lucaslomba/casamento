(() => {
  const root = document.documentElement;
  const stage = document.getElementById("stage");
  const card = document.getElementById("card");
  const openBtn = document.getElementById("openBtn");
  const flipBtn = document.getElementById("flipBtn");
  const flipLabel = document.getElementById("flipLabel");
  const replayBtn = document.getElementById("replayBtn");
  const calBtn = document.getElementById("calBtn");
  const toolbar = document.getElementById("toolbar");
  const toast = document.getElementById("toast");
  const petals = document.getElementById("petals");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const K = reducedMotion ? 0.35 : 1;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  let state = "closed";
  let flipped = false;
  let hasFlipped = false;
  let layout = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * K));
  const px = (n) => `${Math.round(n * 10) / 10}px`;

  /* ───────── Wax seal edge ───────── */
  (function buildSeal() {
    const path = document.querySelector(".seal__blob");
    const n = 22;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = 45 + Math.sin(i * 2.7) * 2.2 + Math.cos(i * 1.3) * 1.6;
      pts.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]);
    }
    let d = "";
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (i === 0) d += `M${p1[0].toFixed(2)} ${p1[1].toFixed(2)}`;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(2)} ${c1[1].toFixed(2)} ${c2[0].toFixed(2)} ${c2[1].toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
    }
    path.setAttribute("d", d + "Z");
  })();

  /* ───────── Responsive geometry ───────── */
  function computeLayout() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const portrait = vw / vh < 0.9;

    // On short landscape screens (phones sideways) the toolbar moves to the right edge.
    const sideToolbar = !portrait && vh < 500;
    const toolbarSpace = sideToolbar ? 0 : 92;
    const toolbarSide = sideToolbar ? 92 : 0;
    const margin = Math.max(12, Math.min(vw, vh) * 0.03);

    // Final (revealed) card — its layout size, so text renders crisp.
    const cardAspect = portrait ? 0.54 : 1.5;
    const availW = vw - toolbarSide - margin * 2;
    const availH = vh - toolbarSpace - margin * 2;
    const cardW = Math.min(availW, availH * cardAspect, portrait ? 560 : 1180);
    const cardH = cardW / cardAspect;

    // Envelope is always landscape, like the real one
    const envAspect = 1.45;
    const flapH = 0.56;
    const pocketV = 0.5;
    const envW = Math.min(vw * (portrait ? 0.86 : 0.62), vh * 0.5 * envAspect, 660);
    const envH = envW / envAspect;

    // Inside the envelope the card is always landscape (the printed 3:2 shape);
    // on portrait screens it grows into the tall layout when revealed.
    const envCardAspect = 1.5;
    const cardHEnv = cardW / envCardAspect;
    const innerW = Math.min(envW * 0.9, envH * 0.84 * envCardAspect);
    const innerH = innerW / envCardAspect;
    const scale = innerW / cardW;
    const inOffset = envH / 2 - innerH / 2 - envH * 0.035; // card centre relative to envelope centre

    // How far it must rise to clear the pocket's side flaps completely
    const cornerX = (envW - innerW) / 2 / envW;
    const pocketAtCorner = pocketV * 2 * cornerX * envH;
    const cardBottom = envH / 2 + inOffset + innerH / 2;
    const rise = cardBottom - pocketAtCorner + 8;

    // Centre the "pulled out" composition (card top → envelope bottom) on screen
    const cardTopRel = inOffset - innerH / 2 - rise;
    const envYPull = -((cardTopRel + envH / 2) / 2);

    const envYClosed = vh * 0.035;
    const seal = envW * (portrait ? 0.17 : 0.15);

    return {
      portrait,
      sideToolbar,
      vars: {
        "--card-x-reveal": px(-toolbarSide / 2),
        "--env-w": px(envW),
        "--env-h": px(envH),
        "--card-w": px(cardW),
        "--card-h": px(cardH),
        "--card-h-env": px(cardHEnv),
        "--card-s": scale.toFixed(4),
        "--flap-h": flapH,
        "--pocket-v": `${pocketV * 100}%`,
        "--seal": px(seal),
        "--env-y-closed": px(envYClosed),
        "--env-y-pull": px(envYPull),
        "--env-y-out": px(vh * 0.75),
        "--card-y-in": px(inOffset),
        "--card-y-pull": px(envYPull + inOffset - rise),
        "--card-y-reveal": px(-Math.max(0, toolbarSpace - margin) / 2),
        "--intro-y": px(envYClosed - envH / 2 - Math.max(18, vh * 0.04)),
        "--hint-y": px(envYClosed + envH / 2 + Math.max(18, vh * 0.035)),
      },
      smallLandscape: !portrait && cardW < 640 && vh < 520,
    };
  }

  function applyLayout() {
    const next = computeLayout();
    const modeChanged = layout && layout.portrait !== next.portrait;
    stage.classList.add("is-resizing");
    root.dataset.layout = next.portrait ? "portrait" : "landscape";
    root.classList.toggle("side-toolbar", next.sideToolbar);
    for (const [k, v] of Object.entries(next.vars)) root.style.setProperty(k, v);
    layout = next;
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove("is-resizing")));
    if (modeChanged) toast.classList.remove("is-visible");
  }

  let resizeRaf = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => applyLayout());
  });

  /* ───────── Sequence ───────── */
  async function openInvite(e) {
    if (state !== "closed") return;
    const viaKeyboard = !e || e.detail === 0;
    state = "opening";
    stage.dataset.state = state;
    if (navigator.vibrate) navigator.vibrate(12);

    stage.classList.add("is-open");
    await sleep(1050);
    stage.classList.add("is-pulled");
    await sleep(1100);
    stage.classList.add("is-revealed");
    spawnPetals();
    await sleep(800);

    state = "open";
    stage.dataset.state = state;
    card.tabIndex = 0;
    toolbar.classList.add("is-visible");
    if (!hasFlipped) flipBtn.classList.add("is-nudging");
    if (viaKeyboard) card.focus({ preventScroll: true });

    if (layout.smallLandscape && window.matchMedia("(pointer: coarse)").matches) {
      showToast("Dica: gire o celular para ler melhor 📱", 4000);
    } else if (!hasFlipped) {
      showToast("Toque no convite para virar ✨", 3200);
    }
  }

  async function closeInvite(e) {
    if (state !== "open") return;
    const viaKeyboard = !e || e.detail === 0;
    state = "closing";
    stage.dataset.state = state;
    toolbar.classList.remove("is-visible");
    toast.classList.remove("is-visible");
    resetTilt();
    card.tabIndex = -1;

    if (flipped) {
      setFlipped(false);
      await sleep(850);
    }
    stage.classList.remove("is-revealed");
    await sleep(1000);
    stage.classList.remove("is-pulled");
    await sleep(1000);
    stage.classList.remove("is-open");
    await sleep(1100);

    state = "closed";
    stage.dataset.state = state;
    if (viaKeyboard) openBtn.focus({ preventScroll: true });
  }

  function setFlipped(value) {
    flipped = value;
    card.classList.toggle("is-flipped", flipped);
    card.setAttribute("aria-pressed", String(flipped));
    flipLabel.textContent = flipped ? "Frente" : "Virar";
    card.classList.remove("is-flipping");
    void card.offsetWidth;
    card.classList.add("is-flipping");
  }

  function flip() {
    if (state !== "open") return;
    setFlipped(!flipped);
    if (!hasFlipped) {
      hasFlipped = true;
      flipBtn.classList.remove("is-nudging");
      toast.classList.remove("is-visible");
    }
  }

  card.addEventListener("animationend", (e) => {
    if (e.animationName === "lift") card.classList.remove("is-flipping");
  });

  /* ───────── Input ───────── */
  openBtn.addEventListener("click", openInvite);
  flipBtn.addEventListener("click", flip);
  replayBtn.addEventListener("click", closeInvite);

  let downX = 0, downY = 0, swiped = false;
  card.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
    swiped = false;
  });
  card.addEventListener("pointerup", (e) => {
    const dx = e.clientX - downX;
    const dy = e.clientY - downY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swiped = true;
      flip();
    }
  });
  card.addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    if (swiped) { swiped = false; return; }
    flip();
  });
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      if (e.target.closest("a")) return;
      e.preventDefault();
      flip();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeInvite();
    if ((e.key === "Enter" || e.key === " ") && state === "closed" && document.activeElement === document.body) {
      e.preventDefault();
      openInvite();
    }
  });

  // Subtle 3D tilt that follows the mouse (desktop only)
  function resetTilt() {
    card.style.setProperty("--tilt-x", "0deg");
    card.style.setProperty("--tilt-y", "0deg");
  }
  if (finePointer && !reducedMotion) {
    card.addEventListener("pointermove", (e) => {
      if (state !== "open") return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty("--tilt-x", `${(-y * 6).toFixed(2)}deg`);
      card.style.setProperty("--tilt-y", `${(x * 8).toFixed(2)}deg`);
    });
    card.addEventListener("pointerleave", resetTilt);
  }

  /* ───────── Calendar ───────── */
  const event = {
    title: "Casamento Gabrielle & Lucas",
    start: "20270417T190000Z", // 16h (Brasília)
    end: "20270418T030000Z",
    location: "Nazafest - Estrada Cuiaba, 300, Nazaré Paulista - SP, 12960-000",
    details: "Confirme sua presença e veja a lista de presentes: https://noivos.casar.com/lucas-e-gabrielle-2027-04-17",
  };
  const isApple = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent);
  if (isApple) {
    const esc = (s) => s.replace(/([,;\\])/g, "\\$1");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Gabrielle e Lucas//Convite//PT",
      "BEGIN:VEVENT",
      "UID:casamento-gabrielle-lucas-20270417@convite",
      "DTSTAMP:20261216T000000Z",
      `DTSTART:${event.start}`,
      `DTEND:${event.end}`,
      `SUMMARY:${esc(event.title)}`,
      `LOCATION:${esc(event.location)}`,
      `DESCRIPTION:${esc(event.details)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    calBtn.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
    calBtn.setAttribute("download", "casamento-gabrielle-e-lucas.ics");
    calBtn.removeAttribute("target");
  } else {
    const q = new URLSearchParams({
      action: "TEMPLATE",
      text: event.title,
      dates: `${event.start}/${event.end}`,
      location: event.location,
      details: event.details,
    });
    calBtn.href = `https://calendar.google.com/calendar/render?${q}`;
  }

  /* ───────── Toast ───────── */
  let toastTimer = 0;
  function showToast(msg, ms) {
    toast.textContent = msg;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), ms);
  }

  /* ───────── Petals ───────── */
  const leafSVG = (color) =>
    `<svg viewBox="0 0 20 12"><path d="M0 6 C 5 -1, 14 -1, 20 6 C 14 13, 5 13, 0 6Z" fill="${color}"/></svg>`;
  const blossomSVG =
    '<svg viewBox="0 0 20 20"><g fill="#fffdf6"><circle cx="10" cy="5" r="4"/><circle cx="15" cy="10" r="4"/><circle cx="10" cy="15" r="4"/><circle cx="5" cy="10" r="4"/></g><circle cx="10" cy="10" r="2.6" fill="#e9d9a6"/></svg>';

  function spawnPetals() {
    if (reducedMotion) return;
    const count = window.innerWidth < 600 ? 14 : 24;
    const colors = ["#6f7d5e", "#8a9a72", "#5b6b4b", "#a3b08a"];
    for (let i = 0; i < count; i++) {
      const el = document.createElement("span");
      el.className = "petal";
      const isBlossom = Math.random() < 0.4;
      const size = isBlossom ? 8 + Math.random() * 8 : 12 + Math.random() * 12;
      el.style.left = `${Math.random() * 100}%`;
      el.style.width = `${size}px`;
      el.style.height = `${isBlossom ? size : size * 0.6}px`;
      el.style.setProperty("--dur", `${6 + Math.random() * 5}s`);
      el.style.setProperty("--delay", `${Math.random() * 2.5}s`);
      el.style.setProperty("--drift", `${(Math.random() - 0.5) * 160}px`);
      el.style.setProperty("--spin", `${(Math.random() - 0.5) * 720}deg`);
      el.style.setProperty("--alpha", (0.55 + Math.random() * 0.4).toFixed(2));
      el.innerHTML = isBlossom ? blossomSVG : leafSVG(colors[i % colors.length]);
      el.addEventListener("animationend", (e) => { if (e.animationName === "fall") el.remove(); });
      petals.appendChild(el);
    }
  }

  /* ───────── Boot ───────── */
  applyLayout();
  const imgs = [...document.images].filter((img) => !img.complete);
  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
  Promise.race([
    Promise.all([fontsReady, ...imgs.map((img) => img.decode().catch(() => {}))]),
    new Promise((r) => setTimeout(r, 2500)),
  ]).then(() => {
    requestAnimationFrame(() => stage.classList.add("is-ready"));
  });
})();
