import {html, render} from 'lit';
import {formatDate, parseDate} from '../utils/events.js';

// 月历跳转和事件编辑共用；切换年月只更新预览，选定日期才回写。
export function datePicker(value, commit) {
  const selected = parseDate(value) || new Date();
  function open(ev) {
    const anchor = ev.currentTarget;
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', '选择日期');
    dialog.style.cssText = 'position:fixed;inset:auto;margin:0;box-sizing:border-box;width:min(288px,96vw);max-height:95vh;padding:13px;background:linear-gradient(135deg,#182b44ef,#23243cea);color:#f5f8ff;border:1px solid #ffffff26;border-radius:16px;box-shadow:0 18px 55px #04091166;backdrop-filter:blur(26px) saturate(135%);font:13px system-ui;';
    const root = anchor.getRootNode();
    (root === document ? document.body : root).appendChild(dialog);
    let y = selected.getFullYear(), m = selected.getMonth(), mode = 'days', start = y - 5;
    const limit = n => Math.max(1900, Math.min(n,2100));
    function switchTo(next) { mode = next; draw(); }
    function choose(d) { dialog.close(); commit(formatDate(d)); }
    function move(step) {
      if (mode === 'years') start = Math.max(1900,Math.min(2089,start + step * 12));
      else if (mode === 'months') y = limit(y + step);
      else {
        const next = new Date(y,m+step,1);
        if (next.getFullYear() !== limit(next.getFullYear())) return;
        y = next.getFullYear(); m = next.getMonth();
      }
      draw();
    }
    function draw() {
      start = Math.max(1900,Math.min(2089,start));
      const days = mode === 'days', years = mode === 'years';
      const count = days ? new Date(y,m+1,0).getDate() : 12;
      const pad = (new Date(y,m,1).getDay()+6)%7;
      render(html`<style>
        dialog.sg-date::backdrop{background:#07142b26}
        .sg-date button{font:inherit;color:inherit;border:0;border-radius:8px;background:transparent;cursor:pointer;padding:0 4px;min-height:31px;line-height:1.2}
        .sg-date button:hover,.sg-date button:focus-visible{background:#ffffff1b}
        .sg-date button[aria-pressed=true]{background:linear-gradient(120deg,#5377ed,#8174ed);color:white;font-weight:700}
        .sg-date .sg-head{display:flex;align-items:center;justify-content:space-between;font-weight:650;margin-bottom:10px}
        .sg-date .sg-head button:first-child,.sg-date .sg-head button:last-child{min-width:28px;background:#ffffff0b;border:1px solid #ffffff19}
        .sg-date .sg-grid{display:grid;text-align:center;gap:3px}
        .sg-date .sg-grid span{color:#adc1de;font-size:11px;padding:4px 0}
        .sg-date .sg-foot{display:flex;justify-content:space-between;border-top:1px solid #ffffff15;margin-top:7px;padding-top:5px;color:#adcaff}
      </style><div class="sg-head"><button aria-label="上一页" @click=${()=>move(-1)}>‹</button>
      ${days ? html`<button class="sg-year" @click=${()=>{start=y-5;switchTo('years');}}>${y}年</button><button class="sg-month" @click=${()=>switchTo('months')}>${m+1}月</button>` : html`<button @click=${()=>switchTo('days')}>‹ 日历</button><span>${years?'选择年份':`${y}年 · 选择月份`}</span>`}
      <button aria-label="下一页" @click=${()=>move(1)}>›</button></div>
      <div class="sg-grid" style="grid-template-columns:repeat(${days?7:years?3:4},1fr)">
        ${days?Array.from('一二三四五六日',w=>html`<span>${w}</span>`):''}
        ${Array.from({length:count},(_,i)=>{
    const date=new Date(y,m,i+1);
    const active=days?formatDate(date)===value:years?start+i===y:i===m;
    return html`<button ?disabled=${days && y===1900 && m===0 && i<30} style=${days && !i?`grid-column:${pad+1}`:''} aria-pressed=${String(active)} @click=${()=>{
      if(days) choose(date);
      else { if(years) y=start+i; else m=i; switchTo('days'); }
    }}>${days?i+1:years?start+i:`${i+1}月`}</button>`;
  })}</div><div class="sg-foot"><button @click=${()=>dialog.close()}>取消</button><button @click=${()=>choose(new Date())}>今天</button></div>`,dialog);
      const r=anchor.getBoundingClientRect();
      dialog.style.left=`${Math.max(4,Math.min(r.left,window.innerWidth-dialog.offsetWidth-6))}px`;
      dialog.style.top=`${Math.max(4,Math.min(r.bottom+6,window.innerHeight-dialog.offsetHeight-6))}px`;
    }
    dialog.className='sg-date';
    dialog.onclose=()=>{dialog.remove();anchor.focus();};
    dialog.onclick=e=>{if(e.target===dialog && !dialog.matches(':hover')) dialog.close();};
    dialog.showModal();draw();
  }
  return html`<button type="button" class="jump-date" aria-haspopup="dialog" style="cursor:pointer;color:#eff5ff;border:1px solid #ffffff25;border-radius:8px;padding:5px 9px;background:#ffffff0f;font:inherit" @click=${open}>${formatDate(selected).replaceAll('-',' / ')} ▾</button>`;
}
