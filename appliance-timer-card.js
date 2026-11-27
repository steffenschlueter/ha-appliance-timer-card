/*
 * appliance-timer-card — live countdown card for running appliances
 * Style: arc gauge + label/value rows + rounded bars (matches strata-card look)
 *
 * resources:  /local/appliance-timer-card.js  (JavaScript module)
 * card type:  custom:appliance-timer-card
 */
const ATC_VERSION = "0.1.3";
const ATC_IDLE = ["standby", "not_connected", "unavailable", "unknown", "off", "idle", "none", ""];
const ATC_ARC = "M 20.3 79.7 A 42 42 0 1 1 79.7 79.7"; // 270° arc, gap at the bottom

const pad2 = (n) => String(n).padStart(2, "0");

// "1:30:00", "0:45:00", "1 day, 2:00:00" -> ms
function parseDur(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v * 1000;
  const m = String(v).match(/^(?:(\d+)\s*days?,\s*)?(\d+):(\d{1,2}):(\d{1,2})(?:\.\d+)?$/);
  if (!m) return null;
  return ((+(m[1] || 0) * 24 + +m[2]) * 3600 + +m[3] * 60 + +m[4]) * 1000;
}

// end-time sensor: ISO timestamp or "HH:MM"
function parseEnd(s, now) {
  if (!s || ATC_IDLE.includes(String(s.state).toLowerCase())) return null;
  const v = String(s.state);
  const hm = v.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hm) {
    const d = new Date(now);
    d.setHours(+hm[1], +hm[2], 0, 0);
    if (d - now < -6 * 3600e3) d.setDate(d.getDate() + 1); // rolled past midnight
    return d;
  }
  const t = Date.parse(v);
  return isNaN(t) ? null : new Date(t);
}

// remaining-time sensor: number + unit (s / min / h)
function parseRemaining(s) {
  if (!s) return null;
  const n = parseFloat(s.state);
  if (isNaN(n)) return parseDur(s.state);
  const u = (s.attributes.unit_of_measurement || "min").toLowerCase();
  if (u === "s") return n * 1000;
  if (u === "h") return n * 3600e3;
  if (u === "d") return n * 86400e3;
  return n * 60e3;
}

function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${pad2(m)}:${pad2(sec)}` : `${m}:${pad2(sec)}`;
}

function fmtRuntime(ms) {
  if (ms == null || ms < 0) return "–";
  const mins = Math.floor(ms / 60000);
  return `${Math.floor(mins / 60)}h ${pad2(mins % 60)}min`;
}

const CSS = `
:host {
  --atc-accent: #5fd19b;
  --atc-warn: #f0b54a;
  --atc-pause: #7aa7ff;
  --atc-track: color-mix(in srgb, var(--primary-text-color, #fff) 11%, transparent);
  --atc-hover: color-mix(in srgb, var(--primary-text-color, #fff) 4%, transparent);
}
ha-card { padding: 20px 22px 22px; overflow: hidden; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.title { font-size: 1.25rem; font-weight: 600; color: var(--primary-text-color); }
.count {
  font-size: .78rem; font-weight: 600; padding: 4px 11px; border-radius: 999px;
  background: color-mix(in srgb, var(--atc-accent) 16%, transparent); color: var(--atc-accent);
}
.appl { --c: var(--atc-accent); cursor: pointer; border-radius: 16px; padding: 10px; margin: 0 -10px; transition: background .2s; }
.appl:hover { background: var(--atc-hover); }
.ahead { display: flex; align-items: center; gap: 12px; }
.ic {
  flex: none; width: 40px; height: 40px; border-radius: 12px;
  display: flex; align-items: center; justify-content: center;
  color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent);
  transition: color .3s, background .3s;
}
.ic ha-icon { --mdc-icon-size: 22px; }
.names { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.name { font-weight: 600; font-size: 1rem; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.model { font-size: .8rem; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pill {
  flex: none; font-size: .75rem; font-weight: 600; padding: 4px 11px 4px 9px; border-radius: 999px;
  color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); white-space: nowrap;
  max-width: 45%; overflow: hidden; text-overflow: ellipsis;
}
.pill::before {
  content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%;
  background: currentColor; margin-right: 6px; vertical-align: 1px; animation: pulse 1.6s ease-in-out infinite;
}
.appl.paused .pill::before { animation: none; }

.gauge { position: relative; }
.gauge svg { width: 100%; height: 100%; display: block; overflow: visible; }
.gauge path { fill: none; stroke-linecap: round; }
.track { stroke: var(--atc-track); }
.fg { stroke: var(--c); transition: stroke-dasharray .8s ease, stroke .3s, opacity .3s; }
.center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.cd { font-weight: 700; color: var(--primary-text-color); font-variant-numeric: tabular-nums; line-height: 1.1; }
.sub { color: var(--secondary-text-color); }
.appl.done .cd { animation: pulse 1.2s ease-in-out infinite; }

/* hero (single appliance) */
.big { width: 190px; height: 190px; margin: 12px auto -16px; }
.big path { stroke-width: 7; }
.big .cd { font-size: 2.4rem; }
.big .sub { font-size: .95rem; margin-top: 6px; }
.rows { display: flex; flex-direction: column; gap: 16px; margin-top: 4px; }
.row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; font-size: 1rem; }
.row .l { color: var(--primary-text-color); }
.row .v { color: var(--secondary-text-color); font-variant-numeric: tabular-nums; text-align: right; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar { height: 8px; border-radius: 4px; background: var(--atc-track); overflow: hidden; margin-top: 10px; }
.fill { height: 100%; width: 0; border-radius: 4px; background: var(--c); transition: width .8s ease, background .3s; }

/* compact (several appliances) */
.list { display: flex; flex-direction: column; gap: 4px; }
.compact { display: grid; grid-template-columns: 86px 1fr; gap: 16px; align-items: center; }
.small { width: 86px; height: 86px; }
.small path { stroke-width: 9; }
.small .cd { font-size: 1.05rem; }
.small .cd.long { font-size: .88rem; }
.small .sub { font-size: .7rem; margin-top: 2px; }
.detail { min-width: 0; }
.compact .ic { width: 32px; height: 32px; border-radius: 10px; }
.compact .ic ha-icon { --mdc-icon-size: 18px; }
.compact .ahead { gap: 10px; }
.line { font-size: .9rem; color: var(--secondary-text-color); margin-top: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.compact .bar { height: 6px; margin-top: 8px; }
.stats { display: flex; justify-content: space-between; gap: 8px; font-size: .78rem; color: var(--secondary-text-color); margin-top: 6px; font-variant-numeric: tabular-nums; }
.sep { height: 1px; background: var(--atc-track); margin: 12px 0; }

/* idle */
.idle-msg { color: var(--secondary-text-color); font-size: .95rem; margin-bottom: 14px; display: flex; align-items: center; gap: 8px; }
.idle-msg ha-icon { --mdc-icon-size: 18px; color: var(--atc-accent); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip {
  display: flex; align-items: center; gap: 8px; padding: 6px 12px 6px 8px; border-radius: 999px;
  background: var(--atc-track); font-size: .85rem; cursor: pointer; color: var(--primary-text-color);
}
.chip ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
.chip .s { color: var(--secondary-text-color); }
/* idle_style: icons */
ha-card.idle-icons { padding: 12px 16px; }
.head.idle-head { margin-bottom: 0; }
.glyphs { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; flex: 1 1 auto; min-width: 0; }
.glyph {
  width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: var(--atc-track); cursor: pointer;
}
.glyph:hover { background: color-mix(in srgb, var(--atc-accent) 18%, transparent); }
.glyph ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }

/* idle_style: gauge */
.idle-gauges { display: flex; flex-wrap: wrap; gap: 16px; justify-content: center; }
.idle-gauges .appl { flex: 1 1 200px; max-width: 320px; cursor: pointer; }
.idle-gauges .fg { opacity: 1; }
.pill:empty { display: none; }
.idle-gauges .cd { color: var(--c); text-transform: capitalize; }

@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
`;

class ApplianceTimerCard extends HTMLElement {
  static getStubConfig() {
    return { title: "Appliances", appliances: [{ name: "Dishwasher", icon: "mdi:dishwasher", timer: "timer.dishwasher_timer" }] };
  }

  setConfig(config) {
    if (!config || !Array.isArray(config.appliances) || !config.appliances.length)
      throw new Error('Define at least one appliance under "appliances:"');
    config.appliances.forEach((a, i) => {
      if (!a.program && !a.timer) throw new Error(`Appliance ${i + 1}: set "program" or "timer"`);
    });
    this._config = { title: "Appliances", layout: "auto", hide_when_idle: false, idle_style: "full", warn_minutes: 5, ...config };
    this._key = null;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() {
    clearInterval(this._iv);
    this._iv = setInterval(() => this._anyRunning && this._render(), 1000);
  }
  disconnectedCallback() { clearInterval(this._iv); }

  getCardSize() { return this._anyRunning ? 2 + 3 * this._runCount : 2; }
  getGridOptions() { return { columns: 12, min_columns: 6 }; }

  _fmt(s) {
    if (!s) return null;
    return this._hass.formatEntityState ? this._hass.formatEntityState(s) : s.state;
  }

  _info(a, now) {
    const st = (id) => (id ? this._hass.states[id] : undefined);
    const base = { program: this._fmt(st(a.program)), status: this._fmt(st(a.status)), energy: this._fmt(st(a.energy)) };

    if (a.timer) {
      const t = st(a.timer);
      if (!t) return { running: false, idleText: "Not found" };
      const running = t.state === "active" || t.state === "paused";
      const dur = parseDur(t.attributes.duration);
      const end = t.state === "active" && t.attributes.finishes_at ? new Date(t.attributes.finishes_at) : null;
      const remaining = end ? end - now : parseDur(t.attributes.remaining);
      const elapsed = dur != null && remaining != null ? dur - Math.max(0, remaining) : null;
      return {
        ...base, running, paused: t.state === "paused", end, remaining, elapsed,
        progress: dur ? elapsed / dur : null,
        program: base.program, idleText: this._fmt(t), entity: a.timer,
      };
    }

    const p = st(a.program);
    if (!p) return { running: false, idleText: "Not found" };
    const idle = (a.idle_states || ATC_IDLE).map((x) => String(x).toLowerCase());
    const running = !idle.includes(String(p.state).toLowerCase());
    const start = new Date(p.last_changed);
    let end = parseEnd(st(a.end), now);
    const remSensor = parseRemaining(st(a.remaining));
    if (!end && remSensor != null) end = new Date(now.getTime() + remSensor);
    const remaining = end ? end - now : null;
    const elapsed = now - start;
    const total = end ? end - start : null;
    return {
      ...base, running, paused: false, end, remaining, elapsed,
      progress: total > 0 ? elapsed / total : null,
      idleText: this._fmt(p), entity: a.program,
    };
  }

  _arc() {
    return `<svg viewBox="0 0 100 100"><path class="track" d="${ATC_ARC}" pathLength="100"/><path class="fg" data-f="arc" d="${ATC_ARC}" pathLength="100" stroke-dasharray="0 100"/></svg>`;
  }

  _head(a) {
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    return `<div class="ahead">
      <div class="ic"><ha-icon icon="${esc(a.icon || "mdi:power-plug")}"></ha-icon></div>
      <div class="names"><span class="name">${esc(a.name || "Appliance")}</span>${a.model ? `<span class="model">${esc(a.model)}</span>` : ""}</div>
      <span class="pill" data-f="pill"></span>
    </div>`;
  }

  _heroHtml(a, i) {
    return `<div class="appl hero" data-i="${i}">
      ${this._head(a)}
      <div class="gauge big">${this._arc()}<div class="center"><div class="cd" data-f="cd"></div><div class="sub" data-f="sub"></div></div></div>
      <div class="rows">
        <div class="row" data-r="program"><span class="l">Program</span><span class="v" data-f="program"></span></div>
        <div><div class="row"><span class="l">Progress</span><span class="v" data-f="pct"></span></div><div class="bar"><div class="fill" data-f="fill"></div></div></div>
        <div class="row"><span class="l">Runtime</span><span class="v" data-f="runtime"></span></div>
        ${a.energy ? `<div class="row"><span class="l">Energy this program</span><span class="v" data-f="energy"></span></div>` : ""}
      </div>
    </div>`;
  }

  _compactHtml(a, i) {
    return `<div class="appl compact" data-i="${i}">
      <div class="gauge small">${this._arc()}<div class="center"><div class="cd" data-f="cd"></div><div class="sub" data-f="sub2"></div></div></div>
      <div class="detail">
        ${this._head(a)}
        <div class="line" data-f="line"></div>
        <div class="bar"><div class="fill" data-f="fill"></div></div>
        <div class="stats"><span data-f="pct"></span><span data-f="ends"></span></div>
      </div>
    </div>`;
  }

  _build(items, running, hero) {
    const c = this._config;
    const head = c.title
      ? `<div class="head"><span class="title">${c.title}</span>${running.length ? `<span class="count">${running.length} running</span>` : ""}</div>`
      : "";
    let body;
    if (!running.length && c.idle_style === "icons") {
      const glyphs = `<div class="glyphs">${items.map(({ a, i }) =>
        `<div class="glyph" data-i="${i}" title="${a.name || "Appliance"}"><ha-icon icon="${a.icon || "mdi:power-plug"}"></ha-icon></div>`).join("")}</div>`;
      const top = c.title ? `<div class="head idle-head"><span class="title">${c.title}</span>${glyphs}</div>` : glyphs;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card class="idle-icons">${top}</ha-card>`;
      this._bindClicks();
      return;
    }
    if (!running.length && c.idle_style === "gauge") {
      body = `<div class="idle-gauges">${items.map(({ a, i }) => `<div class="appl hero" data-i="${i}" style="--c:${a.idle_color || c.idle_color || "var(--error-color, #f44336)"}">
        ${this._head(a)}
        <div class="gauge big"><svg viewBox="0 0 100 100"><path class="track" d="${ATC_ARC}" pathLength="100"/><path class="fg" d="${ATC_ARC}" pathLength="100" stroke-dasharray="100 100"/></svg><div class="center"><div class="cd" data-f="idle"></div></div></div>
      </div>`).join("")}</div>`;
    } else if (!running.length) {
      body = `<div class="idle-msg"><ha-icon icon="mdi:check-circle-outline"></ha-icon>Nothing running</div>
        <div class="chips">${items.map(({ a, i }) =>
          `<div class="chip" data-i="${i}"><ha-icon icon="${a.icon || "mdi:power-plug"}"></ha-icon><span>${a.name || "Appliance"}</span><span class="s" data-f="idle"></span></div>`).join("")}</div>`;
    } else if (hero) {
      body = running.map(({ a, i }) => this._heroHtml(a, i)).join('<div class="sep"></div>');
    } else {
      body = `<div class="list">${running.map(({ a, i }) => this._compactHtml(a, i)).join('<div class="sep"></div>')}</div>`;
    }
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card>${head}${body}</ha-card>`;
    this._bindClicks();
  }

  _bindClicks() {
    this.shadowRoot.querySelectorAll("[data-i]").forEach((el) =>
      el.addEventListener("click", () => {
        const a = this._config.appliances[+el.dataset.i];
        const entityId = a.timer || a.program;
        this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
      })
    );
  }

  _render() {
    if (!this._hass || !this._config || !this.shadowRoot) return;
    const c = this._config, now = new Date();
    const lang = this._hass.locale?.language || this._hass.language;
    const items = c.appliances.map((a, i) => ({ a, i, info: this._info(a, now) }));
    const running = items.filter((x) => x.info.running);
    this._anyRunning = running.length > 0;
    this._runCount = running.length;
    const hero = c.layout === "hero" || (c.layout === "auto" && running.length === 1);

    this.style.display = c.hide_when_idle && !running.length && !this.editMode ? "none" : "";

    const key = `${hero}|${running.map((x) => x.i).join(",")}`;
    if (key !== this._key) { this._build(items, running, hero); this._key = key; }

    const set = (root, f, v) => root.querySelectorAll(`[data-f="${f}"]`).forEach((el) => { el.textContent = v ?? ""; });

    if (!running.length) {
      items.forEach(({ i, info }) => {
        const el = this.shadowRoot.querySelector(`.chip[data-i="${i}"], .idle-gauges .appl[data-i="${i}"]`);
        if (el) {
          const a = c.appliances[i];
          set(el, "idle", a.idle_label || info.idleText);
          set(el, "pill", info.status || "");
        }
        const g = this.shadowRoot.querySelector(`.glyph[data-i="${i}"]`);
        if (g) g.title = `${c.appliances[i].name || "Appliance"}: ${info.idleText}`;
      });
      return;
    }

    for (const { a, i, info } of running) {
      const root = this.shadowRoot.querySelector(`.appl[data-i="${i}"]`);
      if (!root) continue;
      const rem = info.remaining;
      const endTxt = info.end ? info.end.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) : null;
      let color = a.color || "var(--atc-accent)", cd, sub, sub2, done = false;

      if (info.paused) {
        color = "var(--atc-pause)"; cd = fmtClock(rem ?? 0); sub = "paused"; sub2 = "paused";
      } else if (rem != null && rem > 0) {
        cd = fmtClock(rem); sub = endTxt ? `ends ${endTxt}` : "remaining"; sub2 = "left";
        if (rem < c.warn_minutes * 60000) color = "var(--atc-warn)";
      } else if (rem != null) {
        cd = "0:00"; sub = "finishing"; sub2 = "finishing"; done = true; color = "var(--atc-warn)";
      } else {
        cd = fmtClock(info.elapsed); sub = "elapsed"; sub2 = "elapsed";
      }

      const pct = info.progress != null ? Math.min(100, Math.max(0, info.progress * 100)) : done ? 100 : null;
      root.style.setProperty("--c", color);
      root.classList.toggle("paused", !!info.paused);
      root.classList.toggle("done", done);

      const arc = root.querySelector('[data-f="arc"]');
      if (arc) {
        arc.setAttribute("stroke-dasharray", `${pct ?? 0} 100`);
        arc.style.opacity = pct && pct > 0.5 ? 1 : 0;
      }
      const fill = root.querySelector('[data-f="fill"]');
      if (fill) fill.style.width = `${pct ?? 0}%`;

      set(root, "cd", cd);
      root.querySelectorAll('[data-f="cd"]').forEach((el) => el.classList.toggle("long", cd.length > 5));
      set(root, "sub", sub);
      set(root, "sub2", sub2);
      set(root, "pill", info.status || (info.paused ? "Paused" : "Running"));
      set(root, "pct", pct != null ? `${Math.round(pct)} %` : "–");
      set(root, "runtime", fmtRuntime(info.elapsed));
      set(root, "energy", info.energy ?? "–");
      set(root, "ends", endTxt ? `ends ${endTxt}` : "");
      set(root, "line", info.program || (info.paused ? "Paused" : "Running"));
      set(root, "program", info.program || "–");
      const prow = root.querySelector('[data-r="program"]');
      if (prow) prow.style.display = info.program ? "" : "none";
    }
  }
}

if (!customElements.get("appliance-timer-card")) {
  customElements.define("appliance-timer-card", ApplianceTimerCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "appliance-timer-card",
    name: "Appliance Timer Card",
    description: "Live countdown gauge for running appliances",
  });
  console.info(`%c APPLIANCE-TIMER-CARD %c v${ATC_VERSION} `, "background:#5fd19b;color:#111;font-weight:700", "");
}
