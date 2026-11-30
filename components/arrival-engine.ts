import type { AfterStep, ArrivalActions, ArrivalData, Person, WallPost } from "@/lib/arrival";
import { openBeauty } from "@/components/beauty";

/*
 * The arrival page, ported from the In Circle Arrival prototype. One ring stays centred:
 * the Circle mark is held to enter, blooms into the seats of the room, and every later
 * moment happens around it. The DOM inside `root` belongs to this engine, not to React.
 */

const LONDON = "Europe/London";

function esc(value: unknown) {
  return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function londonParts(iso: string, zone = LONDON) {
  const parts: Record<string, string> = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true })
    .formatToParts(new Date(iso)).forEach(part => { parts[part.type] = part.value; });
  const time = parts.hour + (parts.minute !== "00" ? ":" + parts.minute : "") + (parts.dayPeriod ?? "").toLowerCase().replace(/\s|\./g, "");
  return { weekday: parts.weekday, date: `${parts.weekday} ${parts.day} ${parts.month}`, dayMonth: `${parts.day} ${parts.month}`, time };
}

/** The hour of the Circle, like "7-8 pm", in UK time unless another zone is given. */
function hourRange(iso: string, zone = LONDON) {
  const part = (date: Date) => {
    const parts: Record<string, string> = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true })
      .formatToParts(date).forEach(p => { parts[p.type] = p.value; });
    return { time: parts.hour + (parts.minute !== "00" ? ":" + parts.minute : ""), period: (parts.dayPeriod ?? "").toLowerCase().replace(/\s|\./g, "") };
  };
  const from = part(new Date(iso)), to = part(new Date(Date.parse(iso) + 60 * 60 * 1000));
  return from.period === to.period ? `${from.time}-${to.time} ${to.period}` : `${from.time} ${from.period}-${to.time} ${to.period}`;
}

/** The time zone of the guest's device, or UK time when it can't tell. */
function deviceZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || LONDON; } catch { return LONDON; }
}

/** A short name for a time zone: "UK time", "ET" or "PT" in the US, else like "CEST" or "GMT+9". */
function zoneLabel(zone: string, iso: string) {
  if (zone === LONDON) return "UK time";
  const name = (locale: string, style: "short" | "shortGeneric") => {
    try {
      return new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: style }).formatToParts(new Date(iso)).find(p => p.type === "timeZoneName")?.value ?? "";
    } catch { return ""; }
  };
  const generic = name("en-US", "shortGeneric");
  return generic.length <= 3 ? generic : name("en-GB", "short");
}

/** The guest's own time beside UK time, when it differs. */
function localTime(iso: string, ukWeekday: string, range = false) {
  try {
    const start = new Date(iso);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const key = (zone: string) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", hour: "2-digit", minute: "2-digit" }).format(start);
    if (!tz || key(tz) === key(LONDON)) return "";
    const parts: Record<string, string> = {};
    new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", hour: "numeric", minute: "2-digit", hour12: true })
      .formatToParts(start).forEach(part => { parts[part.type] = part.value; });
    const time = range ? hourRange(iso, tz) : parts.hour + (parts.minute !== "00" ? ":" + parts.minute : "") + parts.dayPeriod.toLowerCase();
    const day = parts.weekday !== ukWeekday ? " on " + parts.weekday : "";
    return ` (${time} your time${day})`;
  } catch { return ""; }
}

/** What to expect from each Circle's speaker, in Christina's words. Circles without one get a plain line. */
const SPEAKER_NOTES: Record<string, string> = {
  Trust: "Jimmy opens, then the room joins in. You’re welcome to speak, or simply listen.",
  Perfect: "Circle opens by Christina asking Heather a couple of questions, then the room joins in. You’re welcome to speak or simply listen.",
  Alien: "You don't need to know any physics. Daniel's gift is making the biggest questions in science feel human and accessible. He'll take us through a few slides, with plenty of space for questions.",
};

/** A speaker line with *titles* in italics, escaped first. */
const italics = (text: string) => esc(text).replace(/\*([^*]+)\*/g, "<i>$1</i>");

const been = (before: boolean) => before ? "Been to a Circle before" : "First Circle";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

type Seat = { el: HTMLButtonElement; person: Person | null; you: boolean };

export function startArrival(root: HTMLElement, data: ArrivalData, actions: ArrivalActions) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const ring = $<HTMLDivElement>(".ring"), centre = $<HTMLDivElement>(".centre"), copy = $<HTMLDivElement>(".copy"), hold = $<HTMLButtonElement>(".hold");
  const body = document.body;
  const me = { ...data.me };
  const c = data.circle;
  const start = londonParts(c.startsAt), reveal = londonParts(c.revealAt);
  // The circle shows the start in the guest's own time, so it only says 7pm to someone in the UK.
  const zone = deviceZone(), mine = londonParts(c.startsAt, zone), mineTime = `${mine.time} ${zoneLabel(zone, c.startsAt)}`.trim();
  // When the other seats light up, said in full: "On Sunday 29 November at 6pm UK time".
  const revealWhen = `On ${reveal.date} at ${reveal.time} UK time,`;
  const doorsAt = new Date(Date.parse(c.startsAt) - 5 * 60 * 1000).toISOString(), doors = londonParts(doorsAt);
  // The glimpse of the next Circle is Beauty, which is Perfect itself, so only Alien's guests are shown it.
  const GLIMPSE = c.slug === "alien";
  // Trust keeps the reveal calm: no wall, and no introduction requests, before or after the Circle.
  const CALM = c.slug === "trust";
  const touchLine = CALM ? "Touch a name to read their bio." : "Touch any seat to read their bio. If there&#39;s someone you&#39;d like to meet, ask us to introduce you.";
  // After Perfect, the next Circle is Trust with Jimmy Wales: guests can ask for a place.
  const TRUST_NEXT = c.slug === "perfect";
  // The speaker reads why guests are coming right after the welcome, before their bio.
  const reasonsFirst = me.speaker && Boolean(data.reasons?.length);
  /** A small way back to the screen before, so someone opening the link after another person can walk through it again. */
  const back = '<div class="actions"><button class="quiet" type="button" id="back-step">Back</button></div>';
  const onBack = (el: HTMLElement, to: () => void) => el.querySelector("#back-step")?.addEventListener("click", to);
  const draftKey = `circle-bio:${data.token}`;
  const draft = {
    read: () => { try { return localStorage.getItem(draftKey); } catch { return null; } },
    write: (v: string) => { try { localStorage.setItem(draftKey, v); } catch {} },
    clear: () => { try { localStorage.removeItem(draftKey); } catch {} },
  };
  const timers: number[] = [], intervals: number[] = [];
  let disposed = false;
  let closeBeauty: (() => void) | null = null;
  const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(() => { if (!disposed) fn(); }, ms)); };

  /* ---------- Seats: the speaker at the top, you near the bottom ---------- */
  const others = data.others.filter(p => !(me.speaker && p.speaker));
  const N = Math.max(18, others.length + 1);
  const YOU = me.speaker ? 0 : Math.round(N * 8 / 15);
  const LOGO_TO_SEAT = Array.from({ length: 10 }, (_, j) => Math.round(j * N / 10));
  const logoOf = new Map(LOGO_TO_SEAT.map((s, j) => [s, j]));
  const R = 0.44, LOGO_R = 0.2;
  const queue = [...others.filter(p => p.speaker), ...others.filter(p => !p.speaker)];
  const seats: Seat[] = [];
  for (let k = 0; k < N; k++) {
    const you = k === YOU;
    const person = you ? null : queue.shift() ?? null;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "seat" + ((person?.speaker || (you && me.speaker)) ? " speaker" : "") + (person?.host ? " host" : "") + (you ? " you" : "") + (logoOf.has(k) ? "" : " extra");
    el.innerHTML = "<i></i>";
    // Trust: each seat carries its first name beside it, outside the ring, shown once the others are revealed.
    if (CALM && (person || you)) {
      const t = -Math.PI / 2 + k * 2 * Math.PI / N, dx = Math.cos(t), dy = Math.sin(t);
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = you ? "You" : person!.first;
      name.style.setProperty("--dx", dx.toFixed(3)); name.style.setProperty("--dy", dy.toFixed(3));
      name.style.setProperty("--ax", Math.abs(dx) < 0.25 ? "-50%" : dx > 0 ? "0%" : "-100%");
      el.appendChild(name);
    }
    el.tabIndex = -1;
    el.setAttribute("aria-hidden", "true");
    el.setAttribute("aria-label", you ? "You" : person?.name ?? "A guest");
    ring.insertBefore(el, centre);
    seats.push({ el, person, you });
  }

  function pos(k: number, mode: "door" | "ring") {
    if (mode === "door") {
      const j = logoOf.get(k);
      if (j === undefined) return [0.5, 0.5];
      const a = j * Math.PI / 5;
      return [0.5 + LOGO_R * Math.sin(a), 0.5 - LOGO_R * Math.cos(a)];
    }
    const t = -Math.PI / 2 + k * 2 * Math.PI / N;
    return [0.5 + R * Math.cos(t), 0.5 + R * Math.sin(t)];
  }
  function place(mode: "door" | "ring", stagger: boolean) {
    const size = ring.clientWidth;
    seats.forEach(({ el }, k) => {
      const [x, y] = pos(k, mode);
      el.style.transitionDelay = stagger ? `${(logoOf.has(k) ? 0 : 0.5) + k * 0.02}s` : "0s";
      el.style.transform = `translate(${(x * size).toFixed(1)}px,${(y * size).toFixed(1)}px)`;
    });
  }
  function setMode(mode: string, stagger = false) {
    const wasDoor = ring.dataset.mode === "door";
    ring.dataset.mode = mode;
    place(mode === "door" ? "door" : "ring", stagger && wasDoor);
    const live = mode === "reveal" || mode === "early" || mode === "day" || mode === "met";
    seats.forEach(({ el, person, you }) => {
      const tappable = live && (Boolean(person) || you);
      el.tabIndex = tappable ? 0 : -1;
      el.setAttribute("aria-hidden", String(!tappable));
      el.classList.remove("sel");
    });
  }
  const onResize = () => place(ring.dataset.mode === "door" ? "door" : "ring", false);
  window.addEventListener("resize", onResize);

  function setCentre(html: string) {
    centre.classList.add("swap");
    later(() => { centre.innerHTML = html; centre.classList.remove("swap"); }, 300);
  }

  /** After the Circle: note each step a guest reaches, for the host page. Never in the way. */
  function step(name: AfterStep) { actions.logStep(name).catch(() => {}); }

  /** From the reveal until the Circle: what a guest looks at, for the host page. Never in the way. */
  function seen(what: string) { actions.logReveal(what).catch(() => {}); }

  /** After the Circle: one line to write, sent or skipped, then a moment of thanks before the next step. */
  function oneLine(o: { lead: string[]; label: string; placeholder: string; sendLabel?: string; skip?: boolean; gate?: boolean; onSkip?: () => void; save: (text: string) => Promise<{ ok: boolean }>; thanks: string; next: () => void }) {
    show([
      ...o.lead,
      `<div class="feedback"><div class="write"><label for="line" class="visually-hidden">${o.label}</label><input id="line" type="text" maxlength="300" autocomplete="off" placeholder="${o.placeholder}"></div>` +
        `<div class="actions"><button class="quiet" type="button" id="send-line">${o.sendLabel ?? "Send"}</button>${o.skip === false ? "" : '<button class="quiet dim" type="button" id="skip">Skip</button>'}</div></div>`,
    ], el => {
      const line = el.querySelector("#line") as HTMLInputElement, send = el.querySelector("#send-line") as HTMLButtonElement;
      const go = () => {
        if (!line.value.trim()) {
          const write = el.querySelector(".write") as HTMLElement;
          write.classList.remove("nudge"); void write.offsetWidth; write.classList.add("nudge");
          line.focus(); return;
        }
        void attempt(send, () => o.save(line.value), () => {
          show([`<p class="voice">${o.thanks}</p>`]);
          later(o.next, reduce ? 800 : 2600);
        });
      };
      if (o.gate) {
        // The way on stays asleep until there is a line to send, then quietly wakes.
        const wake = () => send.classList.toggle("asleep", !line.value.trim());
        wake(); line.addEventListener("input", wake);
      }
      send.addEventListener("click", go);
      line.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
      el.querySelector("#skip")?.addEventListener("click", () => { o.onSkip?.(); o.next(); });
    });
  }

  /* ---------- Words, one moment at a time ---------- */
  /* ---------- The wall: from the reveal until the Circle, comments for everyone coming to read ---------- */
  const wall = [...data.wall];
  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  function ago(iso: string) {
    const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (min < 1) return "just now";
    if (min < 60) return `${min} min ago`;
    const h = Math.round(min / 60);
    if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
    const d = Math.round(h / 24);
    return `${d} day${d === 1 ? "" : "s"} ago`;
  }
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
  function heartButton(p: WallPost) {
    const label = p.hearted ? "Take back your heart" : "Heart this comment";
    return `<button class="heart${p.hearted ? " on" : ""}" type="button" data-heart="${esc(p.id)}" aria-pressed="${p.hearted}" aria-label="${label}">${HEART}<span class="heart-count">${p.hearts > 0 ? p.hearts : ""}</span></button>`;
  }
  function wallComments() {
    return wall.map(p => `<div class="comment"><span class="initials" aria-hidden="true">${esc(initials(p.name))}</span><div class="comment-body">` +
      `<p class="comment-meta"><span class="comment-who">${esc(p.mine ? "You" : p.name)}</span><span class="comment-when">${esc(ago(p.at))}</span></p>` +
      `<p class="comment-text">${esc(p.text)}</p></div>${p.id ? heartButton(p) : ""}</div>`).join("");
  }
  function bindWall(el: HTMLElement) {
    const list = el.querySelector<HTMLElement>("#wall-posts");
    const t = el.querySelector("#wall-text") as HTMLTextAreaElement | null, send = el.querySelector("#wall-send") as HTMLButtonElement | null;
    if (!list || !t || !send) return;
    autosize(t);
    t.addEventListener("input", () => { send.disabled = !t.value.trim(); });
    let posted = "";
    send.addEventListener("click", () => void attempt(send, async () => { const r = await actions.shareOnWall(t.value); posted = r.id ?? ""; return r; }, () => {
      wall.unshift({ id: posted, guestId: "", name: me.name, text: t.value.trim(), mine: true, at: new Date().toISOString(), hearts: 0, hearted: false });
      t.value = ""; t.dispatchEvent(new Event("input"));
      list.innerHTML = wallComments();
    }));
    // A heart shows at once; if it doesn't save, it quietly goes back.
    list.addEventListener("click", e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-heart]");
      const p = b && wall.find(w => w.id === b.dataset.heart);
      if (!b || !p) return;
      const set = (on: boolean) => {
        if (p.hearted === on) return;
        p.hearted = on; p.hearts = Math.max(0, p.hearts + (on ? 1 : -1));
        const now = list.querySelector<HTMLButtonElement>(`button[data-heart="${CSS.escape(p.id)}"]`);
        if (now) now.outerHTML = heartButton(p);
      };
      const on = !p.hearted;
      set(on);
      void actions.heartWallPost(p.id, on).then(r => r.ok, () => false).then(ok => { if (!ok && !disposed) set(!on); });
    });
  }

  /** Fade the words out. Their arrival animation is stopped first, held where it is, or the browser drops them in one frame. */
  function leave() {
    const kids = Array.from(copy.children) as HTMLElement[];
    const now = kids.map(k => { const s = getComputedStyle(k); return [s.opacity, s.transform] as const; });
    kids.forEach((k, i) => { k.style.opacity = now[i][0]; k.style.transform = now[i][1] === "none" ? "" : now[i][1]; k.classList.remove("say"); });
    void copy.offsetHeight;
    kids.forEach(k => { k.style.opacity = ""; k.style.transform = ""; });
    copy.classList.add("leaving");
  }

  function show(parts: string[], after?: (el: HTMLElement) => void) {
    const render = () => {
      copy.classList.remove("leaving");
      // Let the old height go only once the page is back at the top, so the browser never snaps the scroll.
      const release = () => { if (window.scrollY > 0 && !disposed) return void requestAnimationFrame(release); copy.style.minHeight = ""; };
      release();
      copy.innerHTML = parts.map((p, i) => p.replace(/^<(\w+)/, `<$1 style="animation-delay:${(0.1 + i * 0.16).toFixed(2)}s"`)).join("");
      copy.querySelectorAll(":scope > *").forEach(el => el.classList.add("say"));
      if (after) after(copy);
    };
    if (copy.children.length) {
      // A long screen may be scrolled down. Glide back to the top while the words fade, and hold their height
      // until then, so a shorter next screen doesn't snap the page and make the ring jump.
      copy.style.minHeight = `${copy.offsetHeight}px`;
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      leave(); later(render, 420);
    } else render();
  }
  function autosize(t: HTMLTextAreaElement) {
    const fit = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
    t.addEventListener("input", fit); fit();
  }
  /** Runs a save; on failure the button comes back with a gentle note instead of moving on. */
  async function attempt(button: HTMLButtonElement, run: () => Promise<{ ok: boolean }>, next: () => void, refused?: string) {
    button.disabled = true;
    let trouble = "That didn't save. Please try again in a moment.";
    try {
      const result = await run();
      if (disposed) return;
      if (result.ok) return next();
      if (refused) trouble = refused;
    } catch { /* shown below */ }
    button.disabled = false;
    let note = copy.querySelector(".trouble");
    if (!note) { note = document.createElement("p"); note.className = "eyebrow trouble"; copy.appendChild(note); }
    note.textContent = trouble;
  }

  /* ---------- The door ---------- */
  const HOLD_MS = 1800;
  let lit = 0, raf = 0, t0 = 0, entered = false;
  const drawLit = (n: number) => LOGO_TO_SEAT.forEach((s, j) => seats[s].el.classList.toggle("lit", j < n));
  function tick(now: number) {
    const p = Math.min(1, (now - t0) / HOLD_MS), n = Math.floor(p * 10.999);
    if (n !== lit) { lit = n; drawLit(lit); navigator.vibrate?.(5); }
    if (p >= 1) { enter(); return; }
    raf = requestAnimationFrame(tick);
  }
  function press(e: Event) {
    if (entered) return;
    e.preventDefault();
    hold.classList.add("pressing"); t0 = performance.now(); raf = requestAnimationFrame(tick);
  }
  function release() {
    if (entered || !hold.classList.contains("pressing")) return;
    cancelAnimationFrame(raf); hold.classList.remove("pressing");
    if (performance.now() - t0 < 400) { const h = root.querySelector("#hint"); if (h) h.textContent = "Keep holding. It takes a moment."; }
    const fade = () => { if (lit <= 0 || hold.classList.contains("pressing")) return; lit--; drawLit(lit); later(fade, 70); };
    fade();
  }
  const onKeyDown = (e: KeyboardEvent) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) press(e); };
  const onKeyUp = (e: KeyboardEvent) => { if (e.key === " " || e.key === "Enter") release(); };
  const noMenu = (e: Event) => e.preventDefault();
  hold.addEventListener("pointerdown", press);
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => hold.addEventListener(ev, release));
  hold.addEventListener("keydown", onKeyDown);
  hold.addEventListener("keyup", onKeyUp);
  hold.addEventListener("contextmenu", noMenu);

  /** Keep this link on this device. Only a person gets here, so email scanners that open links don't claim them. */
  let claimed = data.device !== "open";
  function claim() {
    if (claimed) return;
    claimed = true;
    actions.claim().then(result => {
      if (disposed || result.ok) return;
      if (result.reason === "elsewhere") S.elsewhere();
      // The Circle filled while this guest was on the waitlist: reload to show the closed link.
      else if (result.reason === "gone") window.location.reload();
    }).catch(() => {});
  }

  function enter() {
    entered = true; hold.classList.remove("pressing"); hold.hidden = true;
    claim();
    drawLit(0);
    body.classList.add("inside");
    show([]); copy.classList.add("leaving");
    setMode("kept", true);
    later(me.confirmed ? home : S.arrival, reduce ? 100 : 1500);
  }
  /** Any later view: the door is already behind you. */
  function arrive() { entered = true; hold.hidden = true; body.classList.add("inside"); }

  const titleCentre = (sub: string, time = "") => `<p class="c-title">${esc(c.title)}</p><p class="c-sub">${esc(sub)}${time ? `<br>${esc(time)}` : ""}</p>`;

  /* ---------- Warmth: from the reveal, one tap sends a light round the whole circle, like warmth in the room ---------- */
  const warmth = data.warmth ? { ...data.warmth } : null;
  // Up to three of the most recent senders, in the order they sent, always "and others", never a number:
  // "Christina, Katie, Marius and others". A guest who has sent sees "You, Katie, Marius and others".
  const warmthNames = (names: string[], you: boolean) => {
    const shown = names.slice(0, you ? 2 : 3).reverse();
    const all = you ? ["You", ...shown] : shown;
    return all.length === 1 && you ? "You" : `${all.join(", ")} and others`;
  };
  function warmthButton() {
    if (!warmth || warmth.sent) return "";
    return '<div class="actions stack warmth"><p class="eyebrow">Before you go</p><button class="go beacon" type="button" id="warmth">Send warmth to the circle</button></div>';
  }
  /** The light travels once round the ring, warming each seat as it passes, then everything settles. */
  function ripple() {
    if (reduce) return;
    ring.classList.remove("warming"); void ring.offsetWidth; ring.classList.add("warming");
    // Each seat warms the moment the light's leading edge reaches it. The light moves on the one motion curve,
    // cubic-bezier(.2,.8,.2,1), from -50deg to 320deg over 2.6s (see warmPass in arrival.css), so find when it gets there.
    const curve = (t: number) => { const u = 1 - t; return [3 * u * u * t * .2 + 3 * u * t * t * .2 + t ** 3, 3 * u * u * t * .8 + 3 * u * t * t + t ** 3]; };
    const when = (progress: number) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (curve(mid)[1] < progress) lo = mid; else hi = mid; } return curve(lo)[0]; };
    seats.forEach(({ el }, k) => {
      const at = 2600 * when((k * 360 / N + 50) / 370);
      later(() => el.classList.add("warm"), at);
      later(() => el.classList.remove("warm"), at + 900);
    });
    later(() => ring.classList.remove("warming"), 3000);
  }
  function bindWarmth(el: HTMLElement) {
    const button = el.querySelector<HTMLButtonElement>("#warmth");
    button?.addEventListener("click", () => void attempt(button, () => actions.sendWarmth(), () => {
      warmth!.sent = true;
      ripple();
      const box = button.parentElement!;
      box.outerHTML = '<p class="small say">Sent. Everyone will see it when they next open their link.</p>';
    }));
  }

  /* ---------- Scenes ---------- */
  const S = {
    door() {
      entered = false; lit = 0; drawLit(0); hold.hidden = false;
      body.classList.remove("inside");
      setMode("door"); centre.innerHTML = "";
      show([
        `<p class="voice">For ${esc(me.first)}</p>`,
        '<p class="hint" id="hint">Hold the circle to enter</p>',
      ].filter(Boolean));
    },

    arrival() {
      setCentre(titleCentre(mine.dayMonth));
      show([
        `<p class="big">${greeting()}, ${esc(me.first)}.</p>`,
        `<p class="voice">${me.speaker ? `Welcome to your Circle: ${esc(c.title)}` : `You have a seat at ${esc(c.title)}, a Circle with ${esc(c.speaker)}.`}</p>`,
        me.speaker
          ? `<p class="small">${esc(start.date)} at ${esc(start.time)} UK time${esc(localTime(c.startsAt, start.weekday))}.</p>`
          : `<p class="small">${esc(start.date)} at ${esc(hourRange(c.startsAt))} UK time${esc(localTime(c.startsAt, start.weekday, true))}.</p>`,
        me.speaker ? "" : '<p class="small strong">Please approve your short bio. It also confirms your seat.</p>',
        `<div class="actions stack"><button class="go beacon" type="button" id="n">${reasonsFirst ? "Continue" : "Approve my bio"}</button>${me.speaker ? "" : '<button class="quiet" type="button" id="cant">I can no longer come</button>'}</div>`,
      ].filter(Boolean), el => {
        el.querySelector("#n")!.addEventListener("click", () => reasonsFirst ? S.reasons(true) : S.line(true));
        el.querySelector("#cant")?.addEventListener("click", S.confirmCancel);
      });
    },

    line(first: boolean) {
      setMode("kept");
      setCentre(`<p class="c-title">You</p><p class="c-sub">Your seat</p>`);
      const beenBefore = me.beenBefore;
      if (!me.confirmed) actions.sawIntroduction().catch(() => {});
      show([
        me.speaker
          ? '<p class="voice">This is how you&#39;ll appear in the Circle, alongside the guests.</p>' +
            (c.inviteUrl ? `<p class="small">You can see <a href="${esc(c.inviteUrl)}" target="_blank" rel="noopener">the invitation</a> we shared with guests.</p>` : "")
          : '<p class="voice">Your short bio</p>' +
            '<p class="small">Everyone coming sees this before the Circle. Change anything you like.</p>',
        `<div class="person"><p class="who">${esc(me.name)}</p><p class="past">${me.speaker ? "Speaker" : been(beenBefore)}</p></div>`,
        `<div class="write plain"><label for="bio" class="visually-hidden">Your short bio</label><textarea id="bio" rows="2" maxlength="320">${esc(draft.read() ?? me.introduction)}</textarea></div>`,
        `<div class="actions stack"><button class="go beacon" type="button" id="share">Approve my bio</button>${me.speaker ? "" : '<button class="quiet" type="button" id="anon">Show just my name</button>'}</div>`,
        back,
      ].filter(Boolean), el => {
        onBack(el, first ? (reasonsFirst ? () => S.reasons(true) : S.arrival) : home);
        const t = el.querySelector("#bio") as HTMLTextAreaElement; autosize(t);
        // Typed changes stay in this browser until they are saved, so leaving the page loses nothing.
        t.addEventListener("input", () => draft.write(t.value));
        const save = (shared: boolean) => (e: Event) => {
          const introduction = t.value.trim() || me.introduction;
          if (!introduction) { t.focus(); return; }
          void attempt(e.currentTarget as HTMLButtonElement, () => actions.saveIntroduction({ introduction, shared, beenBefore }), () => {
            draft.clear();
            Object.assign(me, { introduction, shared, beenBefore, confirmed: true });
            (first ? S.belief : home)();
          });
        };
        el.querySelector("#share")!.addEventListener("click", save(true));
        // Showing just the name first invites them to share once more; choosing it again is still one tap.
        el.querySelector("#anon")?.addEventListener("click", e => {
          const actions = (e.currentTarget as HTMLElement).parentElement!;
          actions.outerHTML = [
            '<p class="voice say">We&#39;d love the others to know you&#39;re here.</p>',
            '<p class="small say" style="animation-delay:.15s">Someone in this circle might be the conversation you&#39;ve been waiting for.</p>',
            '<div class="actions stack say" style="animation-delay:.3s" id="nudge"><button class="go beacon" type="button" id="share2">Approve my bio</button><button class="quiet" type="button" id="stay">Show just my name</button></div>',
          ].join("");
          el.querySelector("#share2")!.addEventListener("click", save(true));
          el.querySelector("#stay")!.addEventListener("click", save(false));
        });
      });
    },

    belief() {
      setMode("belief");
      setCentre('<p class="c-title">Circle</p>');
      show([
        '<p class="eyebrow">What a Circle is</p>',
        '<p class="voice question">A new kind of online room.</p>',
        '<p class="small">A fascinating speaker, a circle of curious people, and questions that open up new perspectives.</p>',
        '<p class="voice teaser closing">Each Circle happens once, by invitation.</p>',
        '<p class="small">An hour to be present with others, not to sell or scroll.</p>',
        '<div class="actions"><button class="go beacon" type="button" id="n">I&#39;ll be there, camera on</button></div>',
        back,
      ], el => { el.querySelector("#n")!.addEventListener("click", me.speaker ? home : S.speakerIntro); onBack(el, () => S.line(true)); });
    },

    /** Who is speaking, and the question we bring, after the guest's own bio. */
    speakerIntro() {
      setMode("kept");
      setCentre(`<p class="c-title">${esc(c.speaker.split(" ")[0])}</p><p class="c-sub">Your speaker</p>`);
      show([
        `<p class="big">${esc(c.speaker)}</p>`,
        c.speakerLine ? `<p class="small">${italics(c.speakerLine)}</p>` : "",
        c.question ? '<p class="small">Our question:</p>' : "",
        c.question ? `<p class="voice teaser">${esc(c.question)}</p>` : "",
        '<div class="actions"><button class="go beacon" type="button" id="n">Continue</button></div>',
        back,
      ].filter(Boolean), el => { el.querySelector("#n")!.addEventListener("click", home); onBack(el, S.belief); });
    },

    settled() {
      arrive();
      if (me.cancelled) { setMode("gone"); return S.gone(); }
      setMode("early");
      setCentre(titleCentre(mine.date, mineTime));
      const status = !me.confirmed ? "We still need you to approve your short bio." : me.shared ? "Your bio is ready." : "The others will see just your name.";
      if (me.speaker && me.confirmed) return show([
        `<div class="person" id="person"><p class="big">That&#39;s everything, ${esc(me.first)}.</p><p class="small">Your bio is ready for the guests. ${esc(revealWhen)} the other seats light up, and you can see who&#39;ll be in the room with you.</p></div>`,
        data.reasons?.length ? '<div class="actions"><button class="quiet" type="button" id="why">Why guests are coming</button></div>' : "",
        '<div class="actions"><button class="quiet" type="button" id="edit">Change my bio</button><button class="quiet" type="button" id="restart">Back to the start</button></div>',
      ].filter(Boolean), el => {
        el.querySelector("#edit")!.addEventListener("click", () => S.line(false));
        el.querySelector("#why")?.addEventListener("click", () => S.reasons(false));
        el.querySelector("#restart")!.addEventListener("click", S.arrival);
      });
      show([
        `<div class="person" id="person"><p class="big">That&#39;s everything, ${esc(me.first)}.</p><p class="small">${status} ${esc(revealWhen)} the other seats light up, and you can see who else is coming.</p></div>`,
        '<p class="eyebrow">Touch the glowing seats.</p>',
        `<div class="actions">${me.confirmed ? '<button class="quiet" type="button" id="edit">Change my bio</button>' : '<button class="go beacon" type="button" id="edit">Approve my bio</button>'}${me.speaker ? "" : '<button class="quiet" type="button" id="cant">I can no longer come</button>'}</div>`,
      ], el => {
        el.querySelector("#edit")!.addEventListener("click", () => S.line(false));
        el.querySelector("#cant")?.addEventListener("click", S.confirmCancel);
      });
    },

    /** For the speaker: why guests asked for a seat, in their own words, hand-picked by Christina, without names. */
    reasons(first: boolean) {
      if (first) setMode("kept");
      // The lines have the screen: the ring steps back to a small emblem, so nothing needs scrolling.
      ring.classList.add("emblem"); centre.innerHTML = ""; onResize();
      const go = (to: () => void) => () => { ring.classList.remove("emblem"); onResize(); to(); };
      show([
        '<p class="voice">Why guests are coming</p>',
        '<p class="small">When guests asked for a seat, we asked what draws them to this Circle. Some of their answers:</p>',
        `<div class="reasons">${(data.reasons ?? []).map(l => `<p class="praise-line">\u201c${esc(l)}\u201d</p>`).join("")}</div>`,
        `<div class="actions"><button class="go beacon" type="button" id="on">${first ? "Continue to bio" : "Back"}</button></div>`,
        first ? back : "",
      ].filter(Boolean), el => {
        el.querySelector("#on")!.addEventListener("click", go(first ? () => S.line(true) : home));
        onBack(el, go(S.arrival));
      });
    },

    confirmCancel() {
      show([
        `<p class="voice">Give up your seat at ${esc(c.title)}?</p>`,
        '<p class="small">We&#39;ll offer it to someone else.</p>',
        '<div class="actions"><button class="go" type="button" id="y">Yes, offer my seat</button><button class="quiet" type="button" id="n">Keep my seat</button></div>',
      ], el => {
        el.querySelector("#y")!.addEventListener("click", e => void attempt(e.currentTarget as HTMLButtonElement, () => actions.setCancelled(true), () => {
          me.cancelled = true; setMode("gone"); S.gone();
        }));
        el.querySelector("#n")!.addEventListener("click", home);
      });
    },

    gone() {
      setCentre(titleCentre(mine.date, mineTime));
      show([
        '<p class="voice">Thank you for telling us.</p>',
        '<p class="small">We&#39;ll offer your seat to someone else, and we hope to see you at the next Circle.</p>',
        '<div class="actions"><button class="quiet" type="button" id="back">I can come after all</button></div>',
      ], el => {
        el.querySelector("#back")!.addEventListener("click", e => void attempt(e.currentTarget as HTMLButtonElement, () => actions.setCancelled(false), () => {
          me.cancelled = false; home();
        }));
      });
    },

    reveal() {
      arrive();
      seen("reveal_visit");
      setMode("reveal");
      setCentre(`<p class="c-title">${esc(c.title)}</p>`);
      // On the day, Enter Circle is the one glowing button; the wall steps back.
      const roomToday = !!c.roomUrl && londonParts(new Date().toISOString()).date === start.date;
      // Who has sent warmth, always; the light passes round the ring once when some of it is new since this guest was last here.
      const from = warmth?.from ?? [];
      if (warmth?.fresh) later(ripple, 900);
      show([
        from.length || warmth?.sent ? `<p class="eyebrow warmth-from">${esc(warmthNames(from, Boolean(warmth?.sent)))} sent warmth to everyone here.</p>` : "",
        '<p class="voice" id="arrived">Others joining in this Circle</p>',
        `<div class="person" id="person"><p class="small">${touchLine}</p></div>`,
        roomToday
          ? `<div class="room-link"><p class="eyebrow ceremony">Tonight&#39;s room:</p><p class="small countdown" id="countdown"></p><div class="actions"><button class="go beacon portal" type="button" id="enter-now">Enter Circle</button></div><p class="small">The doors open at ${esc(doors.time)} UK time${esc(localTime(doorsAt, doors.weekday))}.</p></div>`
          : `<div class="room-link"><p class="eyebrow ceremony">The link to the room will appear here on ${esc(start.weekday)}.</p></div>`,
        me.speaker ? "" : '<div class="actions"><button class="quiet" type="button" id="expect">What to expect</button><button class="quiet" type="button" id="cant">I can no longer come</button></div>',
        CALM ? "" : `<div class="actions"><button class="${roomToday ? "go" : "go beacon"}" type="button" id="wall-open">The wall</button></div>`,
        warmthButton(),
      ].filter(Boolean), el => {
        el.querySelector("#wall-open")?.addEventListener("click", S.wall);
        el.querySelector("#expect")?.addEventListener("click", S.expect);
        el.querySelector("#cant")?.addEventListener("click", S.confirmCancel);
        el.querySelector("#enter-now")?.addEventListener("click", S.enterRoom);
        bindWarmth(el);
        const tick = () => {
          const out = root.querySelector("#countdown");
          if (!out) return;
          const left = Math.max(0, Math.ceil((Date.parse(c.startsAt) - Date.now()) / 60000));
          const h = Math.floor(left / 60), m = left % 60, unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
          out.textContent = left ? `Circle starts in ${h ? `${unit(h, "hour")} ` : ""}${unit(m, "minute")}` : "Circle starts now.";
        };
        if (el.querySelector("#countdown")) { tick(); intervals.push(window.setInterval(tick, 15000)); }
      });
    },

    /** The wall: comments for everyone coming, newest first, with a way back to the seats. */
    wall() {
      // The wall has the screen to itself: the ring steps aside until Back.
      ring.classList.add("away");
      body.classList.add("on-wall");
      seen("wall_opened");
      window.scrollTo(0, 0);
      show([
        '<p class="big wall-title">The wall</p>',
        `<div class="wall-posts" id="wall-posts">${wallComments()}</div>`,
        '<div class="actions"><button class="quiet" type="button" id="back">Back</button></div>',
        '<div class="wall-dock"><div class="write plain"><label for="wall-text" class="visually-hidden">Write a comment</label><textarea id="wall-text" rows="1" maxlength="600" placeholder="Write a comment"></textarea></div><button class="go beacon" type="button" id="wall-send" disabled>Post</button></div>',
      ], el => {
        bindWall(el);
        el.querySelector("#back")!.addEventListener("click", () => { ring.classList.remove("away"); body.classList.remove("on-wall"); home(); });
      });
    },

    /** How the hour itself will go, for guests. */
    expect() {
      seen("expect_opened");
      const doorsLocal = localTime(doorsAt, doors.weekday);
      setMode("kept");
      setCentre(titleCentre(mine.date, mineTime));
      show([
        '<p class="eyebrow">What to expect</p>',
        `<p class="voice">${esc(start.weekday)} at ${esc(start.time)} UK time${esc(localTime(c.startsAt, start.weekday))}.</p>`,
        CALM ? '<div class="person">' +
          `<p class="small">The doors open a couple of minutes early, so we can begin together at ${esc(start.time)} UK time${esc(localTime(c.startsAt, start.weekday))}.</p>` +
          '<p class="small">A modern ritual of sorts: an hour to just be present and feel connected with others, and think together about something that matters.</p>' +
          `<p class="small">Christina asks ${esc(c.speaker.split(" ")[0])} a couple of questions, then the room joins in. You&#39;re welcome to speak, or simply listen.</p>` +
          '<p class="small">Nothing is recorded.</p>' +
          '<p class="small">To make a Circle more enjoyable: join from a laptop rather than your phone, sit somewhere quiet and not too bright, and maybe have a cup of tea.</p>' +
          '<p class="small">Please keep your camera on.</p></div>' :
        `<div class="person"><p class="small">The doors open at ${esc(doors.time)}${esc(doorsLocal && " UK time" + doorsLocal)}. Come a couple of minutes early, so we can begin together at ${esc(start.time.replace(/(am|pm)$/, ""))}.</p>` +
          '<p class="small">This is a space where you don&#39;t need to sell, buy, or prove anything. Just be in the room.</p>' +
          `<p class="small">${esc(SPEAKER_NOTES[c.title] ?? `${c.speaker.split(" ")[0]} will take us through a few slides, with plenty of space for questions.`)}</p>` +
          '<p class="small">Nothing is recorded. Be yourself.</p>' +
          '<p class="small">Questions are always best when the whole room wants to hear the answer.</p>' +
          '<p class="small">A few things that make a Circle more enjoyable: a quiet, comfortable space, not too bright. Laptop over mobile if you can. Good wifi. And maybe a cup of tea.</p>' +
          '<p class="small">Please keep your camera on.</p></div>',
        '<p class="voice teaser closing"><span>We&#39;re glad you&#39;re here.</span></p>',
        '<div class="actions"><button class="quiet" type="button" id="back">Back</button></div>',
      ], el => { el.querySelector("#back")!.addEventListener("click", home); });
    },

    day() {
      arrive();
      seen("reveal_visit");
      intervals.splice(0).forEach(clearInterval);
      setMode("day");
      setCentre(`<p class="c-title">Your Circle awaits</p><p class="c-sub">${esc(mineTime)}</p>`);
      show([
        `<p class="eyebrow">${esc(start.date)}</p>`,
        '<p class="big">Soon.</p>',
        c.roomUrl
          ? `<div class="room-link"><p class="small countdown" id="countdown"></p><div class="actions"><button class="go beacon portal" type="button" id="enter-now">Enter Circle</button></div><p class="small">The doors open at ${esc(doors.time)} UK time${esc(localTime(doorsAt, doors.weekday))}.</p></div>`
          : `<p class="small">We open the doors at ${esc(doors.time)}.</p>`,
        '<div class="person" id="person"><p class="small">Touch any seat to read their bio.</p></div>',
        me.speaker ? "" : '<div class="actions"><button class="quiet" type="button" id="expect">What to expect</button></div>',
        CALM ? "" : `<div class="actions"><button class="${c.roomUrl ? "go" : "go beacon"}" type="button" id="wall-open">The wall</button></div>`,
      ].filter(Boolean), el => {
        el.querySelector("#wall-open")?.addEventListener("click", S.wall);
        el.querySelector("#expect")?.addEventListener("click", S.expect);
        el.querySelector("#enter-now")?.addEventListener("click", S.enterRoom);
        const tick = () => {
          const out = root.querySelector("#countdown");
          if (!out) return;
          const left = Math.max(0, Math.ceil((Date.parse(c.startsAt) - Date.now()) / 60000));
          const h = Math.floor(left / 60), m = left % 60, unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
          out.textContent = left ? `Circle starts in ${h ? `${unit(h, "hour")} ` : ""}${unit(m, "minute")}` : "Circle starts now.";
        };
        tick();
        intervals.push(window.setInterval(tick, 15000));
      });
    },

    enterRoom() {
      if (!c.roomUrl) return;
      ring.dataset.mode = "enter";
      show(['<p class="voice">Walking you in.</p>']);
      later(() => { window.location.href = c.roomUrl!; }, reduce ? 0 : 1400);
    },

    after() {
      arrive();
      step("after_opened");
      // The room, small and quiet above the words, with the guest's own seat still lit.
      ring.classList.add("emblem");
      setMode("kept");
      centre.innerHTML = "";
      if (me.speaker) S.afterSpeaker(); else S.afterThanks();
    },

    /** The speaker: first how it was for them, then, on the button, what the guests said (lines Christina left visible, without names). */
    afterSpeaker() {
      const lines = data.praise ?? [];
      const met = data.others.some(p => !p.speaker);
      oneLine({
        lead: [`<p class="voice">Thank you for speaking at ${esc(c.title)}, ${esc(me.first)}.</p>`, '<p class="small">How was it for you?</p>'],
        label: "How was it for you?", placeholder: "One line is plenty",
        sendLabel: lines.length ? "See what guests said" : "Send", skip: false, gate: true,
        save: text => actions.sendFeedback(text), thanks: "Thank you. That means a lot.",
        next: () => lines.length ? S.afterPraise() : met ? S.afterMet() : S.afterNext(),
      });
    },

    afterPraise() {
      const lines = data.praise ?? [];
      show([
        '<p class="voice">What guests said about the evening</p>',
        `<div class="praise">${lines.map(l => `<p class="praise-line">\u201c${esc(l)}\u201d</p>`).join("")}</div>`,
        '<div class="actions"><button class="go beacon" type="button" id="on">Continue</button></div>',
      ], el => el.querySelector("#on")!.addEventListener("click", () => data.others.some(p => !p.speaker) ? S.afterMet() : S.afterNext()));
    },

    /* After the Circle, one moment at a time: how it was, who was there, a glimpse of the next Circle, a friend, then hosting. */
    afterThanks() {
      const met = data.others.some(p => !p.speaker);
      oneLine({
        lead: [`<p class="voice">Thank you for being part of ${esc(c.title)}, ${esc(me.first)}.</p>`, '<p class="small">How was it for you?</p>'],
        label: "How was it for you?", placeholder: "One line is plenty",
        sendLabel: met ? "Send" : GLIMPSE ? "See what&#39;s next in Circle" : "Send", skip: false, gate: true,
        save: text => actions.sendFeedback(text), thanks: "Thank you. That means a lot.", next: () => met ? S.afterMet() : S.afterNext(),
      });
    },

    /** The whole room again: touch a seat to see who was there and ask for an introduction. */
    afterMet() {
      ring.classList.remove("emblem");
      setMode("met");
      setCentre(`<p class="c-title">${esc(c.title)}</p>`);
      show([
        '<p class="voice" id="arrived">Who was there</p>',
        `<div class="person" id="person"><p class="small">${touchLine}</p></div>`,
        `<div class="actions"><button class="go beacon" type="button" id="on">${GLIMPSE ? "See what&#39;s next in Circle" : "Continue"}</button></div>`,
      ], el => el.querySelector("#on")!.addEventListener("click", () => S.afterNext()));
    },

    afterNext() {
      ring.classList.add("emblem");
      setMode("kept");
      centre.innerHTML = "";
      if (me.speaker) { if (TRUST_NEXT) S.afterTrust(); else S.afterHost(); }
      else if (GLIMPSE) S.afterGlimpse(); else S.afterFriend();
    },

    afterGlimpse() {
      show([
        '<p class="voice">Something beautiful is already taking shape.</p>',
        '<div class="actions"><button class="glimpse" type="button" id="glimpse">A first glimpse of the next Circle</button></div>',
        '<div class="actions"><button class="quiet dim" type="button" id="on">Continue</button></div>',
      ], el => {
        const glimpse = el.querySelector("#glimpse") as HTMLButtonElement;
        glimpse.addEventListener("click", () => {
          step("glimpse_opened");
          closeBeauty = openBeauty(() => actions.wantNextCircle(), () => { closeBeauty = null; S.afterFriend(); });
        });
        el.querySelector("#on")!.addEventListener("click", () => { step("glimpse_passed"); S.afterFriend(); });
      });
    },

    afterTrust() {
      step("glimpse_opened");
      // Trust's deep water rises behind the words, slowly moving, like the Trust page.
      let sea = document.querySelector<HTMLElement>(".trust-sea");
      if (!sea) { sea = document.createElement("div"); sea.className = "trust-sea"; sea.setAttribute("aria-hidden", "true"); sea.innerHTML = "<i></i><i></i>"; document.body.appendChild(sea); }
      document.body.classList.add("in-sea");
      later(() => sea!.classList.add("on"), 60);
      show([
        '<p class="small">Our next Circle</p>',
        '<p class="voice">Trust, with Jimmy Wales, founder of Wikipedia.</p>',
        '<p class="small">Monday 30 November, 6pm UK time. Places are very limited.</p>',
        '<div class="actions"><a class="go beacon" id="place" href="https://in.entercircle.co/trust" target="_blank" rel="noopener">Request a place</a></div>',
        '<div class="actions"><button class="quiet dim" type="button" id="on">Continue</button></div>',
      ], el => {
        // The Trust page opens in a new tab; this page moves on, so the rest is here when they come back.
        el.querySelector("#place")!.addEventListener("click", () => { actions.wantNextCircle().catch(() => {}); later(() => S.afterHost(), 600); });
        el.querySelector("#on")!.addEventListener("click", () => { step("glimpse_passed"); S.afterHost(); });
      });
    },

    afterFriend() {
      if (TRUST_NEXT) {
        // A friend, then one glowing way on to the next Circle; a name typed in the box is sent on the way.
        show([
          '<p class="small">We have some extraordinary Circles coming up. If someone comes to mind who belongs in a room like this, we&#39;d like to know who.</p>',
          '<div class="feedback"><div class="write"><label for="line" class="visually-hidden">Recommend a friend</label><input id="line" type="text" maxlength="300" autocomplete="off" placeholder="Their name, email or LinkedIn"></div></div>',
          '<div class="actions"><button class="go beacon" type="button" id="next-circle">Next in Circle</button></div>',
        ], el => {
          const line = el.querySelector("#line") as HTMLInputElement, next = el.querySelector("#next-circle") as HTMLButtonElement;
          const go = () => {
            if (!line.value.trim()) { step("recommend_skipped"); return S.afterTrust(); }
            void attempt(next, () => actions.recommendFriend(line.value), () => S.afterTrust());
          };
          next.addEventListener("click", go);
          line.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
        });
        return;
      }
      oneLine({
        lead: ['<p class="small">We have some extraordinary Circles coming up. If someone comes to mind who belongs in a room like this, we&#39;d like to know who.</p>'],
        label: "Recommend a friend", placeholder: "Their name, email or LinkedIn",
        save: text => actions.recommendFriend(text), thanks: "Thank you. We&#39;ll take it from here.", next: () => S.afterHost(),
        onSkip: () => step("recommend_skipped"),
      });
    },

    afterHost() {
      // Leaving Trust, the water sinks away again.
      const sea = document.querySelector<HTMLElement>(".trust-sea");
      if (sea) { sea.classList.remove("on"); document.body.classList.remove("in-sea"); later(() => sea.remove(), 2600); }
      step("reached_end");
      if (me.speaker) { show([`<p class="voice">We hope to see you in Circle again, ${esc(me.first)}.</p>`]); return; }
      show([
        '<p class="small">Circle is quietly opening up to hosts who want to hold their gatherings in beautiful online rooms.</p>',
        '<div class="actions"><a class="go beacon" id="early" href="https://entercircle.co" target="_blank" rel="noopener">Request early access</a></div>',
      ], el => {
        el.querySelector("#early")?.addEventListener("click", () => { actions.wantEarlyAccess().catch(() => {}); });
      });
    },

    elsewhere() {
      entered = true; hold.hidden = true;
      setMode("door"); centre.innerHTML = "";
      show([
        `<p class="voice">For ${esc(me.first)}</p>`,
        '<p class="small">This link is already open on another device. To open it here too, type the email your invitation went to.</p>',
        '<form class="write plain" id="fresh"><label for="email" class="visually-hidden">Your email</label><input id="email" type="email" required autocomplete="email" placeholder="Your email"></form>',
        '<div class="actions"><button class="go" type="submit" form="fresh" id="send">Open it here</button></div>',
      ], el => {
        const form = el.querySelector("#fresh") as HTMLFormElement;
        form.addEventListener("submit", e => {
          e.preventDefault();
          const email = (el.querySelector("#email") as HTMLInputElement).value;
          void attempt(el.querySelector("#send") as HTMLButtonElement, () => actions.addThisDevice(email), () => window.location.reload(),
            "That email doesn't match this invitation. Please check it, or write to Christina.");
        });
      });
    },
  };

  /** Where a returning guest belongs, by date. */
  function home() {
    if (me.cancelled) return S.settled();
    if (data.phase === "after") return S.after();
    if (data.phase === "day") return S.day();
    if (data.phase === "reveal") return S.reveal();
    return S.settled();
  }

  // Touch a seat and that person takes the centre of the ring: before the reveal only you and the speaker, after it everyone.
  seats.forEach(({ el, person, you }) => {
    el.addEventListener("click", () => {
      if ((ring.dataset.mode !== "reveal" && ring.dataset.mode !== "early" && ring.dataset.mode !== "day" && ring.dataset.mode !== "met") || (!person && !you)) return;
      seats.forEach(s => s.el.classList.remove("sel")); el.classList.add("sel");
      if (person && ring.dataset.mode !== "early") seen(`read_bio:${person.id}`);
      // After the first touch the welcome line steps aside, so the introduction sits closer to the ring.
      const arrived = root.querySelector<HTMLElement>("#arrived");
      if (arrived) {
        copy.style.minHeight = `${copy.offsetHeight}px`; // the ring stays where it is; only the words below it move up
        arrived.removeAttribute("id"); arrived.style.height = `${arrived.offsetHeight}px`; arrived.classList.remove("say");
        void arrived.offsetHeight; arrived.classList.add("stepping-aside");
        later(() => arrived.remove(), 700);
      }
      const sub = (you ? me.speaker : person?.speaker) ? "Speaker" : !you && person?.host ? "Host" : been(you ? me.beenBefore : Boolean(person?.beenBefore));
      setCentre(`<p class="c-title">${esc(you ? "You" : person!.name)}</p><p class="c-sub">${sub}</p>`);
      const box = root.querySelector("#person"); if (!box) return;
      const bio = you ? (me.shared ? me.introduction : "The others will see just your name.") : person!.shared ? person!.introduction : "";
      box.innerHTML = (bio ? `<p class="bio say">${esc(bio)}</p>` : "") +
        (you ? (ring.dataset.mode === "reveal" ? '<button class="quiet say" style="animation-delay:.15s" type="button" id="mine">Change my bio</button>' : "")
          : CALM || person!.host || (person!.speaker && ring.dataset.mode !== "reveal") ? "" : '<div class="actions say" style="animation-delay:.15s"><button class="go" type="button" id="ask">Request an introduction</button></div>');
      box.querySelector("#mine")?.addEventListener("click", () => S.line(false));
      box.querySelector("#ask")?.addEventListener("click", () => {
        box.innerHTML = `<div class="write plain say"><label class="small" for="why" style="display:block">What would you like to talk to ${esc(person!.first)} about?</label><textarea id="why" rows="1" maxlength="600"></textarea></div>` +
          '<div class="actions say" style="animation-delay:.15s"><button class="go" type="button" id="send" disabled>Send to Christina</button></div>';
        const t = box.querySelector("#why") as HTMLTextAreaElement, send = box.querySelector("#send") as HTMLButtonElement;
        autosize(t); t.focus();
        t.addEventListener("input", () => { send.disabled = !t.value.trim(); });
        send.addEventListener("click", () => void attempt(send, () => actions.requestIntroduction(person!.id, t.value), () => {
          box.innerHTML = `<p class="voice say">Leave it with us.</p><p class="small say" style="animation-delay:.15s">${ring.dataset.mode === "met" ? "Christina will be in touch." : "Christina will be in touch after the Circle."}</p>`;
        }));
      });
    });
  });

  /* ---------- Begin ---------- */
  if (data.device === "elsewhere") S.elsewhere();
  else if (data.firstVisit && !me.cancelled && data.phase !== "after") S.door();
  else if (!me.confirmed && !me.cancelled && data.phase !== "after") { arrive(); setMode("kept"); S.arrival(); }
  else home();

  // Without the door (a cancelled guest, or after the Circle) there is no hold, so keep the link right away.
  if (data.device === "open" && !(data.firstVisit && !me.cancelled && data.phase !== "after")) claim();

  return () => {
    disposed = true;
    document.querySelector(".trust-sea")?.remove(); document.body.classList.remove("in-sea");
    closeBeauty?.();
    timers.forEach(clearTimeout); intervals.forEach(clearInterval);
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", onResize);
    hold.removeEventListener("pointerdown", press);
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => hold.removeEventListener(ev, release));
    hold.removeEventListener("keydown", onKeyDown);
    hold.removeEventListener("keyup", onKeyUp);
    hold.removeEventListener("contextmenu", noMenu);
    seats.forEach(s => s.el.remove());
    body.classList.remove("inside");
  };
}
