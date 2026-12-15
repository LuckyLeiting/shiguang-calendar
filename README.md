# 拾光日历 · Shiguang Calendar

**已修改 · 非官方衍生版 · 禁止商业使用**

基于 [chenggegedeid/sun-panel-apps](https://github.com/chenggegedeid/sun-panel-apps) 的 [日历倒计时 2.0.2](https://github.com/chenggegedeid/sun-panel-apps/tree/7152b2b0af42060fab3778e46ccc7a069df279df/calendar) 修改。Copyright (c) 2026 chenggegedeid。沿用原作者的[完整许可证](LICENSE)，仅限个人非商业使用。再次分发须保留许可证、原作者署名、原仓库链接并显著标注修改内容；商用须取得原作者书面授权。本项目并非原作者发布或维护。

## v2.3.1 更新说明 · 2026-12-15

以下为自 v2.1.4 以来的累计更新。

- **发薪日**：独立开关，每月 1–31 日可选，20 日只是默认值。短月先取月末，再按假期规则顺延。遇官方放假顺延到下个工作日，补班算工作日；普通周末可选是否顺延，个人排休不影响。仅作提醒，实际到账以单位安排为准。
- **假期数据**：内置 [2026 年](https://www.gov.cn/zhengce/content/202511/content_7047090.htm)和 [2027 年](https://www.gov.cn/zhengce/content/202611/content_7085101.htm)放假调休安排。其他年份仅按周末选项估算，不自动联网更新。
- **每月排休**：在「显示」中启用。按年月多选、跨月保存、回看历史。新用户默认关闭，已有排休记录默认开启，关闭后记录保留。
- **公历倒计时**：每月与每年重复互斥。按月重复从所选日期开始，遇没有该日的月份跳过，与发薪日取月末的规则不同。
- **月历与设置**：修复生日等个人事件漏标，按类型分色；新增毛玻璃日期选择器、年月直达和已保存事件的只读视图。点「修改」再编辑。

升级提示：首次打开设置时，原有名称为「发工资啦」的按月重复公历自定义节日会匹配到独立发薪日。请核对日期和周末选项后保存。

## 原有功能 · v2.1.4

- 二十四节气与节日、纪念日按时间混排；节气开关独立，清明去重。冬至使用内嵌汤圆 SVG，其他节气使用各自的表情。
- 自定义节日名称与图标，保留公历、农历及每年重复设置。
- 点击倒计时名称打开毛玻璃月历，自动选中目标日期。薄荷绿表示节气，暖金色表示节日。
- 应用名称改为拾光日历，沿用早期节气版 ID `chenggegedeid-CalendarTerms`，与上游原版数据分开。

## 安装

下载 [v2.3.1 微应用安装包](https://github.com/LuckyLeiting/shiguang-calendar/releases/download/v2.3.1/chenggegedeid-CalendarTerms-2.3.1.zip)，在面板的微应用管理中直接导入 ZIP，不要导入仓库源码压缩包。添加「拾光日历」，选择 `1xfull` 横条或 `4x4` 月历。升级前请备份个人事件。公开模式事件仅存于当前浏览器。

## 本地构建

使用 Node.js 22，在项目根目录执行 `npm ci` 和 `npm run pack`，安装包生成在 `packages/`。原始工程基于 [Sun-Panel 微应用模板](https://github.com/Sun-Panel/microapp-hello-world)。
