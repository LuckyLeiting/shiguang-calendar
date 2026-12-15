/**
 * 事件 / 倒计时 计算
 */
import { TERM_NAMES, LUNAR_FESTIVALS, SOLAR_FESTIVALS, getTermDay, solarToLunar, lunarToSolar } from './lunar.js';

const TERM_ICONS = {
  立春: '🌱', 雨水: '🌧️', 惊蛰: '⚡', 春分: '🌸', 清明: '🍃', 谷雨: '🌿',
  立夏: '🍉', 小满: '🌽', 芒种: '🌾', 夏至: '☀️', 小暑: '🍧', 大暑: '🔥',
  立秋: '🍂', 处暑: '🌬️', 白露: '💧', 秋分: '🍁', 寒露: '🌫️', 霜降: '❄️',
  立冬: '🧣', 小雪: '🌨️', 大雪: '⛄', 冬至: '🥣', 小寒: '🧤', 大寒: '🧊',
}; // 冬至由 eventIcon 渲染汤圆 SVG，碗仅作文本回退。

export const EVENT_TYPES = {
  rest: { label: '休息日', emoji: '😴' },
  custom: { label: '自定义节日', emoji: '✨' },
  birthday: { label: '生日', emoji: '🎂' },
  anniversary: { label: '纪念日', emoji: '💗' },
  reminder: { label: '重要日子', emoji: '📌' },
  festival: { label: '节日', emoji: '🎉' },
};

/** 今天 00:00 */
export function startOfToday(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseDate(str) {
  if (!str) return null;
  const m = String(str).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function formatDate(date) {
  if (!date) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** 距离目标日还有多少天（今天为 0） */
export function daysUntil(target, today = startOfToday()) {
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

/**
 * 计算事件下一次发生的日期
 */
import { nextPayday } from './payday.js';
export function nextOccurrence(event, today = startOfToday()) {
  if (event.type === 'payday') return nextPayday(event, today);
  // 农历事件：按农历月日反推公历，天然「每年重复」
  if (event.calendar === 'lunar') {
    const lm = Number(event.lMonth);
    const ld = Number(event.lDay);
    if (!lm || !ld) return parseDate(event.date);
    return nextLunarOccurrence(lm, ld, today);
  }

  const date = parseDate(event.date);
  if (!date) return null;
  // 按月重复保留首次日期作为下限，不在起始月份之前补记事件。
  if (event.monthly && event.type !== 'rest') {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (date >= start) return date;
    // 从原始日号重新计算，短月跳过，不让 31 日溢出到下月。
    for (let offset = 0; offset <= 2; offset++) {
      const candidate = new Date(start.getFullYear(), start.getMonth() + offset, date.getDate());
      if (candidate.getDate() === date.getDate() && candidate >= start) return candidate;
    }
    return null;
  }
  if (!event.yearly) return date;

  const target = new Date(today.getFullYear(), date.getMonth(), date.getDate());
  if (daysUntil(target, today) < 0) {
    target.setFullYear(target.getFullYear() + 1);
  }
  return target;
}

/**
 * 农历某月某日的下一次公历日期
 *
 * 用「公历→农历」回推校验，可以自动处理两种情况：
 *   1. 小月没有三十 —— 该年跳过，顺延到下一个有的年份
 *   2. 闰月错位 —— 只在正闰月匹配，不误判
 */
export function nextLunarOccurrence(lMonth, lDay, today = startOfToday()) {
  const tl = solarToLunar(today.getFullYear(), today.getMonth() + 1, today.getDate());
  for (let i = 0; i <= 2; i++) {
    const s = lunarToSolar(tl.lYear + i, lMonth, lDay, false);
    if (!s) continue;
    const d = new Date(s.year, s.month - 1, s.day);
    const back = solarToLunar(d.getFullYear(), d.getMonth() + 1, d.getDate());
    if (back.isLeap || back.lMonth !== lMonth || back.lDay !== lDay) continue;
    if (daysUntil(d, today) >= 0) return d;
  }
  // 兜底：再往后找 1 年，避免极端情况（如三十的小月连缺）
  const s = lunarToSolar(tl.lYear + 3, lMonth, lDay, false);
  return s ? new Date(s.year, s.month - 1, s.day) : null;
}

/** 农历节日在某一年的公历日期 */
function lunarFestivalSolar(year, month, day) {
  const s = lunarToSolar(year, month, day, false);
  if (!s) return null;
  const date = new Date(s.year, s.month - 1, s.day);
  // 校验：闰月年份可能错位，校对一次
  const l = solarToLunar(date.getFullYear(), date.getMonth() + 1, date.getDate());
  if (l.isLeap || l.lMonth !== month || l.lDay !== day) return null;
  return date;
}

/**
 * 生成未来 count 天内的节日列表
 */
export function getUpcomingFestivals(today = startOfToday(), days = 400) {
  const list = [];
  const end = new Date(today);
  end.setDate(end.getDate() + days);

  for (let y = today.getFullYear(); y <= end.getFullYear(); y++) {
    for (const f of SOLAR_FESTIVALS) {
      list.push({ ...f, date: new Date(y, f.month - 1, f.day), source: 'solar' });
    }
    for (const f of LUNAR_FESTIVALS) {
      const d = lunarFestivalSolar(y, f.month, f.day);
      if (d) list.push({ ...f, date: d, source: 'lunar' });
    }
    // 清明
    const qingming = new Date(y, 3, getTermDay(y, 6));
    list.push({ name: '清明节', emoji: '🌧️', date: qingming, source: 'term' });
  }

  return list
    .filter((f) => f.date >= today && f.date <= end)
    .map((f) => ({ ...f, days: daysUntil(f.date, today) }))
    .sort((a, b) => a.days - b.days);
}

/**
 * 把用户事件 + 节日合并成展示列表
 */
export function buildTimeline({ events = [], includeFestivals = true, includeTerms = true, today = startOfToday() } = {}) {
  const items = [];

  for (const e of events) {
    const next = nextOccurrence(e, today);
    if (!next) continue;
    items.push({
      id: e.id,
      title: e.title || '未命名',
      emoji: e.type === 'rest' ? EVENT_TYPES.rest.emoji : e.emoji || EVENT_TYPES[e.type]?.emoji || '📌',
      type: e.type || 'reminder',
      date: next,
      days: daysUntil(next, today),
      yearly: !!e.yearly && !e.monthly,
      monthly: !!e.monthly && e.calendar !== 'lunar' && e.type !== 'rest',
      calendar: e.calendar === 'lunar' ? 'lunar' : 'solar',
      lMonth: e.lMonth,
      lDay: e.lDay,
      isFestival: false,
    });
  }

  if (includeTerms) {
    const year = today.getFullYear();
    for (let y = year; y <= year + 1; y++) {
      TERM_NAMES.forEach((name, n) => {
        if (n === 6 && includeFestivals) return; // 内置节日已包含清明
        const date = new Date(y, Math.floor(n / 2), getTermDay(y, n));
        const days = daysUntil(date, today);
        if (days < 0 || days > 400) return;
        items.push({ id: `term-${y}-${n}`, title: n === 6 ? '清明节' : name,
          emoji: TERM_ICONS[name],
          type: 'festival', date, days, yearly: true, isFestival: true });
      });
    }
  }

  if (includeFestivals) {
    for (const f of getUpcomingFestivals(today, 400)) {
      items.push({
        id: `festival-${f.name}-${formatDate(f.date)}`,
        title: f.name,
        emoji: includeTerms && f.source === 'term' ? TERM_ICONS.清明 : (f.emoji || '🎉'),
        type: 'festival',
        date: f.date,
        days: f.days,
        yearly: true,
        isFestival: true,
      });
    }
  }

  const seen = new Set();
  return items
    .filter((i) => {
      const key = `${i.title}-${formatDate(i.date)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return i.days >= 0;
    })
    .sort((a, b) => a.days - b.days || a.title.localeCompare(b.title, 'zh'));
}

/** 日期副标题：2027-05-02 · 农历四月初六（农历事件额外标注） */
export function dateCaption(date, event = null) {
  if (!date) return '';
  const l = solarToLunar(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const lunarText = `农历${l.monthName}${l.dayName}`;
  if (event?.calendar === 'lunar') return `${lunarText} · ${formatDate(date)}`;
  return `${formatDate(date)} · ${lunarText}`;
}

/** 天数胶囊文案 */
export function daysText(days) {
  if (days === 0) return '就是今天';
  if (days === 1) return '明天';
  return `${days}`;
}

/** 根据剩余天数给一个强调色 */
export function urgencyColor(days) {
  if (days === 0) return '#e5484d';
  if (days <= 3) return '#f5a524';
  if (days <= 30) return '#0ea5e9';
  return '#22a06b';
}
