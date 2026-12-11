/* Associação dos Agricultores do Estado do Maranhão — interações do site */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WHATS = "559884034772";

  /* ---------- Anos de história (calculado pela data de fundação) ---------- */
  const founded = new Date(1996, 10, 10);
  const now = new Date();
  let years = now.getFullYear() - founded.getFullYear();
  if (now < new Date(now.getFullYear(), founded.getMonth(), founded.getDate())) years--;
  $$("[data-years]").forEach(el => (el.textContent = years));
  const yEl = $("#year"); if (yEl) yEl.textContent = now.getFullYear();

  /* ---------- Cabeçalho, barra de crescimento e índice ---------- */
  const header = $(".header");
  const bar = $(".growbar span");
  const onScroll = () => {
    const y = scrollY;
    header.classList.toggle("is-solid", y > 40 || document.body.classList.contains("page-inner"));
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty("--progress", max > 0 ? (y / max).toFixed(4) : 0);
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const seedLinks = $$(".seeds a, .nav a:not(.btn)");
  const spy = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const id = "#" + e.target.id;
      seedLinks.forEach(a => a.classList.toggle("is-current", a.getAttribute("href") === id));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  $$("main section[id]").forEach(s => spy.observe(s));

  /* ---------- Voltar ao topo (logo e rodapé) ---------- */
  $$("[data-top]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    history.replaceState(null, "", location.pathname + location.search);
  }));

  /* ---------- Apoie: vai direto aos dados da conta ---------- */
  const bank = $("#doar");
  // As fotos carregam durante a rolagem e empurram o cartão para baixo:
  // recalcula o destino enquanto a página cresce, até ela estabilizar.
  const bankTop = () => {
    const head = $("#topo").offsetHeight;
    const dock = $(".dock");
    const foot = dock && getComputedStyle(dock).display !== "none" ? dock.offsetHeight : 0;
    const room = innerHeight - head - foot;
    const r = bank.getBoundingClientRect();
    const gap = r.height < room ? (room - r.height) / 2 : 12;
    return Math.max(0, r.top + scrollY - head - gap);
  };
  let stopFollow = () => {};
  const goBank = smooth => {
    if (!bank) return;
    stopFollow();
    bank.classList.add("is-in");
    const behavior = smooth && !reduce ? "smooth" : "auto";
    const go = () => scrollTo({ top: bankTop(), behavior });
    go();
    const ro = new ResizeObserver(go);
    ro.observe(document.body);
    let timer;
    const userMoved = () => stopFollow();
    stopFollow = () => {
      ro.disconnect(); clearTimeout(timer);
      removeEventListener("wheel", userMoved); removeEventListener("touchstart", userMoved); removeEventListener("keydown", userMoved);
      stopFollow = () => {};
    };
    addEventListener("wheel", userMoved, { passive: true });
    addEventListener("touchstart", userMoved, { passive: true });
    addEventListener("keydown", userMoved);
    timer = setTimeout(() => { stopFollow(); if (Math.abs(bankTop() - scrollY) > 4) go(); }, 3000);
    bank.classList.remove("is-flash");
    void bank.offsetWidth;
    bank.classList.add("is-flash");
    bank.focus({ preventScroll: true });
  };
  $$('a[href="#doar"]').forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    setTimeout(() => goBank(true), 0); // depois do menu mobile fechar
  }));

  /* ---------- Menu mobile ---------- */
  const toggle = $(".nav-toggle");
  const nav = $("#menu");
  if (toggle) {
    const setMenu = open => {
      toggle.setAttribute("aria-expanded", open);
      toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
      nav.classList.toggle("is-open", open);
      document.body.style.overflow = open ? "hidden" : "";
    };
    toggle.addEventListener("click", () => setMenu(toggle.getAttribute("aria-expanded") !== "true"));
    $$("a", nav).forEach(a => a.addEventListener("click", () => setMenu(false)));
    addEventListener("keydown", e => e.key === "Escape" && setMenu(false));
  }

  /* ---------- Animação "brotar" ---------- */
  const grow = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      grow.unobserve(e.target);
    });
  }, { threshold: 0, rootMargin: "0px 0px -30px 0px" });
  // escalonamento automático entre irmãos
  $$(".grow").forEach(el => {
    const sibs = [...el.parentElement.children].filter(c => c.classList.contains("grow"));
    el.style.setProperty("--d", (Math.min(sibs.indexOf(el), 6) * 0.08) + "s");
    grow.observe(el);
  });
  // números + anéis
  const counter = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      counter.unobserve(e.target);
      const stat = e.target.closest(".stat");
      stat && stat.classList.add("is-in");
      const end = +e.target.dataset.count, suf = e.target.dataset.suffix || "";
      if (reduce) return;
      const t0 = performance.now(), dur = 1600;
      const tick = t => {
        const p = Math.min((t - t0) / dur, 1);
        e.target.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0, rootMargin: "0px 0px -60px 0px" });
  $$("[data-count]").forEach(el => counter.observe(el));

  /* ---------- Fotos inteiras: fundo desfocado da própria foto ---------- */
  $$(".fit img").forEach(img => img.parentElement.style.setProperty("--src", `url("${img.src}")`));

  /* ---------- Colagem do hero com profundidade ---------- */
  const collage = $("[data-parallax]");
  if (collage && !reduce && matchMedia("(pointer:fine)").matches) {
    const items = $$("[data-depth]", collage);
    let raf;
    $(".hero").addEventListener("pointermove", e => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
        items.forEach(it => {
          const d = +it.dataset.depth;
          it.style.transform = `translate(${-x * d}px, ${-y * d}px)`;
        });
      });
    });
  }

  /* ---------- Cartões com inclinação 3D ---------- */
  if (!reduce && matchMedia("(pointer:fine)").matches) {
    $$("[data-tilt]").forEach(card => {
      card.addEventListener("pointermove", e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-6px)`;
      });
      card.addEventListener("pointerleave", () => (card.style.transform = ""));
    });
    // brilho que segue o mouse nos botões
    $$(".btn").forEach(b => b.addEventListener("pointermove", e => {
      const r = b.getBoundingClientRect();
      b.style.setProperty("--mx", e.clientX - r.left + "px");
      b.style.setProperty("--my", e.clientY - r.top + "px");
    }));
  }

  /* ---------- Galeria ---------- */
  const caps = {
    producao: "Produção e entregas dos associados",
    reunioes: "Assembleia ao ar livre",
    sede: "Diretoria em frente à sede"
  };
  const specific = {
    "producao-e-entregas-01": "Mesa com a produção: melancia, banana, couve e macaxeira",
    "producao-e-entregas-07": "Grupo junto ao caminhão de entrega",
    "producao-e-entregas-08": "Sacolas prontas para a entrega",
    "producao-e-entregas-11": "Caminhão carregado para a entrega",
    "producao-e-entregas-13": "Sacolas de hortaliças no caminhão",
    "producao-e-entregas-14": "Abóbora, banana, laranja e hortaliças",
    "producao-e-entregas-15": "Melancia, abóbora e maxixe",
    "producao-e-entregas-17": "Colheita de banana",
    "producao-e-entregas-20": "Sacolas montadas para distribuição",
    "producao-e-entregas-21": "Dia de entrega",
    "producao-e-entregas-24": "Quiabo, couve e alface em caixas",
    "reunioes-ao-ar-livre-02": "Assembleia ao ar livre",
    "reunioes-ao-ar-livre-09": "Assembleia ao ar livre"
  };
  // tamanho real de cada miniatura: reserva o espaço antes da foto carregar
  const dims = {"producao-e-entregas-01":[420,560],"producao-e-entregas-02":[420,560],"producao-e-entregas-03":[420,560],"producao-e-entregas-04":[420,560],"producao-e-entregas-05":[420,560],"producao-e-entregas-06":[420,560],"producao-e-entregas-07":[560,420],"producao-e-entregas-08":[560,498],"producao-e-entregas-09":[420,560],"producao-e-entregas-10":[420,560],"producao-e-entregas-11":[420,560],"producao-e-entregas-12":[420,560],"producao-e-entregas-13":[420,560],"producao-e-entregas-14":[420,560],"producao-e-entregas-15":[420,560],"producao-e-entregas-16":[420,560],"producao-e-entregas-17":[420,560],"producao-e-entregas-18":[420,560],"producao-e-entregas-19":[420,560],"producao-e-entregas-20":[420,560],"producao-e-entregas-21":[420,560],"producao-e-entregas-22":[420,560],"producao-e-entregas-23":[420,560],"producao-e-entregas-24":[420,560],"producao-e-entregas-25":[420,560],"producao-e-entregas-26":[560,469],"reunioes-ao-ar-livre-01":[420,560],"reunioes-ao-ar-livre-02":[560,420],"reunioes-ao-ar-livre-03":[420,560],"reunioes-ao-ar-livre-04":[420,560],"reunioes-ao-ar-livre-05":[560,420],"reunioes-ao-ar-livre-06":[420,560],"reunioes-ao-ar-livre-07":[420,560],"reunioes-ao-ar-livre-08":[420,560],"reunioes-ao-ar-livre-09":[560,420],"sede-e-diretoria-01":[560,420],"sede-e-diretoria-02":[420,560],"sede-e-diretoria-03":[420,560]};
  const photos = [];
  const add = (prefix, n, cat) => { for (let i = 1; i <= n; i++) { const id = `${prefix}-${String(i).padStart(2, "0")}`; photos.push({ id, cat, cap: specific[id] || caps[cat] }); } };
  add("producao-e-entregas", 26, "producao");
  add("reunioes-ao-ar-livre", 9, "reunioes");
  add("sede-e-diretoria", 3, "sede");
  // remove fotos quase idênticas (02 repete a 01; sede 03 repete a 02)
  const skip = new Set(["producao-e-entregas-02", "sede-e-diretoria-03"]);
  let list = photos.filter(p => !skip.has(p.id)).map(p => ({ ...p, type: "image", caption: p.cap, src: `assets/img/galeria/${p.id}.webp`, thumb: `assets/img/thumbs/${p.id}.webp` }));

  const grid = $("#gallery-grid"), more = $("#gallery-more");
  if (grid) {
  let filter = "all", shown = 12, current = [];
  const render = () => {
    current = list.filter(p => filter === "all" || p.cat === filter);
    grid.replaceChildren(...current.slice(0, shown).map((p, i) => {
      const button = document.createElement("button");
      button.className = "gallery__item";
      button.dataset.i = i;
      button.dataset.caption = p.caption;
      button.style.animationDelay = `${(i % 12) * 0.04}s`;
      button.setAttribute("aria-label", `Ampliar: ${p.caption || (p.type === "video" ? "vídeo" : "foto")}`);
      const unavailable = () => {
        button.querySelector(".gallery__play")?.remove();
        button.querySelector("img, video")?.remove();
        const fallback = document.createElement("span"); fallback.className = "gallery__unavailable"; fallback.textContent = "Mídia indisponível";
        button.append(fallback);
      };
      if (p.type === "video") {
        const video = document.createElement("video"); video.src = p.src; video.preload = "metadata"; video.muted = true; video.playsInline = true;
        video.addEventListener("error", unavailable, { once: true });
        button.append(video);
        const play = document.createElement("span"); play.className = "gallery__play"; play.textContent = "▶"; button.append(play);
      } else {
        const img = document.createElement("img"); img.src = p.thumb || p.src; img.alt = p.caption; img.loading = "lazy";
        img.addEventListener("error", () => {
          if (img.src !== new URL(p.src, location.href).href) img.src = p.src;
          else unavailable();
        });
        if (dims[p.id]) { img.width = dims[p.id][0]; img.height = dims[p.id][1]; }
        button.append(img);
      }
      return button;
    }));
    more.hidden = shown >= current.length;
  };
  $$(".filter").forEach(b => b.addEventListener("click", () => {
    $$(".filter").forEach(x => { x.classList.remove("is-active"); x.setAttribute("aria-pressed", "false"); });
    b.classList.add("is-active"); b.setAttribute("aria-pressed", "true");
    filter = b.dataset.filter; shown = 12; render();
  }));
  more.addEventListener("click", () => { shown += 12; render(); });
  render();

  /* ---------- Lightbox ---------- */
  const lb = $("#lightbox"), lbImg = $("img", lb), lbVideo = $("video", lb), lbError = $(".lightbox__error", lb), lbCap = $("figcaption", lb);
  const mediaError = () => { lbImg.hidden = true; lbVideo.hidden = true; lbError.hidden = false; };
  lbImg.addEventListener("error", mediaError);
  lbVideo.addEventListener("error", mediaError);
  let idx = 0, lastFocus;
  const show = i => {
    idx = (i + current.length) % current.length;
    const p = current[idx];
    lbVideo.pause(); lbVideo.removeAttribute("src"); lbError.hidden = true;
    lbImg.hidden = p.type === "video"; lbVideo.hidden = p.type !== "video";
    if (p.type === "video") { lbVideo.src = p.src; lbVideo.load(); }
    else { lbImg.src = p.src; lbImg.alt = p.caption; }
    lbCap.textContent = `${p.caption} · ${idx + 1}/${current.length}`;
  };
  const open = i => { lastFocus = document.activeElement; show(i); lb.hidden = false; document.body.style.overflow = "hidden"; $(".lightbox__close").focus(); };
  const close = () => { lb.hidden = true; lbVideo.pause(); document.body.style.overflow = ""; lastFocus && lastFocus.focus(); };
  grid.addEventListener("click", e => { const b = e.target.closest(".gallery__item"); if (b) open(+b.dataset.i); });
  $(".lightbox__close").addEventListener("click", close);
  $(".lightbox__prev").addEventListener("click", () => show(idx - 1));
  $(".lightbox__next").addEventListener("click", () => show(idx + 1));
  lb.addEventListener("click", e => e.target === lb && close());
  addEventListener("keydown", e => {
    if (lb.hidden) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft") show(idx - 1);
    if (e.key === "ArrowRight") show(idx + 1);
  });
  let sx = 0;
  lb.addEventListener("touchstart", e => (sx = e.touches[0].clientX), { passive: true });
  lb.addEventListener("touchend", e => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); });

  fetch("/api/gallery", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(items => {
    if (Array.isArray(items)) { list = items; shown = 12; render(); }
  }).catch(() => {});

  }

  /* ---------- Copiar ---------- */
  const toast = $("#toast");
  const say = msg => { toast.textContent = msg; toast.classList.add("is-on"); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove("is-on"), 2200); };
  $$("[data-copy]").forEach(b => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); say(b.dataset.copyMsg || "Copiado!"); }
    catch { say("Não foi possível copiar"); }
  }));

  /* ---------- Formulário → WhatsApp ---------- */
  const form = $("#contact-form");
  if (form) form.addEventListener("submit", e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const err = $(".form__err", form);
    if (!f.nome.trim() || !f.msg.trim()) { err.hidden = false; return; }
    err.hidden = true;
    const txt = `Olá! Sou ${f.nome.trim()}${f.org.trim() ? " (" + f.org.trim() + ")" : ""}.\nAssunto: ${f.assunto}\n\n${f.msg.trim()}`;
    window.open(`https://wa.me/${WHATS}?text=${encodeURIComponent(txt)}`, "_blank", "noopener");
  });

  /* ---------- Consentimento de cookies (LGPD) ---------- */
  const KEY = "aaem-consent"; // "all" | "essential"
  const getConsent = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const setConsent = v => { try { localStorage.setItem(KEY, v); } catch {} };

  const mapBox = $("#map");
  const loadMap = () => {
    if (!mapBox || $("iframe", mapBox)) return;
    const f = document.createElement("iframe");
    f.title = "Mapa da sede da associação na Matinha, São Luís";
    f.loading = "lazy";
    f.referrerPolicy = "no-referrer-when-downgrade";
    f.src = mapBox.dataset.src;
    mapBox.replaceChildren(f);
  };
  const mapBtn = $("#map-load");
  if (mapBtn) mapBtn.addEventListener("click", loadMap);

  const cookie = $("#cookie");
  if (cookie) {
    const consent = getConsent();
    if (consent === "all") loadMap();
    if (!consent) setTimeout(() => (cookie.hidden = false), 1200);
    $$("[data-consent]", cookie).forEach(btn => btn.addEventListener("click", () => {
      const v = btn.dataset.consent;
      setConsent(v);
      cookie.hidden = true;
      if (v === "all") loadMap();
      say(v === "all" ? "Preferências salvas: todos os cookies aceitos" : "Preferências salvas: apenas essenciais");
    }));
    $$("[data-cookie-open]").forEach(btn => btn.addEventListener("click", () => { cookie.hidden = false; $("[data-consent]", cookie).focus(); }));
  }
})();
