(() => {
  const flacData = window.FLAC_LIST_DATA || [];
  const totalRealAlbums = flacData.reduce((acc, c) => acc + (c.albums?.length || 0), 0);

  const els = {
    cats: document.getElementById("flacCats"),
    list: document.getElementById("flacList"),
    desc: document.getElementById("flacSectionDesc"),
    emptyState: document.getElementById("emptyState"),
    emptyResetBtn: document.getElementById("emptyResetBtn"),
    searchInput: document.getElementById("searchInput"),
    clearSearch: document.getElementById("clearSearch"),
    viewBtns: Array.from(document.querySelectorAll("[data-flac-view]")),
    scrollProgress: document.getElementById("scrollProgress"),
    scrollNotesLayer: document.getElementById("scrollNotesLayer"),
    heroVinylCover: document.getElementById("heroVinylCover"),
    heroMiniCovers: document.getElementById("heroMiniCovers"),
    statCollections: document.getElementById("statCollections"),
    statAlbums: document.getElementById("statAlbums"),
    statCategories: document.getElementById("statCategories"),
    randomColBtn: document.getElementById("randomColBtn"),
    soundToggle: document.getElementById("soundToggle"),
    dockVinyl: document.getElementById("dockVinyl"),
    dockCover: document.getElementById("dockCover"),
    dockKicker: document.getElementById("dockKicker"),
    dockTitle: document.getElementById("dockTitle"),
    dockMeta: document.getElementById("dockMeta"),
    dockEqBars: Array.from(document.querySelectorAll("#dockEq span")),
    dockOpenBtn: document.getElementById("dockOpenBtn"),
    lightbox: document.getElementById("flacLightbox"),
    lbImg: document.getElementById("lbImg"),
    lbCat: document.getElementById("lbCat"),
    lbTitle: document.getElementById("lbTitle"),
    lbSub: document.getElementById("lbSub"),
    lbCounter: document.getElementById("lbCounter"),
    lbPrev: document.getElementById("lbPrev"),
    lbNext: document.getElementById("lbNext"),
    lbAlbumsTitle: document.getElementById("lbAlbumsTitle"),
    lbAlbumsList: document.getElementById("lbAlbumsList"),
  };

  let state = {
    query: "",
    category: "ALL",
    view: "list",
    visible: flacData,
    activeIndex: 0,
    lbIndex: 0,
    soundEnabled: false,
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hexToRgb(hex) {
    const clean = (hex || "#d4af37").replace("#", "");
    const n = parseInt(clean, 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }

  function setAccent(hex) {
    document.documentElement.style.setProperty("--accent", hex);
    document.documentElement.style.setProperty("--accent-rgb", hexToRgb(hex));
  }

  // --- Subtle Web Audio API chimes on scroll ---
  let audioCtx = null;
  let lastChimeTime = 0;
  const CHORDS = [
    [261.63, 329.63, 392.0, 493.88],
    [293.66, 349.23, 440.0, 523.25],
    [220.0, 261.63, 329.63, 392.0],
    [349.23, 440.0, 523.25, 659.25],
  ];

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playNote(freq = 440, duration = 0.45, volume = 0.036) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  function playScrollChime(idx = 0) {
    if (!state.soundEnabled) return;
    const now = performance.now();
    if (now - lastChimeTime < 420) return;
    lastChimeTime = now;
    const chord = CHORDS[idx % CHORDS.length];
    playNote(chord[Math.floor(Math.random() * chord.length)], 0.45, 0.028);
  }

  const TOTAL_COLLECTIONS_COMBINED = flacData.length + 11; // 85 (2 Música en FLAC) + 11 (Colecciones 1) = 96

  // --- Hero Setup ---
  function initHero() {
    const cats = new Set(flacData.map((c) => c.category));
    els.statCollections.textContent = TOTAL_COLLECTIONS_COMBINED;
    els.statAlbums.textContent = totalRealAlbums.toLocaleString("es-MX");
    els.statCategories.textContent = cats.size;

    const first = flacData[0];
    if (first) {
      els.dockCover.src = first.image;
      els.dockKicker.textContent = `01 · ${first.category}`;
      els.dockTitle.textContent = first.title;
      els.dockMeta.textContent = `${(first.albums || []).length} álbumes en FLAC`;
      setAccent("#d4af6a");
    }
  }

  // --- Sticky Category Bar ---
  function renderCategories() {
    const counts = { ALL: flacData.length };
    flacData.forEach((it) => {
      counts[it.category] = (counts[it.category] || 0) + 1;
    });
    const order = ["ALL", "Grupero & Norteño", "Balada & Romántica", "Inglés & Retro", "Tropical & Banda", "Rock & Pop"];
    els.cats.innerHTML = "";
    order.forEach((cat) => {
      if (!counts[cat]) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chapter-chip" + (state.category === cat ? " is-active" : "");
      btn.innerHTML = `
        <span class="chapter-chip__dot"></span>
        <span>${cat === "ALL" ? "Todas" : cat}</span>
        <span class="chapter-chip__count">${counts[cat]}</span>
      `;
      btn.addEventListener("click", () => {
        state.category = cat;
        renderCategories();
        renderList();
        const sec = document.getElementById("colecciones-flac");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      els.cats.appendChild(btn);
    });
  }

  // --- Observe active collection row while scrolling to update dock & ambient glow ---
  const rowObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const idx = Number(entry.target.dataset.visibleIdx);
        const it = state.visible[idx];
        if (!it || state.activeIndex === idx) return;
        state.activeIndex = idx;
        els.dockCover.src = it.image;
        els.dockKicker.textContent = `${String(it.index).padStart(2, "0")} · ${it.category}`;
        els.dockTitle.textContent = it.title;
        els.dockMeta.textContent = `${(it.albums || []).length} álbumes en FLAC`;
        playScrollChime(idx);
      });
    },
    { rootMargin: "-35% 0px -50% 0px", threshold: 0.01 }
  );

  // --- Render +85 FLAC Collections ---
  function renderList() {
    const q = state.query.trim().toLowerCase();
    const filtered = flacData.filter((it) => {
      if (state.category !== "ALL" && it.category !== state.category) return false;
      if (!q) return true;
      const inAlbums = (it.albums || []).some((a) => a.toLowerCase().includes(q));
      return (
        inAlbums ||
        it.title.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        it.countLabel.toLowerCase().includes(q) ||
        "flac".includes(q)
      );
    });

    state.visible = filtered;
    state.activeIndex = 0;
    els.list.classList.toggle("is-grid", state.view === "grid");
    els.list.innerHTML = "";
    rowObserver.disconnect();

    if (els.desc) {
      els.desc.textContent = q || state.category !== "ALL"
        ? `Mostrando ${filtered.length} colecciones de la vista FLAC (de ${TOTAL_COLLECTIONS_COMBINED} colecciones totales).`
        : `${TOTAL_COLLECTIONS_COMBINED} colecciones totales (85 de 2 Música en FLAC + 11 de Colecciones 1) con ${totalRealAlbums.toLocaleString("es-MX")} álbumes listados. Haz clic en “Ver álbumes” para desplegar la lista o en la imagen para ampliarla.`;
    }

    filtered.forEach((it, idx) => {
      const albums = it.albums || [];
      const row = document.createElement("article");
      row.className = "flac-row";
      row.dataset.visibleIdx = String(idx);
      row.style.setProperty("--row-accent", it.accent);

      const albumsMarkup = albums.length
        ? `<ol class="flac-album-ol">${albums.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ol>`
        : `<p style="margin:0;color:var(--text-dim);font-size:0.84rem;">Lista de álbumes por actualizar.</p>`;

      row.innerHTML = `
        <div class="flac-row__num">${String(it.index).padStart(2, "0")}</div>
        <div class="flac-row__info">
          <h3 class="flac-row__title">${escapeHtml(it.title)}</h3>
          <div class="flac-row__tags">
            <span class="flac-tag flac-tag--fmt">FLAC</span>
            <span class="flac-tag">${albums.length ? `${albums.length} álbumes` : escapeHtml(it.countLabel)}</span>
            <span class="flac-tag">${escapeHtml(it.category)}</span>
            <span class="flac-tag flac-tag--pending">Enlace pendiente</span>
          </div>
          <div class="flac-row__actions">
            <button type="button" class="flac-expand-btn" aria-expanded="false">
              <span>Ver álbumes (${albums.length})</span>
            </button>
          </div>
        </div>
        <div class="flac-row__media" role="button" tabindex="0" aria-label="Ampliar imagen de ${escapeHtml(it.title)}">
          <img src="${it.image}" alt="${escapeHtml(it.title)}" loading="lazy" decoding="async" />
        </div>
        <div class="flac-row__albums" hidden>
          ${albumsMarkup}
        </div>
      `;

      const expandBtn = row.querySelector(".flac-expand-btn");
      const albumsBox = row.querySelector(".flac-row__albums");
      expandBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = !albumsBox.hidden;
        albumsBox.hidden = isOpen;
        expandBtn.setAttribute("aria-expanded", String(!isOpen));
        expandBtn.querySelector("span").textContent = isOpen
          ? `Ver álbumes (${albums.length})`
          : `Ocultar álbumes (${albums.length})`;
      });

      const media = row.querySelector(".flac-row__media");
      const open = () => openLightbox(idx);
      media.addEventListener("click", open);
      media.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });

      els.list.appendChild(row);
      rowObserver.observe(row);
    });

    els.emptyState.hidden = filtered.length > 0;
  }

  // --- Lightbox ---
  function openLightbox(idx) {
    const list = state.visible;
    if (!list.length) return;
    state.lbIndex = ((idx % list.length) + list.length) % list.length;
    const it = list[state.lbIndex];
    els.lbImg.src = it.image;
    els.lbImg.alt = it.title;
    els.lbCat.textContent = it.category;
    els.lbTitle.textContent = `${String(it.index).padStart(2, "0")}. ${it.title}`;
    els.lbSub.textContent = `${(it.albums || []).length} álbumes en formato FLAC`;
    els.lbCounter.textContent = `${state.lbIndex + 1} / ${list.length}`;
    els.lbAlbumsTitle.textContent = `Álbumes en esta colección (${(it.albums || []).length})`;
    const albs = it.albums || [];
    els.lbAlbumsList.innerHTML = albs.length
      ? albs.map((a) => `<li>${escapeHtml(a)}</li>`).join("")
      : `<li>Lista de álbumes por actualizar.</li>`;
    els.lightbox.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    els.lightbox.hidden = true;
    document.body.style.overflow = "";
  }

  els.lightbox.querySelectorAll("[data-close-lb]").forEach((el) => {
    el.addEventListener("click", closeLightbox);
  });
  els.lbPrev.addEventListener("click", () => openLightbox(state.lbIndex - 1));
  els.lbNext.addEventListener("click", () => openLightbox(state.lbIndex + 1));
  document.addEventListener("keydown", (e) => {
    if (els.lightbox.hidden) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") openLightbox(state.lbIndex - 1);
    if (e.key === "ArrowRight") openLightbox(state.lbIndex + 1);
  });

  // --- Scroll-Reactive Effects (Vinyl spin, Equalizer, Floating Music Notes) ---
  let lastScrollY = window.scrollY;
  let vinylAngle = 0;
  let noteCooldown = 0;
  let eqResetTimer = null;
  const NOTE_GLYPHS = ["♪", "♫", "♬", "♩"];

  function spawnScrollNote() {
    const note = document.createElement("span");
    note.className = "scroll-note";
    note.textContent = NOTE_GLYPHS[Math.floor(Math.random() * NOTE_GLYPHS.length)];
    note.style.left = `${10 + Math.random() * 80}vw`;
    note.style.top = `${25 + Math.random() * 55}vh`;
    note.style.setProperty("--dx", `${(Math.random() - 0.5) * 90}px`);
    note.style.setProperty("--dy", `${-70 - Math.random() * 90}px`);
    note.style.fontSize = `${14 + Math.random() * 14}px`;
    els.scrollNotesLayer.appendChild(note);
    setTimeout(() => note.remove(), 1500);
  }

  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, (y / docHeight) * 100)) : 0;
    els.scrollProgress.style.width = `${pct}%`;

    const delta = Math.abs(y - lastScrollY);
    lastScrollY = y;

    vinylAngle += Math.max(0, Math.min(delta * 0.04, 1.5));
    els.dockVinyl.style.transform = `rotate(${vinylAngle}deg)`;

    const intensity = Math.min(1, delta / 55);
    els.dockEqBars.forEach((bar) => {
      bar.style.height = `${16 + Math.round((0.2 + Math.random() * 0.8) * intensity * 72)}%`;
    });

    const now = performance.now();
    if (delta > 38 && now - noteCooldown > 520) {
      noteCooldown = now;
      spawnScrollNote();
    }

    clearTimeout(eqResetTimer);
    eqResetTimer = setTimeout(() => {
      els.dockEqBars.forEach((bar, i) => {
        bar.style.height = `${18 + (i % 3) * 8}%`;
      });
    }, 180);
  }, { passive: true });

  // --- Controls ---
  els.searchInput.addEventListener("input", (e) => {
    state.query = e.target.value;
    els.clearSearch.hidden = !state.query;
    renderList();
  });

  els.clearSearch.addEventListener("click", () => {
    state.query = "";
    els.searchInput.value = "";
    els.clearSearch.hidden = true;
    renderList();
    els.searchInput.focus();
  });

  els.emptyResetBtn.addEventListener("click", () => {
    state.query = "";
    state.category = "ALL";
    els.searchInput.value = "";
    els.clearSearch.hidden = true;
    renderCategories();
    renderList();
  });

  els.viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.flacView;
      els.viewBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
      renderList();
    });
  });

  if (els.randomColBtn) {
    els.randomColBtn.addEventListener("click", () => {
      if (!state.visible.length) return;
      openLightbox(Math.floor(Math.random() * state.visible.length));
    });
  }

  els.dockOpenBtn.addEventListener("click", () => {
    openLightbox(state.activeIndex);
  });

  els.soundToggle.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    els.soundToggle.setAttribute("aria-pressed", String(state.soundEnabled));
    if (state.soundEnabled) {
      ensureAudio();
      playNote(523.25, 0.35, 0.04);
      setTimeout(() => playNote(659.25, 0.45, 0.04), 90);
    }
  });

  // --- Boot ---
  initHero();
  renderCategories();
  renderList();

  // Ultra-smooth slow-motion rotation for hero vinyl (180s = 2 deg/sec, immune to prefers-reduced-motion bugs)
  const heroVinylEl = document.getElementById("heroVinyl");
  if (heroVinylEl) {
    let heroAngle = 0;
    let lastTs = performance.now();
    const DEG_PER_SEC = 2.5; // ~144s per full revolution (calm slow-motion)
    function tickHeroVinyl(ts) {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      heroAngle = (heroAngle + DEG_PER_SEC * dt) % 360;
      heroVinylEl.style.transform = `rotate(${heroAngle.toFixed(3)}deg)`;
      requestAnimationFrame(tickHeroVinyl);
    }
    requestAnimationFrame(tickHeroVinyl);
  }
})();
