// 国办发明电〔2025〕7号、〔2026〕10号。放假区间含调休日，补班优先。
const schedules = {
  2026: {off:[[101,103],[215,223],[404,406],[501,505],[619,621],[925,927],[1001,1007]],work:[104,214,228,509,920,1010]},
  2027: {off:[[101,103],[205,213],[403,405],[501,505],[609,609],[915,915],[1001,1007]],work:[131,214,508,926,1009]},
};
function status(d) {
  const data = schedules[d.getFullYear()];
  const key = (d.getMonth()+1)*100+d.getDate();
  if (data?.work.includes(key)) return 'work';
  if (data?.off.some(([a,b])=>key>=a && key<=b)) return 'holiday';
  return [0,6].includes(d.getDay()) ? 'weekend' : 'work';
}
export function nextPayday(rule,today) {
  if (!rule.enabled) return null;
  const day = Number(rule.day);
  if (!Number.isInteger(day) || day<1 || day>31) return null;
  const start = new Date(today.getFullYear(),today.getMonth(),today.getDate());
  // 从上月检查，避免月底发薪顺延到本月后被漏掉。
  for (let i=-1;i<=1;i++) {
    const last = new Date(start.getFullYear(),start.getMonth()+i+1,0);
    const d = new Date(last.getFullYear(),last.getMonth(),Math.min(day,last.getDate()));
    if (status(d)==='holiday' || rule.weekends) {
      while (status(d)!=='work') d.setDate(d.getDate()+1);
    }
    if (d>=start) return d;
  }
  return null;
}
