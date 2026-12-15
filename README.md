# 拾光日历 · Shiguang Calendar

**已修改 · 非官方衍生版 · 禁止商业使用**

基于 [chenggegedeid/sun-panel-apps](https://github.com/chenggegedeid/sun-panel-apps) 的 [日历倒计时 2.0.2](https://github.com/chenggegedeid/sun-panel-apps/tree/7152b2b0af42060fab3778e46ccc7a069df279df/calendar) 修改。Copyright (c) 2026 chenggegedeid。沿用原作者的[完整许可证](LICENSE)，仅限个人非商业使用。再次分发须保留许可证、原作者署名、原仓库链接并显著标注修改内容；商用须取得原作者书面授权。本项目并非原作者发布或维护。

## 修改内容 · 2.1.4

- 二十四节气与节日、纪念日按时间混排；节气开关独立，清明去重。冬至使用内嵌汤圆 SVG，其他节气使用各自的表情。
- 自定义节日名称与图标，保留公历、农历及每年重复设置。
- 点击倒计时名称打开毛玻璃月历，自动选中目标日期。薄荷绿表示节气，暖金色表示节日。
- 应用名称改为拾光日历，沿用早期节气版 ID `chenggegedeid-CalendarTerms`，与上游原版数据分开。

## 安装

下载 [微应用安装包](https://github.com/LuckyLeiting/shiguang-calendar/raw/refs/heads/main/chenggegedeid-CalendarTerms-2.1.4.zip)，在面板的微应用管理中直接导入 ZIP，不要导入仓库源码压缩包。添加「拾光日历」，选择 `1xfull` 横条或 `4x4` 月历。升级前请备份个人事件。公开模式事件仅存于当前浏览器。

## 本地构建

使用 Node.js 22，在项目根目录执行 `npm ci` 和 `npm run pack`，安装包生成在 `packages/`。原始工程基于 [Sun-Panel 微应用模板](https://github.com/Sun-Panel/microapp-hello-world)。
