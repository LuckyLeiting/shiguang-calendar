import { html, css } from 'lit';
import { SunPanelPageElement } from '@sun-panel/micro-app';
import { WEEK_NAMES, getDayLabel, solarToLunar, TERM_NAMES, SOLAR_FESTIVALS, LUNAR_FESTIVALS } from '../utils/lunar.js';
import { datePicker } from './datePicker.js';
import { eventIcon } from './eventIcon.js';
import { buildTimeline, daysUntil, urgencyColor, nextOccurrence, formatDate, parseDate } from '../utils/events.js';
import { createStore } from '../utils/store.js';

/** 设置页保存后广播 */
const CONFIG_EVENT = 'calendar:config-saved';
const festivals = new Set([...SOLAR_FESTIVALS, ...LUNAR_FESTIVALS].map(f => f.name));
function labelKind(label) {
  if (TERM_NAMES.includes(label)) return 'term';
  return festivals.has(label) ? 'festival' : '';
}

export class MainPage extends SunPanelPageElement {
  static properties = {
    now: { state: true },
    monthOffset: { state: true },
    timeline: { state: true },
    selected: { state: true },
    loading: { state: true },
  };

  constructor() {
    super();
    this.now = new Date();
    this.monthOffset = 0;
    this.timeline = [];
    this.selected = null;
    this.loading = true;
    this._db = null;
    this._onSaved = null;
  }

  async onInitialized(param) {
    this._jumpParam = this.spCtx?.customParam ?? param?.customParam ?? {};
    const { target, label } = this._jumpParam;
    if (Array.isArray(target) && target.length === 3 && target.every(Number.isInteger)) {
      this._go(new Date(...target), label);
    }
    this._db = createStore(this.spCtx, { node: 'events', prefix: 'sp:calendarTerms:' });
    this._onSaved = () => this._load();
    try {
      window.addEventListener(CONFIG_EVENT, this._onSaved);
    } catch {
      /* 非浏览器环境 */
    }
    await this._load();
  }

  onDisconnected() {
    this._timer && this.spCtx?.api?.timer?.clearInterval(this._timer);
    try {
      window.removeEventListener(CONFIG_EVENT, this._onSaved);
    } catch {
      /* ignore */
    }
  }

  async _load() {
    const db = this._db || createStore(this.spCtx, { node: 'events', prefix: 'sp:calendarTerms:' });
    const { values } = await db.readMany(['list','settings']);
    const list = values.list || [];
    this._events = Array.isArray(list) ? list.filter(e => e.type !== 'rest' || values.settings?.showRoster !== false) : [];
    if (values.settings?.showRoster === false && this.selected?.label === '休息日') this.selected = null;
    this.timeline = buildTimeline({
      events: this._events,
      includeFestivals: this._jumpParam?.includeFestivals ?? true,
      includeTerms: this._jumpParam?.includeTerms ?? true,
      today: new Date(this.now.getFullYear(), this.now.getMonth(), this.now.getDate()),
    });
    this.loading = false;
  }

  _openConfig() {
    this.spCtx?.api?.window?.open?.({
      componentName: 'calendar-config',
      title: '日历设置',
      windowConfig: { width: 780, height: 720, resize: true },
    });
  }

  _cells() {
    const base = new Date(this.now.getFullYear(), this.now.getMonth() + this.monthOffset, 1);
    const y = base.getFullYear();
    const m = base.getMonth();
    const startPad = base.getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const rows = Math.ceil((startPad + days) / 7);
    const today = this.now;
    // 按所查看月份的月初计算，避免历史月份被今天的倒计时过滤掉。
    const anniversaries = new Map();
    for (const event of this._events || []) {
      if (!event?.title) continue;
      const date = nextOccurrence(event, base);
      if (!date || date.getFullYear() !== y || date.getMonth() !== m) continue;
      if (!anniversaries.has(+date)) anniversaries.set(+date, []);
      anniversaries.get(+date).push(event);
    }
    const out = [];
    for (let i = 0; i < rows * 7; i++) {
      const d = new Date(y, m, i - startPad + 1);
      const inMonth = d.getMonth() === m;
      out.push({
        anniversaries: anniversaries.get(+d) || [],
        day: d.getDate(),
        inMonth,
        date: d,
        isToday:
          d.getFullYear() === today.getFullYear() &&
          d.getMonth() === today.getMonth() &&
          d.getDate() === today.getDate(),
        label: inMonth ? getDayLabel(d.getFullYear(), d.getMonth() + 1, d.getDate()) : '',
        lunar: inMonth ? solarToLunar(d.getFullYear(), d.getMonth() + 1, d.getDate()) : null,
      });
    }
    return { cells: out, rows };
  }

  _go(date, label) {
    this.monthOffset = (date.getFullYear() - this.now.getFullYear()) * 12 + date.getMonth() - this.now.getMonth();
    const cell = this._cells().cells.find(c => c.inMonth && c.day === date.getDate());
    if (cell) this._select(cell, label);
  }

  _select(cell, label) {
    this.selected = {
      date: cell.date,
      lunar: cell.lunar,
      label: label || this.timeline.filter(i => +i.date === +cell.date).map(i => i.title).join(' · ') || cell.label,
      days: daysUntil(new Date(cell.date.getFullYear(), cell.date.getMonth(), cell.date.getDate())),
    };
  }

  render() {
    const base = new Date(this.now.getFullYear(), this.now.getMonth() + this.monthOffset, 1);
    const { cells, rows } = this._cells();
    const sel = this.selected;
    const names = cells.find(c => sel && +c.date === +sel.date)?.anniversaries || [];
    return html`
      <div class="wrap">
        <div class="cal-panel">
          <div class="cal-head">
            <div class="ym">
              <b>${base.getFullYear()}年${base.getMonth() + 1}月</b>
              <span>${this.now.getMonth() === base.getMonth() && this.now.getFullYear() === base.getFullYear() ? '本月' : ''}</span>
            </div>
            <div class="nav">
              <div class="jump-label">跳转 ${datePicker(formatDate(sel?.date || (this.monthOffset ? base : this.now)), value => this._go(parseDate(value)))}</div>
              <button @click=${() => { this.selected = null; this.monthOffset--; }}>‹</button>
              <button @click=${() => this._go(new Date())}>今天</button>
              <button @click=${() => { this.selected = null; this.monthOffset++; }}>›</button>
            </div>
          </div>

          <div class="week">
            ${WEEK_NAMES.map((w, i) => html`<span class=${i === 0 || i === 6 ? 'end' : ''}>周${w}</span>`)}
          </div>
          <div class="grid" style="grid-template-rows: repeat(${rows}, minmax(0, 1fr));">
            ${cells.map(
    (c) => html`<button
                class="cell ${c.inMonth ? '' : 'dim'} ${c.isToday ? 'today' : ''} ${sel && sel.date.getTime() === c.date.getTime() ? 'sel' : ''}"
                @click=${() => c.inMonth && this._select(c)}
              >
                <span class="num">${c.day}</span>
                ${!c.anniversaries.length || labelKind(c.label) ? html`<span class="lbl ${labelKind(c.label)}">${c.label}</span>` : ''}
                ${c.anniversaries.length ? html`<span class="ann ${c.anniversaries[0].type}" title=${c.anniversaries.map(e => e.title).join(' · ')}>${c.anniversaries[0].title}${c.anniversaries.length > 1 ? ` +${c.anniversaries.length - 1}` : ''}</span>` : ''}
              </button>`,
  )}
          </div>

          <div class="detail">
            ${sel
    ? html`<span class="d-date">${sel.date.getMonth() + 1}月${sel.date.getDate()}日 · 周${WEEK_NAMES[sel.date.getDay()]}</span>
                  <span class="d-lunar">${sel.lunar ? `${sel.lunar.lYear}年 ${sel.lunar.monthName}${sel.lunar.dayName}` : ''}</span>
                  ${names.length ? html`<span class="ann-detail">${names.map(e => html`<span class=${e.type}>${e.title}</span>`)}</span>` : html`<span class="d-label">${sel.label || ''}</span>`}`
    : html`<span class="d-lunar">点选日期查看农历</span>`}
          </div>
        </div>

        <aside class="side">
          <div class="side-head">
            <h2>即将到来</h2>
            <button class="link" @click=${this._openConfig}>编辑事件</button>
          </div>
          <div class="list">
            ${this.loading
    ? html`<p class="muted">载入中…</p>`
    : this.timeline.slice(0, 12).map(
      (i) => html`<div class="item ${sel && +sel.date === +i.date ? 'active' : ''}" role="button" tabindex="0" @click=${() => this._go(i.date, i.title)} @keydown=${ev => { if (ev.key === 'Enter') this._go(i.date, i.title); }} style="cursor:pointer;--accent:${urgencyColor(i.days)}">
                    <span class="emoji">${eventIcon(i)}</span>
                    <div class="meta">
                      <span class="t">${i.title}</span>
                      <span class="s">${i.calendar === 'lunar'
    ? `农历${solarToLunar(i.date.getFullYear(), i.date.getMonth() + 1, i.date.getDate()).text} · ${i.date.getMonth() + 1}月${i.date.getDate()}日`
    : `${i.date.getMonth() + 1}月${i.date.getDate()}日`}${i.isFestival ? ' · 节日' : ''}</span>
                    </div>
                    <span class="days">${i.days === 0 ? '今天' : html`${i.days}<i>天</i>`}</span>
                  </div>`,
    )}
            ${!this.loading && !this.timeline.length ? html`<p class="muted">暂无倒计时</p>` : ''}
          </div>
        </aside>
      </div>
    `;
  }

  static styles = css`
    :host {
      display: block;
      height: 100%;
      color: #15171a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
    }
    .wrap {
      height: 100%;
      box-sizing: border-box;
      padding: 16px 18px;
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(240px, 1fr);
      gap: 14px;
      overflow: hidden;
    }
    .cal-panel,
    .side {
      background: rgba(255, 255, 255, 0.74);
      border: 1px solid rgba(0, 0, 0, 0.06);
      border-radius: 14px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .cal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
    }
    .ym b {
      font-size: 15px;
      font-weight: 600;
    }
    .ym span {
      font-size: 11px;
      color: #0ea5e9;
      margin-left: 6px;
    }
    .nav {
      display: flex;
      gap: 4px;
    }
    .nav button {
      border: 1px solid rgba(0, 0, 0, 0.1);
      background: #fff;
      border-radius: 8px;
      font-size: 12px;
      padding: 3px 9px;
      cursor: pointer;
      color: rgba(0, 0, 0, 0.6);
    }
    .nav button:hover {
      color: #0ea5e9;
      border-color: #0ea5e9;
    }
    .week {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      font-size: 11px;
      color: rgba(0, 0, 0, 0.4);
      text-align: center;
      margin-bottom: 4px;
    }
    .week .end {
      color: rgba(0, 0, 0, 0.55);
    }
    .grid {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      grid-template-rows: repeat(6, 1fr);
      gap: 2px;
      min-height: 0;
    }
    .cell {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      border: none;
      background: transparent;
      border-radius: 8px;
      cursor: pointer;
      padding: 0;
      min-height: 0;
      color: inherit;
    }
    .cell:hover {
      background: rgba(14, 165, 233, 0.08);
    }
    .cell .num {
      font-size: 14px;
      font-weight: 500;
    }
    .cell .lbl {
      font-size: 10px;
      color: rgba(0, 0, 0, 0.42);
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .cell.dim {
      opacity: 0.28;
      cursor: default;
    }
    .cell.today .num {
      color: #0ea5e9;
      font-weight: 600;
    }
    .cell.today {
      background: rgba(14, 165, 233, 0.1);
    }
    .cell.sel {
      outline: 2px solid #0ea5e9;
      background: #d9f2ff;
      color: #075985;
    }
    .detail {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid rgba(0, 0, 0, 0.07);
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      min-height: 22px;
    }
    .d-date {
      font-weight: 600;
    }
    .d-lunar {
      color: rgba(0, 0, 0, 0.55);
    }
    .d-label {
      margin-left: auto;
      color: #0ea5e9;
    }
    .side-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .side-head h2 {
      font-size: 13px;
      margin: 0;
      font-weight: 600;
    }
    .link {
      border: none;
      background: transparent;
      color: #0ea5e9;
      font-size: 11.5px;
      cursor: pointer;
      padding: 2px 4px;
    }
    .list {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-height: 0;
      scrollbar-width: thin;
      scrollbar-color: rgba(0, 0, 0, 0.18) transparent;
      padding-right: 2px;
    }
    .list::-webkit-scrollbar {
      width: 4px;
    }
    .list::-webkit-scrollbar-thumb {
      background: rgba(0, 0, 0, 0.16);
      border-radius: 4px;
    }
    .item {
      position: relative;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 6px 6px 10px;
      border-radius: 8px;
    }
    .item:hover {
      background: rgba(0, 0, 0, 0.03);
    }
    .item::before {
      content: '';
      position: absolute;
      left: 0;
      top: 8px;
      bottom: 8px;
      width: 2px;
      border-radius: 2px;
      background: var(--accent);
    }
    .emoji {
      font-size: 14px;
    }
    .meta {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .t {
      font-size: 12.5px;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .s {
      font-size: 10.5px;
      color: rgba(0, 0, 0, 0.42);
    }
    .days {
      font-size: 15px;
      font-weight: 600;
      color: var(--accent);
      flex: none;
    }
    .days i {
      font-size: 10px;
      font-style: normal;
      margin-left: 1px;
      opacity: 0.75;
    }
    .muted {
      font-size: 12px;
      color: rgba(0, 0, 0, 0.42);
    }
    .wrap {
      color: #f3f7ff; color-scheme: dark;
      background: linear-gradient(125deg,rgba(11,37,65,.58),rgba(32,23,61,.60));
      -webkit-backdrop-filter: blur(28px) saturate(135%);
      backdrop-filter: blur(28px) saturate(135%);
      text-shadow: 0 1px 3px #07122566;
    }
    .cal-panel, .side {
      background: linear-gradient(150deg,#ffffff0e,#ffffff05);
      backdrop-filter: blur(18px); border-color: #ffffff1c;
      box-shadow: inset 0 1px #ffffff09, 0 8px 24px #080b201a;
    }
    .nav button { color:#e6efff; background:#ffffff0d; border-color:#ffffff24; }
    .nav button:hover,.item:hover,.cell:not(.dim):not(.sel):hover { background:#ffffff15; color:white; }
    .week,.cell .lbl,.d-lunar,.s,.muted {color:#bacce2; font-size:11.5px;}
    .week .end {color:#dbcbff;}
    .ym span,.link,.d-label,.cell.today .num {color:#82e4ff;}
    .cell {gap:4px; border-radius:12px; position:relative;}
    .cell.today { background:transparent; }
    .cell {isolation:isolate; min-width:0;}
    .cell.today .num {position:relative;}
    .cell.today .num::after {content:''; position:absolute; left:50%; transform:translateX(-50%); bottom:calc(100% + 2px); width:4px; height:4px; border-radius:50%; background:#82e4ff;}
    .cell.sel {color:white; outline:none; background:transparent;}
    .cell.sel::before {content:''; position:absolute; inset:0; margin:auto; z-index:-1; pointer-events:none; width:min(56px,100%); height:min(52px,100%); border-radius:11px; background:linear-gradient(150deg,#398ac766,#7365d05c); box-shadow:inset 0 0 0 1px #91dcffb3;}
    .cell.sel:focus-visible::before {outline:2px solid #b8eaff;}
    .cell .lbl.term,.cell .lbl.festival {font-size:12px; font-weight:700; padding:1px 4px; box-sizing:border-box; border-radius:5px;}
    .cell .lbl.term {color:#83f6cf; background:#27cb951c;}
    .cell .lbl.festival {color:#ffda84; background:#ffb3331c;}
    .detail {border-color:#ffffff21; flex-wrap:wrap; max-height:80px; overflow:auto;}
    .ann-detail {color:#ffadd4; overflow-wrap:anywhere; margin-left:auto;}
    .cal-head,.nav {flex-wrap:wrap; gap:6px;}
    .jump-label {display:flex; align-items:center; gap:5px; color:#bacce2; font-size:12px;}
    .jump-date {font:inherit; color:#f3f7ff; background:#ffffff0d; border:1px solid #ffffff24; border-radius:8px; padding:3px 5px;}
    .ann-detail {display:flex; gap:8px; flex-wrap:wrap;}
    .cell:has(.lbl):has(.ann) {gap:1px;}
    .cell.sel:has(.lbl):has(.ann)::before {height:min(64px,100%);width:min(72px,100%);}
    .cell .ann.anniversary,.ann-detail .anniversary {color:#d6b4ff; background:#9759fb30;}
    .cell .ann.custom,.ann-detail .custom {color:#90daff; background:#228be833;}
    .cell .ann.reminder,.ann-detail .reminder {color:#ffab87; background:#ff69462b;}
    .cell .ann.payday,.ann-detail .payday {color:#ffe999;background:#c98c213b;}
    .cell .ann.rest,.ann-detail .rest {color:#c5f78a; background:#84c53429;}
    .cell .ann {max-width:96%; box-sizing:border-box; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; color:#ffb2d9; background:#fc579f26; border-radius:5px; font-size:11.5px; line-height:16px; font-weight:700; padding:0 3px;}
    .list {scrollbar-color:#ffffff38 transparent;}
    .list::-webkit-scrollbar-thumb {background:#ffffff38;}
    .days {color:color-mix(in srgb,var(--accent) 52%,white);}
    .item.active {background:#8ebfff1c;}
    .t {font-size:13px;}
    @media (max-width: 640px) {
      .wrap {
        grid-template-columns: 1fr;
        overflow-y: auto;
      }
    }
  `;
}
