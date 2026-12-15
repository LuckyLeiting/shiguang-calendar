import { SunPanelPageElement } from '@sun-panel/micro-app';
import { html, css } from 'lit';
import { DEFAULT_CONFIG, resolveConfig, hexToRgba } from '../utils/theme.js';
import { datePicker } from './datePicker.js';
import { EVENT_TYPES, formatDate, parseDate, nextOccurrence, daysUntil } from '../utils/events.js';
import { solarToLunar, LUNAR_MONTH_LABELS, LUNAR_DAY_LABELS } from '../utils/lunar.js';
import { createStore } from '../utils/store.js';

/** 保存后广播：卡片与已打开的主窗口收到就重读 */
const CONFIG_EVENT = 'calendar:config-saved';

const BG_MODES = [
  { value: 'transparent', label: '完全透明', desc: '不画底色，直接透出壁纸 / 卡片背景' },
  { value: 'frosted', label: '毛玻璃', desc: '半透明 + 背景模糊' },
  { value: 'solid', label: '纯色', desc: '自定义颜色与不透明度' },
];

const TEXT_MODES = [
  { value: 'auto', label: '跟随深浅色' },
  { value: 'light', label: '浅色文字' },
  { value: 'dark', label: '深色文字' },
  { value: 'custom', label: '自定义' },
];

const ACCENTS = ['#0ea5e9', '#22a06b', '#e5484d', '#f5a524', '#8b5cf6', '#ec4899', '#64748b'];

export class WidgetConfig extends SunPanelPageElement {
  static properties = {
    events: { state: true },
    bgMode: { state: true },
    bgColor: { state: true },
    bgOpacity: { state: true },
    radius: { state: true },
    textMode: { state: true },
    textColor: { state: true },
    accent: { state: true },
    showLunar: { state: true },
    includeTerms: { state: true },
    includeFestivals: { state: true },
    textShadow: { state: true },
    saving: { state: true },
    toast: { state: true },
    editing: { state: true },
    payday: { state: true },
    showRoster: { state: true },
    restDates: { state: true },
    restMonth: { state: true },
    loading: { state: true },
  };

  constructor() {
    super();
    this.events = [];
    this.editing = new Map();
    this.restDates = new Set();
    this.restMonth = new Date();
    this.bgMode = DEFAULT_CONFIG.bgMode;
    this.bgColor = DEFAULT_CONFIG.bgColor;
    this.bgOpacity = DEFAULT_CONFIG.bgOpacity;
    this.radius = DEFAULT_CONFIG.radius;
    this.textMode = DEFAULT_CONFIG.textMode;
    this.textColor = DEFAULT_CONFIG.textColor;
    this.accent = DEFAULT_CONFIG.accent;
    this.showLunar = DEFAULT_CONFIG.showLunar;
    this.includeTerms = DEFAULT_CONFIG.includeTerms;
    this.includeFestivals = DEFAULT_CONFIG.includeFestivals;
    this.textShadow = DEFAULT_CONFIG.textShadow;
    this.saving = false;
    this.toast = '';
    this.loading = true;
    this._db = null;
  }

  onInitialized({ widgetInfo } = {}) {
    this._db = createStore(this.spCtx, { node: 'events', prefix: 'sp:calendarTerms:' });
    const cfg = resolveConfig(widgetInfo?.config);
    this.bgMode = cfg.bgMode;
    this.bgColor = cfg.bgColor;
    this.bgOpacity = cfg.bgOpacity;
    this.radius = cfg.radius;
    this.textMode = cfg.textMode;
    this.textColor = cfg.textColor;
    this.accent = cfg.accent;
    this.showLunar = cfg.showLunar;
    this.includeTerms = cfg.includeTerms ?? true;
    this.includeFestivals = cfg.includeFestivals;
    this.textShadow = cfg.textShadow;
    this._loadEvents();
  }

  async _loadEvents() {
    const db = this._db || createStore(this.spCtx, { node: 'events', prefix: 'sp:calendarTerms:' });
    const { values } = await db.readMany(['list', 'settings']);
    const list = values.list || [];
    const entries = Array.isArray(list) ? list : [];
    this.restDates = new Set(entries.filter(e => e.type === 'rest').map(e => e.date));
    // 老版本没有开关：有排休记录时默认打开；手动关闭后仍保留历史。
    this.showRoster = values.settings?.showRoster ?? (this.restDates.size > 0);
    const existing = entries.find(e => e.type === 'payday');
    const legacy = !existing && entries.find(e => e.type === 'custom' && e.monthly && e.calendar !== 'lunar' && e.title === '发工资啦');
    this.payday = existing || {id:'salary-payday',type:'payday',title:'发工资啦',emoji:'💰',enabled:!!legacy,day:legacy ? Number(legacy.date.slice(-2)) : 20, weekends:false};
    this.events = entries.filter(e => e.type !== 'rest' && e.type !== 'payday' && e !== legacy).map(e => ({ ...e }));
    this.loading = false;
  }

  _notify(msg) {
    this.toast = msg;
    this.requestUpdate();
    setTimeout(() => {
      this.toast = '';
      this.requestUpdate();
    }, 2200);
  }

  _uid() {
    return `e${Date.now().toString(36)}${Math.floor(Math.random() * 999).toString(36)}`;
  }

  _setCalendar(e, cal) {
    if (cal === 'lunar') {
      const d = parseDate(e.date) || new Date();
      const l = solarToLunar(d.getFullYear(), d.getMonth() + 1, d.getDate());
      this._updateEvent(e.id, { calendar: 'lunar', lMonth: l.lMonth, lDay: l.lDay, yearly: true, monthly: false });
    } else {
      this._updateEvent(e.id, { calendar: 'solar' });
    }
  }

  _addEvent(type = 'birthday') {
    const id = this._uid();
    this.editing = new Map(this.editing).set(id, null);
    this.events = [
      ...this.events,
      {
        id,
        title: type === 'birthday' ? '我的生日' : EVENT_TYPES[type].label,
        date: formatDate(new Date()),
        type,
        calendar: 'solar',
        yearly: type !== 'rest',
        emoji: EVENT_TYPES[type]?.emoji || '📌',
      },
    ];
  }

  _updateEvent(id, patch) {
    this.events = this.events.map((e) => (e.id === id ? { ...e, ...patch } : e));
  }

  _removeEvent(id) {
    // 两步确认，避免误删生日这类长期事件（不用 window.confirm，弹窗在微应用里常被拦）
    if (this._pendingDel === id) {
      this.events = this.events.filter((e) => e.id !== id);
      this._pendingDel = null;
      clearTimeout(this._delTimer);
      return;
    }
    this._pendingDel = id;
    clearTimeout(this._delTimer);
    this._delTimer = setTimeout(() => {
      this._pendingDel = null;
      this.requestUpdate();
    }, 3000);
  }

  async handleSave(close = true) {
    this.saving = true;
    try {
      // 事件写入数据节点（用户级，跨卡片共享）
      if (this.events.some(e => !e.title?.trim() || !e.date)) throw new Error('请填写节日名称和日期');
      const clean = this.events
        .filter((e) => e.title && e.date)
        .map((e) => {
          const lunar = e.calendar === 'lunar';
          // 农历事件把 date 同步成「下一次的公历日期」，方便旧版本和列表排序
          const occ = nextOccurrence({ ...e, yearly: lunar ? true : !!e.yearly });
          return {
            id: e.id,
            title: e.title.trim(),
            date: lunar && occ ? formatDate(occ) : e.date,
            type: e.type || 'reminder',
            yearly: lunar || (!e.monthly && !!e.yearly),
            monthly: !lunar && !!e.monthly,
            calendar: lunar ? 'lunar' : 'solar',
            lMonth: lunar ? Number(e.lMonth) : undefined,
            lDay: lunar ? Number(e.lDay) : undefined,
            emoji: e.emoji || EVENT_TYPES[e.type]?.emoji || '📌',
          };
        });
      // 卡片配置 + 关键一步：把宿主卡片背景也设为透明
      const settings = {
        bgMode: this.bgMode,
        bgColor: this.bgColor,
        bgOpacity: Number(this.bgOpacity),
        radius: Number(this.radius),
        textMode: this.textMode,
        textColor: this.textColor,
        accent: this.accent,
        showLunar: !!this.showLunar,
        showRoster: !!this.showRoster,
        includeTerms: !!this.includeTerms,
        includeFestivals: !!this.includeFestivals,
        textShadow: !!this.textShadow,
      };

      // 存配置：登录态双写（云端 + 本机），公开模式只落本机；写入不再抛错
      const saveResult = await (
        this._db || createStore(this.spCtx, { node: 'events', prefix: 'sp:calendarTerms:' })
      ).writeMany({ list: [...clean, ...(this.payday ? [this.payday] : []), ...Array.from(this.restDates || []).sort().map(date => ({ id: `rest-${date}`, type: 'rest', date, title: '休息日', emoji: EVENT_TYPES.rest.emoji, calendar: 'solar', yearly: false }))], settings });

      let widgetSaved = true;
      try {
        await this.spCtx?.api?.widget?.save({
          widgetId: this.spCtx?.widgetInfo?.widgetId,
          gridSize: this.spCtx?.widgetInfo?.gridSize || '2x2',
          title: this.spCtx?.widgetInfo?.title || '',
          background: 'transparent',
          config: settings,
        });
      } catch {
        widgetSaved = false;
      }

      // 通知同文档里已经挂载的卡片 / 主窗口立刻重读
      try {
        window.dispatchEvent(new CustomEvent(CONFIG_EVENT));
      } catch {
        /* ignore */
      }

      let msg;
      if (saveResult.synced) {
        msg = widgetSaved ? '已保存' : '已保存（外观存在应用数据里）';
      } else if (saveResult.reason === 'error') {
        // 登录着但云端写失败：别说成公开模式，否则用户以为换设备也能看到
        msg = '已保存到本机，账号数据没同步上，稍后再点一次保存';
      } else if (saveResult.reason === 'unavailable') {
        msg = '已保存到本机（面板不支持数据节点，换设备看不到）';
      } else {
        msg = '已保存到本机（公开模式不写账号数据，换设备需重设）';
      }
      this._notify(msg);
      this.editing = new Map();
      if (close !== false) setTimeout(() => this.spCtx?.api?.window?.close?.(), 380);
    } catch (e) {
      this._notify(`保存失败：${e?.message || e}`);
    } finally {
      this.saving = false;
    }
  }

  _previewStyle() {
    let bg = 'transparent';
    let extra = '';
    if (this.bgMode === 'frosted') {
      bg = hexToRgba(this.bgColor, this.bgOpacity / 100);
      extra = 'backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);';
    } else if (this.bgMode === 'solid') {
      bg = hexToRgba(this.bgColor, this.bgOpacity / 100);
    }
    const color =
      this.textMode === 'custom'
        ? this.textColor
        : this.textMode === 'light'
          ? '#f7f7fa'
          : this.textMode === 'dark'
            ? '#15171a'
            : this.spCtx?.darkMode
              ? '#f2f2f7'
              : '#15171a';
    return `background:${bg};color:${color};border-radius:${this.radius}px;${extra}`;
  }

  _eventPreview(e) {
    const next = nextOccurrence(e);
    return next ? daysUntil(next) : null;
  }

  get _dark() {
    const ctx = this.spCtx;
    if (typeof ctx?.darkMode === 'boolean') return ctx.darkMode;
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  }

  _eventSummary(e) {
    const date = e.calendar === 'lunar' ? `农历 ${LUNAR_MONTH_LABELS[e.lMonth-1]}${LUNAR_DAY_LABELS[e.lDay-1]}` : e.date;
    const next = nextOccurrence(e);
    const n = next ? daysUntil(next) : null;
    return html`<div class="item item-row summary-event">
      <span style="font-size:22px">${e.emoji}</span>
      <div style="flex:1;min-width:90px;overflow-wrap:anywhere"><b>${e.title}</b><div class="muted">${date}${e.monthly ? ` 起 · 每月 ${Number(e.date.slice(-2))} 日` : e.yearly ? ' · 每年' : ''}</div></div>
      <span class="hint">${n === null ? '' : n < 0 ? '已过' : n ? `${n} 天后` : '今天'}</span>
      <button class="ghost edit-event" @click=${()=>{ this.editing=new Map(this.editing).set(e.id,{...e}); }}>修改</button>
    </div>`;
  }

  _cancelEdit(id) {
    const previous = this.editing.get(id);
    if (previous) this._updateEvent(id, previous);
    else this.events = this.events.filter(e=>e.id!==id);
    const next = new Map(this.editing);
    next.delete(id);
    this.editing = next;
  }

  _salarySettings() {
    const p = this.payday;
    if (!p) return '';
    const next = nextOccurrence(p);
    const change = patch => { this.payday = { ...this.payday, ...patch }; };
    return html`<section class="card">
      <div class="card-head"><h2>${p.emoji} 发工资啦</h2><label class="yearly"><input type="checkbox" .checked=${p.enabled} @change=${ev=>change({enabled:ev.target.checked})}>启用发薪日</label></div>
      ${p.enabled ? html`<div class="item-row">每月 <select class="lun" aria-label="发薪日期" @change=${ev=>change({day:Number(ev.target.value)})}>${Array.from({length:31},(_,i)=>html`<option value=${i+1} ?selected=${p.day===i+1}>${i+1}日</option>`)}</select>
      <label class="yearly"><input type="checkbox" .checked=${p.weekends} @change=${ev=>change({weekends:ev.target.checked})}>普通周末也顺延</label>
      <strong style="color:#ffe999">下次预计 ${next ? formatDate(next) : '请重新选择'}</strong></div>
      <p class="muted">遇官方放假顺延至下个工作日，补班算工作日，个人排休不影响。短月按月末计算。仅内置 2026、2027 年放假调休表，其他年份仅按周末选项估算。</p>` : ''}
    </section>`;
  }

  _restPicker() {
    const y = this.restMonth.getFullYear();
    const m = this.restMonth.getMonth();
    const days = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => formatDate(new Date(y, m, i + 1)));
    const count = days.filter(d => this.restDates.has(d)).length;
    const history = new Map();
    for (const date of [...this.restDates].sort()) {
      const key = date.slice(0,7);
      if (!history.has(key)) history.set(key, []);
      history.get(key).push(Number(date.slice(8)));
    }
    const current = formatDate(this.restMonth).slice(0,7);
    const toggle = date => {
      const picked = new Set(this.restDates);
      if (picked.has(date)) picked.delete(date);
      else picked.add(date);
      this.restDates = picked;
    };
    return html`<details class="card roster">
      <summary>每月休息日 <span>${y} 年 ${m + 1} 月 · 已选 ${count} 天</span></summary>
      <div class="rest-nav">
        <select class="lun" aria-label="排休年份" @change=${ev => { this.restMonth = new Date(Number(ev.target.value),m,1); }}>${Array.from({length:201},(_,i)=>html`<option value=${1900+i} ?selected=${1900+i===y}>${1900+i}年</option>`)}</select>
        <select class="lun" aria-label="排休月份" @change=${ev => { this.restMonth = new Date(y,Number(ev.target.value)-1,1); }}>${Array.from({length:12},(_,i)=>html`<option value=${i+1} ?selected=${i===m}>${i+1}月</option>`)}</select>
        <button @click=${() => { this.restMonth = new Date(); }}>回到本月</button>
      </div>
      <div class="rest-grid">
        ${Array.from('一二三四五六日', day => html`<span>周${day}</span>`)}
        ${days.map((date,i) => html`<button aria-label=${date} aria-pressed=${String(this.restDates.has(date))} style=${i ? '' : `grid-column:${(new Date(y,m,1).getDay()+6)%7+1}`} @click=${() => toggle(date)}>${i+1}${this.restDates.has(date) ? ' 休' : ''}</button>`)}
      </div>
      <p class="muted">点日期选休，再点取消。换月后选择保留，点右上角保存。</p>
      <details class="history"><summary>排休记录 · ${history.size} 个月</summary>
        ${history.size ? [...history].reverse().map(([key,dates])=>html`<button class="history-row" aria-current=${String(current===key)} @click=${()=>{ this.restMonth=parseDate(key+'-01'); }}><b>${key}</b><span>${dates.join('、')} 日</span><strong>${dates.length} 天</strong></button>`) : html`<p class="muted">还没有选休记录</p>`}
      </details>
    </details>`;
  }

  render() {
    return html`
      <div class="wrap dark">
        <header class="head">
          <div>
            <h1>日历倒计时</h1>
            <p>管理倒计时事件，并调整卡片外观。背景默认完全透明。</p>
          </div>
          <div class="head-right">
            <button class="primary sm" ?disabled=${this.saving || this.loading} @click=${this.handleSave}>
              ${this.saving ? '保存中…' : '保存'}
            </button>
          </div>
        </header>
        ${this.loading || !this.showRoster ? '' : this._restPicker()}
        ${this.loading ? '' : this._salarySettings()}

        <section class="card">
          <div class="card-head">
            <h2>倒计时事件</h2>
            <span class="hint">${this.events.length} 个</span>
          </div>

          ${this.loading
    ? html`<p class="muted">载入中…</p>`
    : this.events.length
      ? html`<div class="list">
                  ${this.events.map(
    (e) => !this.editing.has(e.id) ? this._eventSummary(e) : html`<div class="item">
                      <div class="item-row" style="justify-content:flex-end">
                        <button class="ghost" @click=${()=>this._cancelEdit(e.id)}>取消</button>
                        <button class="primary sm" title="保存当前所有设置并收起编辑" ?disabled=${this.saving} @click=${()=>this.handleSave(false)}>保存全部</button>
                      </div>
                      <div class="item-row">
                        <label title="输入或粘贴表情，Windows 可按 Win + 句号">图标 <input aria-label="自定义图标" style="width:3em;text-align:center;font-size:17px;padding:3px;border:1px solid #8995a688;border-radius:6px;background:transparent;color:inherit" maxlength="32" .value=${e.emoji || ''} placeholder="✨" @focus=${ev => ev.target.select()} @input=${ev => this._updateEvent(e.id, { emoji: ev.target.value })} /></label>
                        <input aria-label="节日名称" style="min-width:0;border:1px solid #8995a688;border-radius:6px;padding:6px"
                          class="title"
                          .value=${e.title}
                          placeholder="自定义节日名称"
                          @input=${(ev) => this._updateEvent(e.id, { title: ev.target.value })}
                        />
                        <button
                          class="del ${this._pendingDel === e.id ? 'confirm' : ''}"
                          title=${this._pendingDel === e.id ? '再点一次确认删除' : '删除'}
                          @click=${() => this._removeEvent(e.id)}
                        >
                          ${this._pendingDel === e.id ? '确认删除' : '×'}
                        </button>
                      </div>
                      <div class="item-row">
                        <div class="cal-switch">
                          <button
                            class=${e.calendar === 'lunar' ? '' : 'on'}
                            @click=${() => this._setCalendar(e, 'solar')}
                          >
                            公历
                          </button>
                          <button
                            class=${e.calendar === 'lunar' ? 'on' : ''}
                            @click=${() => this._setCalendar(e, 'lunar')}
                          >
                            农历
                          </button>
                        </div>
                        ${e.calendar === 'lunar'
    ? html`<select
                                class="lun"
                                .value=${String(e.lMonth || 1)}
                                @change=${(ev) => this._updateEvent(e.id, { lMonth: Number(ev.target.value) })}
                              >
                                ${LUNAR_MONTH_LABELS.map(
    (n, i) => html`<option value=${i + 1} ?selected=${Number(e.lMonth) === i + 1}>
                                    ${n}
                                  </option>`,
  )}
                              </select>
                              <select
                                class="lun"
                                .value=${String(e.lDay || 1)}
                                @change=${(ev) => this._updateEvent(e.id, { lDay: Number(ev.target.value) })}
                              >
                                ${LUNAR_DAY_LABELS.map(
    (n, i) => html`<option value=${i + 1} ?selected=${Number(e.lDay) === i + 1}>
                                    ${n}
                                  </option>`,
  )}
                              </select>`
    : datePicker(e.date, date => this._updateEvent(e.id, { date }))}
                        <select
                          class="type"
                          .value=${e.type || 'reminder'}
                          @change=${(ev) => {
    const type = ev.target.value;
    const emoji = !e.emoji || e.emoji === EVENT_TYPES[e.type]?.emoji ? EVENT_TYPES[type].emoji : e.emoji;
    const patch = { type, emoji };
    if (type === 'rest') {
      patch.yearly = false;
      patch.calendar = 'solar';
      if (e.title === EVENT_TYPES[e.type]?.label || e.title === '我的生日') patch.title = '休息日';
    }
    this._updateEvent(e.id, patch);
  }}
                        >
                          ${Object.entries(EVENT_TYPES).filter(([key]) => key !== 'rest').map(
    ([k, v]) => html`<option value=${k} ?selected=${(e.type || 'reminder') === k}>
                              ${v.emoji} ${v.label}
                            </option>`,
  )}
                        </select>
                        ${e.calendar === 'lunar'
    ? html`<span class="yearly lun-note">每年</span>`
    : html`<label class="yearly"><input type="checkbox" .checked=${!!e.yearly && !e.monthly} @change=${ev => this._updateEvent(e.id, { yearly: ev.target.checked, monthly: false })} />每年重复</label>
              <label class="yearly"><input type="checkbox" .checked=${!!e.monthly} @change=${ev => this._updateEvent(e.id, { monthly: ev.target.checked, yearly: false })} />每月重复</label>
              ${e.monthly ? html`<span class="hint">从 ${e.date} 起，每月 ${Number(e.date.slice(-2))} 日${Number(e.date.slice(-2)) > 28 ? '（无此日的月份跳过）' : ''}</span>` : ''}`}
                        ${this._eventPreview(e) != null
    ? html`<span class="left-days">${this._eventPreview(e)} 天后</span>`
    : ''}
                      </div>
                    </div>`,
  )}
                </div>`
      : html`<p class="muted">还没有事件，添加一个生日或纪念日吧。</p>`}

          <div class="add-row">
            <button class="ghost" @click=${() => this._addEvent('custom')}>＋ 自定义节日</button>
            <button class="ghost" @click=${() => this._addEvent('birthday')}>＋ 生日</button>
            <button class="ghost" @click=${() => this._addEvent('anniversary')}>＋ 纪念日</button>
            <button class="ghost" @click=${() => this._addEvent('reminder')}>＋ 重要日子</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>背景</h2><span class="hint">实时预览</span></div>
          <div class="preview-wrap">
            <div class="preview" style="${this._previewStyle()}">
              <span class="p-label">${this.includeFestivals ? '春节' : '我的生日'}</span>
              <span class="p-mid">距离目标日</span>
              <span class="p-num" style="color:${this.accent}">63<i>天</i></span>
            </div>
          </div>
          <div class="seg">
            ${BG_MODES.map(
    (m) => html`<button
                class="seg-item ${this.bgMode === m.value ? 'on' : ''}"
                @click=${() => (this.bgMode = m.value)}
              >
                <span class="seg-title">${m.label}</span>
                <span class="seg-desc">${m.desc}</span>
              </button>`,
  )}
          </div>

          ${this.bgMode !== 'transparent'
    ? html`
                <div class="field">
                  <label>底色</label>
                  <div class="row">
                    <input type="color" .value=${this.bgColor} @input=${(e) => (this.bgColor = e.target.value)} />
                    <span class="code">${this.bgColor}</span>
                  </div>
                </div>
                <div class="field">
                  <label>不透明度 <b>${this.bgOpacity}%</b></label>
                  <input type="range" min="0" max="100" .value=${String(this.bgOpacity)} @input=${(e) => (this.bgOpacity = Number(e.target.value))} />
                </div>
              `
    : html`<p class="tip">透明模式下卡片不画任何底色，文字会自动加一层柔和投影保证可读。如果壁纸太亮，建议换成深色文字或改用毛玻璃。</p>`}

          <div class="field">
            <label>圆角 <b>${this.radius}px</b></label>
            <input type="range" min="0" max="28" .value=${String(this.radius)} @input=${(e) => (this.radius = Number(e.target.value))} />
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>文字与强调色</h2></div>
          <div class="chips">
            ${TEXT_MODES.map(
    (m) => html`<button class="chip ${this.textMode === m.value ? 'on' : ''}" @click=${() => (this.textMode = m.value)}>
                ${m.label}
              </button>`,
  )}
          </div>
          ${this.textMode === 'custom'
    ? html`<div class="field">
                <label>文字颜色</label>
                <div class="row">
                  <input type="color" .value=${this.textColor} @input=${(e) => (this.textColor = e.target.value)} />
                  <span class="code">${this.textColor}</span>
                </div>
              </div>`
    : ''}
          <div class="field">
            <label>强调色</label>
            <div class="dots">
              ${ACCENTS.map(
    (c) => html`<button
                  class="dot ${this.accent === c ? 'on' : ''}"
                  style="background:${c}"
                  @click=${() => (this.accent = c)}
                ></button>`,
  )}
              <input type="color" .value=${this.accent} @input=${(e) => (this.accent = e.target.value)} />
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>显示</h2></div>
          <label class="switch">
            <input type="checkbox" .checked=${this.showLunar} @change=${(e) => (this.showLunar = e.target.checked)} />
            <span>显示农历</span>
          </label>
          <label class="switch">
            <input type="checkbox" .checked=${!!this.showRoster} @change=${ev => { this.showRoster = ev.target.checked; }} />
            <span>启用每月排休（关闭后保留记录）</span>
          </label>
          <label class="switch">
            <input type="checkbox" .checked=${this.includeFestivals} @change=${(e) => (this.includeFestivals = e.target.checked)} />
            <span>内置节日倒计时（春节、中秋、国庆等）</span>
          </label>
          <label class="switch">
            <input type="checkbox" .checked=${this.includeTerms} @change=${(e) => (this.includeTerms = e.target.checked)} />
            <span>二十四节气倒计时（立春、冬至等）</span>
          </label>
          <label class="switch">
            <input type="checkbox" .checked=${this.textShadow} @change=${(e) => (this.textShadow = e.target.checked)} />
            <span>透明背景时给文字加阴影</span>
          </label>
        </section>

        <footer class="foot">
          <button class="primary" ?disabled=${this.saving || this.loading} @click=${this.handleSave}>
            ${this.saving ? '保存中…' : '保存'}
          </button>
        </footer>

        ${this.toast ? html`<div class="toast">${this.toast}</div>` : ''}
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
      overflow-y: auto;
      box-sizing: border-box;
      padding: 18px 20px 24px;
      /* 自带底色：不依赖宿主窗口背景，避免深色窗口里深字看不见 */
      background: linear-gradient(160deg, #eef2fb 0%, #f7f1f8 100%);
    }
    .roster summary {cursor:pointer;font-size:14px;font-weight:600;}
    .roster summary span {float:right;color:#c5f78a;font-size:12px;}
    .rest-nav {display:flex;justify-content:center;gap:8px;margin:12px 0;flex-wrap:wrap;}
    .rest-nav select.lun {width:auto;min-width:82px;padding:5px 8px;}
    .roster .rest-nav button {padding:4px 10px;}
    .roster .history {max-height:190px;overflow:auto;}
    .history summary {padding:8px 0;color:#bcd1eb;}
    .roster .history-row {display:grid;grid-template-columns:72px 1fr 50px;gap:8px;align-items:center;width:100%;text-align:left;padding:8px;margin-top:5px;}
    .history-row strong {color:#c5f78a;text-align:right;}
    .history-row[aria-current=true] {border-color:#9be5b499;}
    .summary-event {display:flex;align-items:center;gap:12px;}
    .summary-event .muted {margin:4px 0 0;}
    .rest-grid {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;text-align:center;}
    .rest-grid span {font-size:12px;color:#bbcee7;}
    .roster button {background:#ffffff0d;border:1px solid #ffffff1a;border-radius:8px;color:#edf5ff;cursor:pointer;min-height:32px;padding:3px;}
    .roster button:hover {border-color:#b7e888;}
    .roster button[aria-pressed=true] {color:#d5ffa1;background:#8ec84c38;border-color:#abdf7566;font-weight:bold;}
    .wrap.dark {
      background: linear-gradient(125deg,rgba(11,37,65,.58),rgba(32,23,61,.60));
      -webkit-backdrop-filter: blur(28px) saturate(135%);
      backdrop-filter: blur(28px) saturate(135%);
      color-scheme: dark;
      scrollbar-color: #ffffff45 transparent;
    }
    .wrap.dark .card {
      background: linear-gradient(150deg,#ffffff0e,#ffffff05);
      border-color: #ffffff1c;
      backdrop-filter: blur(18px);
    }
    .wrap.dark select.type, .wrap.dark select.lun, .wrap.dark input.date {
      background-color: #132743bf; color: #f1f6ff; border-color: #ffffff30;
    }
    .wrap.dark select option { background-color:#1a2c48; color:#f1f6ff; }
    .wrap.dark select option:checked { background-color:#27567c; color:white; }
    @supports (appearance: base-select) {
      .wrap.dark select, .wrap.dark select::picker(select) { appearance:base-select; }
      .wrap.dark select::picker(select) { max-height: min(260px,45vh); overflow:auto; color-scheme:dark; scrollbar-color:#7693b8 #192b45; border:1px solid #ffffff33; border-radius:10px; background:#192b45; padding:4px; }
      .wrap.dark select option { padding:5px 8px; border-radius:5px; }
      .wrap.dark select option:hover { background:#315479; }
    }
    .head {
      display: flex;
      gap: 18px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }
    .head-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .primary.sm {
      padding: 7px 18px;
      font-size: 12.5px;
      box-shadow: none;
    }
    .head h1 {
      font-size: 18px;
      margin: 0 0 4px;
      font-weight: 600;
    }
    .head p {
      margin: 0;
      font-size: 12px;
      color: rgba(0, 0, 0, 0.55);
    }
    .preview-wrap {
      margin-bottom: 10px;
      border-radius: 12px;
      padding: 10px;
      border: 1px dashed rgba(0, 0, 0, 0.14);
      background-image: repeating-conic-gradient(rgba(15, 23, 42, 0.045) 0% 25%, transparent 0% 50%);
      background-size: 16px 16px;
    }
    .preview {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 11px 14px;
    }
    .p-label {
      font-size: 14px;
      font-weight: 500;
    }
    .p-mid {
      font-size: 11px;
      opacity: 0.55;
      margin-left: auto;
    }
    .p-num {
      font-size: 26px;
      font-weight: 600;
      line-height: 1;
    }
    .p-num i {
      font-size: 11px;
      font-style: normal;
      margin-left: 2px;
      opacity: 0.8;
    }
    .card {
      background: rgba(255, 255, 255, 0.72);
      border: 1px solid rgba(0, 0, 0, 0.07);
      border-radius: 14px;
      padding: 14px 16px;
      margin-bottom: 12px;
    }
    .card-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 10px;
    }
    .card-head h2 {
      font-size: 14px;
      margin: 0;
      font-weight: 600;
    }
    .hint {
      font-size: 11px;
      color: rgba(0, 0, 0, 0.4);
    }
    .muted {
      font-size: 12px;
      color: rgba(0, 0, 0, 0.45);
      margin: 6px 0;
    }
    .tip {
      font-size: 11.5px;
      line-height: 1.65;
      color: rgba(0, 0, 0, 0.5);
      background: rgba(14, 165, 233, 0.07);
      border-radius: 8px;
      padding: 8px 10px;
      margin: 8px 0 0;
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .item {
      border: 1px solid rgba(0, 0, 0, 0.06);
      border-radius: 10px;
      padding: 8px 10px;
      background: rgba(255, 255, 255, 0.6);
    }
    .del.confirm {
      width: auto;
      padding: 0 8px;
      border-radius: 6px;
      font-size: 11.5px;
      background: rgba(220, 38, 38, 0.1);
      color: #dc2626;
    }
    .dark .del.confirm {
      background: rgba(248, 113, 113, 0.16);
      color: #fca5a5;
    }
    .item-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .item-row + .item-row {
      margin-top: 6px;
    }
    input.title {
      flex: 1;
      min-width: 120px;
      font-size: 13px;
      font-weight: 500;
      border: none;
      border-bottom: 1px solid transparent;
      background: transparent;
      padding: 3px 2px;
      color: inherit;
      outline: none;
    }
    input.title:focus {
      border-bottom-color: rgba(14, 165, 233, 0.6);
    }
    input.date,
    select.type,
    select.lun {
      font-size: 12px;
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid rgba(0, 0, 0, 0.12);
      background: #fff;
      color: inherit;
      outline: none;
    }
    select.lun {
      min-width: 62px;
    }
    .cal-switch {
      display: inline-flex;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 7px;
      overflow: hidden;
      flex: none;
    }
    .cal-switch button {
      font-size: 11.5px;
      padding: 4px 9px;
      border: none;
      background: transparent;
      color: rgba(0, 0, 0, 0.55);
      cursor: pointer;
      line-height: 1.4;
    }
    .cal-switch button + button {
      border-left: 1px solid rgba(0, 0, 0, 0.1);
    }
    .cal-switch button.on {
      background: rgba(14, 165, 233, 0.14);
      color: #0369a1;
      font-weight: 600;
    }
    .lun-note {
      font-size: 11.5px;
      color: rgba(0, 0, 0, 0.4);
      flex: none;
    }
    .yearly {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: rgba(0, 0, 0, 0.6);
      cursor: pointer;
    }
    .left-days {
      font-size: 11px;
      color: #0ea5e9;
      margin-left: auto;
    }
    .del {
      border: none;
      background: transparent;
      font-size: 17px;
      line-height: 1;
      color: rgba(0, 0, 0, 0.3);
      cursor: pointer;
      padding: 2px 4px;
      border-radius: 6px;
    }
    .del:hover {
      background: rgba(229, 72, 77, 0.1);
      color: #e5484d;
    }
    .add-row {
      display: flex;
      gap: 8px;
      margin-top: 10px;
      flex-wrap: wrap;
    }
    .ghost {
      font-size: 12px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px dashed rgba(0, 0, 0, 0.18);
      background: transparent;
      color: rgba(0, 0, 0, 0.65);
      cursor: pointer;
    }
    .ghost:hover {
      border-color: #0ea5e9;
      color: #0ea5e9;
    }
    .seg {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .seg-item {
      text-align: left;
      border: 1px solid rgba(0, 0, 0, 0.1);
      background: rgba(255, 255, 255, 0.55);
      border-radius: 10px;
      padding: 8px 10px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .seg-item.on {
      border-color: #0ea5e9;
      background: rgba(14, 165, 233, 0.08);
    }
    .seg-title {
      font-size: 12.5px;
      font-weight: 600;
    }
    .seg-desc {
      font-size: 10.5px;
      line-height: 1.45;
      color: rgba(0, 0, 0, 0.45);
    }
    .field {
      margin-top: 12px;
    }
    .field > label {
      display: block;
      font-size: 12px;
      color: rgba(0, 0, 0, 0.6);
      margin-bottom: 6px;
    }
    .field > label b {
      color: #0ea5e9;
      font-weight: 600;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    input[type='color'] {
      width: 30px;
      height: 24px;
      padding: 0;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 6px;
      background: transparent;
      cursor: pointer;
    }
    .code {
      font-size: 11px;
      color: rgba(0, 0, 0, 0.45);
      font-family: ui-monospace, monospace;
    }
    input[type='range'] {
      width: 100%;
      accent-color: #0ea5e9;
    }
    .chips {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .chip {
      font-size: 12px;
      padding: 5px 10px;
      border-radius: 999px;
      border: 1px solid rgba(0, 0, 0, 0.1);
      background: rgba(255, 255, 255, 0.55);
      cursor: pointer;
      color: rgba(0, 0, 0, 0.7);
    }
    .chip.on {
      border-color: #0ea5e9;
      background: rgba(14, 165, 233, 0.1);
      color: #0369a1;
    }
    .dots {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .dot {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid transparent;
      cursor: pointer;
      padding: 0;
    }
    .dot.on {
      border-color: #15171a;
      box-shadow: 0 0 0 2px #fff inset;
    }
    .switch {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12.5px;
      padding: 6px 0;
      cursor: pointer;
      color: rgba(0, 0, 0, 0.72);
    }
    .switch input {
      accent-color: #0ea5e9;
    }
    .foot {
      padding: 4px 0 12px;
      display: flex;
      justify-content: flex-end;
    }
    .primary {
      font-size: 13px;
      font-weight: 600;
      padding: 9px 26px;
      border-radius: 999px;
      border: none;
      background: #0ea5e9;
      color: #fff;
      cursor: pointer;
      box-shadow: 0 6px 16px rgba(14, 165, 233, 0.32);
    }
    .primary:disabled {
      opacity: 0.6;
      cursor: default;
    }
    .toast {
      position: fixed;
      left: 50%;
      bottom: 24px;
      transform: translateX(-50%);
      background: rgba(21, 23, 26, 0.9);
      color: #fff;
      font-size: 12px;
      padding: 8px 16px;
      border-radius: 999px;
      z-index: 20;
    }

    /* ===== 深色模式：窗口背景是深的，文字和卡片要跟着换 ===== */
    .dark {
      color: #e8eaf0;
    }
    .dark .head p,
    .dark .muted {
      color: rgba(255, 255, 255, 0.55);
    }
    .dark .hint {
      color: rgba(255, 255, 255, 0.38);
    }
    .dark .card {
      background: rgba(255, 255, 255, 0.06);
      border-color: rgba(255, 255, 255, 0.09);
    }
    .dark .item {
      background: rgba(255, 255, 255, 0.04);
      border-color: rgba(255, 255, 255, 0.09);
    }
    .dark input.title {
      color: #e8eaf0;
    }
    .dark .cal-switch {
      border-color: rgba(255, 255, 255, 0.12);
    }
    .dark .cal-switch button {
      color: rgba(255, 255, 255, 0.6);
    }
    .dark .cal-switch button + button {
      border-left-color: rgba(255, 255, 255, 0.1);
    }
    .dark .cal-switch button.on {
      background: rgba(14, 165, 233, 0.24);
      color: #bae6fd;
    }
    .dark .lun-note {
      color: rgba(255, 255, 255, 0.45);
    }
    .dark input.date,
    .dark select.type,
    .dark select.lun {
      background: rgba(0, 0, 0, 0.28);
      border-color: rgba(255, 255, 255, 0.12);
      color: #e8eaf0;
    }
    .dark input.title::placeholder {
      color: rgba(255, 255, 255, 0.28);
    }
    .dark .yearly {
      color: rgba(255, 255, 255, 0.6);
    }
    .dark .del {
      color: rgba(255, 255, 255, 0.34);
    }
    .dark .del:hover {
      background: rgba(229, 72, 77, 0.18);
      color: #fda4af;
    }
    .dark .ghost {
      border-color: rgba(255, 255, 255, 0.18);
      color: rgba(255, 255, 255, 0.72);
    }
    .dark .ghost:hover {
      border-color: rgba(14, 165, 233, 0.6);
      color: #7dd3fc;
    }
    .dark .tip {
      color: rgba(255, 255, 255, 0.55);
      background: rgba(14, 165, 233, 0.1);
    }
    .dark .seg-item {
      background: rgba(255, 255, 255, 0.05);
      border-color: rgba(255, 255, 255, 0.1);
      color: #e8eaf0;
    }
    .dark .seg-item.on {
      border-color: rgba(14, 165, 233, 0.6);
      background: rgba(14, 165, 233, 0.14);
    }
    .dark .seg-desc {
      color: rgba(255, 255, 255, 0.45);
    }
    .dark .chip {
      background: rgba(255, 255, 255, 0.06);
      border-color: rgba(255, 255, 255, 0.1);
      color: rgba(255, 255, 255, 0.75);
    }
    .dark .chip.on {
      border-color: rgba(14, 165, 233, 0.6);
      background: rgba(14, 165, 233, 0.16);
      color: #bae6fd;
    }
    .dark .field > label,
    .dark .switch {
      color: rgba(255, 255, 255, 0.62);
    }
    .dark .code {
      color: rgba(255, 255, 255, 0.45);
    }
    .dark .dot.on {
      border-color: #fff;
      box-shadow: 0 0 0 2px #0b0d12 inset;
    }
    .dark .preview-wrap {
      border-color: rgba(255, 255, 255, 0.12);
      background-image: repeating-conic-gradient(rgba(255, 255, 255, 0.05) 0% 25%, transparent 0% 50%);
    }
    .dark .toast {
      background: rgba(255, 255, 255, 0.92);
      color: #15171a;
    }
  `;
}
