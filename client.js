// local-study-workbench — Client half (overview, practice, wrong-answer book, notes, cards, assistant).
window.__ModuleLoader__.load({
  id: 'dsh-local-study-workbench',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React
    let listCatalogModels = null // 由 apply(ctx) 注入：读 harness 模型目录
    // 从 AI 回答里提取标注 marks 并返回去掉标注后的干净正文。
    // 模型会在正文最后吐一个 ```json {"marks":[...]} ```（或裸 JSON、也可能没闭合），
    // 这个 JSON 只给划词高亮用，不能显示在对话里 —— 三种形态都要能剥掉。
    const _balancedEnd = (s, start) => {
      let depth = 0, inStr = false, esc = false
      for (let i = start; i < s.length; i++) {
        const ch = s[i]
        if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue }
        if (ch === '"') { inStr = true; continue }
        if (ch === '{' || ch === '[') depth++
        else if (ch === '}' || ch === ']') { depth--; if (depth === 0) return i }
      }
      return s.length - 1
    }
    const extractMarksAndClean = (text) => {
      let disp = String(text || ''); let marks = []
      const tryParse = (s) => { try { const o = JSON.parse(s); if (o && Array.isArray(o.marks)) { marks = o.marks; return true } } catch (e) { /* 不是完整 JSON */ } return false }
      // 1) 围栏代码块（```json ... ```，含未闭合的情况）
      disp = disp.replace(/```[a-zA-Z]*\s*([\s\S]*?)(?:```|$)/g, (m0, body) => {
        if (!/"marks"\s*:/.test(body)) return m0
        tryParse(String(body).trim())
        return ''
      })
      // 2) 裸 JSON：从 {"marks": 起按括号配平截取（处理嵌套的 [] {} 与字符串里的括号）
      const i = disp.search(/\{\s*"marks"\s*:/)
      if (i >= 0) {
        const end = _balancedEnd(disp, i)
        tryParse(disp.slice(i, end + 1))
        disp = disp.slice(0, i) + disp.slice(end + 1)
      }
      // 3) 末尾被截断的残片（模型超时/被截断）
      disp = disp.replace(/\n?\s*\{\s*"marks"\s*:[\s\S]*$/, '')
      return { disp: disp.replace(/\n{3,}/g, '\n\n').trim(), marks }
    }
    // 渲染兜底：历史对话里可能已经存了带 marks JSON 的旧回复，显示时也剥掉
    const stripMarksJson = (text) => extractMarksAndClean(text).disp

    const CSS = `
.gk-root{
  --gk-paper:#fafaf8; --gk-paper2:#f0f0ee; --gk-ink:#0a0a0a; --gk-body:#252524;
  --gk-sec:#525252; --gk-helper:#737373; --gk-line:#d4d4d2; --gk-line2:#e0e0e0;
  --gk-accent:#002FA7; --gk-accent-soft:#d5deef; --gk-accent-on:#ffffff;
  --gk-sans:'Inter','Noto Sans SC','PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,sans-serif;
  --gk-mono:'JetBrains Mono','Noto Sans SC',ui-monospace,'SF Mono',Menlo,monospace;
  height:100%;min-height:0;display:flex;flex-direction:column;background:var(--gk-paper);color:var(--gk-ink);
  font-family:var(--gk-sans);-webkit-font-smoothing:antialiased;font-feature-settings:"tnum";
}
@media (prefers-color-scheme: dark){ .gk-root{
  --gk-paper:#0d0e10; --gk-paper2:#191a1d; --gk-ink:#f2f2ef; --gk-body:#d9d9d4;
  --gk-sec:#a6a6a2; --gk-helper:#8a8a86; --gk-line:#2c2e31; --gk-line2:#232528;
  --gk-accent:#5B7BFF; --gk-accent-soft:#1b2547; --gk-accent-on:#ffffff;
}}
.gk-header{display:flex;align-items:flex-end;gap:16px;padding:12px 20px 10px;background:var(--gk-paper);border-bottom:2px solid var(--gk-ink)}
.gk-id{display:flex;flex-direction:column;gap:2px;min-width:0}
.gk-kicker{font-family:var(--gk-mono);font-size:12px;letter-spacing:.14em;color:var(--gk-sec)}
.gk-title{font-size:24px;line-height:1.15;font-weight:300;letter-spacing:-.015em;color:var(--gk-ink)}
.gk-title b{font-weight:600}
.gk-sub{font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec)}
.gk-hspace{flex:1}
.gk-stats{display:flex;gap:20px;padding-bottom:2px}
.gk-stat{display:flex;flex-direction:column;align-items:flex-end;gap:1px}
.gk-stat b{font-family:var(--gk-mono);font-size:19px;font-weight:700;line-height:1.15;color:var(--gk-ink)}
.gk-stat span{font-size:12px;color:var(--gk-sec)}
.gk-seal{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:76px;min-height:52px;padding:6px 12px;background:var(--gk-accent);color:var(--gk-accent-on)}
.gk-seal b{font-family:var(--gk-mono);font-size:21px;font-weight:700;line-height:1.15}
.gk-seal span{font-size:12px;letter-spacing:.1em;margin-top:2px;opacity:.9}
.gk-seal input{width:104px;text-align:center;border:0;background:transparent;color:var(--gk-accent-on);outline:none;font-family:var(--gk-mono);font-size:11.5px;margin-top:3px}
.gk-tabs{display:flex;align-items:stretch;padding:0 14px;background:var(--gk-paper);border-bottom:1px solid var(--gk-line);overflow-x:auto}
.gk-tab{flex:none;height:42px;padding:0 14px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--gk-sec);font-size:13.5px;font-weight:400;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.gk-tab:hover{color:var(--gk-ink)}
.gk-tab.is-on{color:var(--gk-ink);font-weight:600;border-bottom-color:var(--gk-accent)}
.gk-tabs .gk-hspace{flex:1}
.gk-tchip{align-self:center;flex:none;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;margin:0 8px;background:var(--gk-accent);color:var(--gk-accent-on);border:0;font-family:var(--gk-mono);font-size:12px;font-weight:700;cursor:pointer}
.gk-tab.ghost{align-self:center;height:28px;border:0;background:var(--gk-paper2);color:var(--gk-ink);margin:0;padding:0 12px}
.gk-tab.ghost:hover{background:var(--gk-line2)}
.gk-body{flex:1;display:flex;min-height:0;position:relative}
.gk-main{flex:1;min-width:0;overflow:auto;min-height:0}
.gk-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;border:0;border-radius:0;background:var(--gk-paper2);color:var(--gk-ink);font-family:var(--gk-sans);font-size:12.5px;cursor:pointer;transition:background .12s}
.gk-btn:hover:not(:disabled){background:var(--gk-line2)}
.gk-btn:disabled{opacity:.45;cursor:default}
.gk-btn.primary{background:var(--gk-accent);color:var(--gk-accent-on)}
.gk-btn.primary:hover{filter:brightness(1.08);background:var(--gk-accent)}
.gk-btn:focus-visible,.gk-tab:focus-visible,.gk-pill:focus-visible,.gk-chip:focus-visible,.gk-qnum:focus-visible{outline:2px solid var(--gk-accent);outline-offset:2px}
.gk-pill{display:inline-flex;align-items:center;height:28px;padding:0 11px;margin:0 6px 6px 0;border:0;border-radius:0;background:var(--gk-paper2);color:var(--gk-ink);font-size:12px;cursor:pointer}
.gk-pill:hover{background:var(--gk-line2)}
.gk-pill.is-on{background:var(--gk-ink);color:var(--gk-paper)}
.gk-chip{display:inline-flex;align-items:center;height:26px;padding:0 10px;border:1px solid var(--gk-line);border-radius:0;background:var(--gk-paper);color:var(--gk-ink);font-size:12px;cursor:pointer}
.gk-chip:hover{border-color:var(--gk-accent);color:var(--gk-accent)}
.gk-chip.is-on{background:var(--gk-accent-soft);border-color:var(--gk-accent);color:var(--gk-accent);font-weight:600}
.gk-loading{padding:30px;color:var(--gk-sec);font-size:13px;font-family:var(--gk-mono)}
.gk-err{padding:22px;color:var(--gk-accent);font-size:13px;line-height:1.7}
.gk-input{border:1px solid var(--gk-line);border-radius:0;padding:6px 10px;font-family:var(--gk-sans);font-size:13px;background:var(--gk-paper);color:var(--gk-ink);outline:none}
.gk-input:focus{border-color:var(--gk-accent)}
.gk-rail-label{font-family:var(--gk-mono);font-size:12px;letter-spacing:.1em;color:var(--gk-sec);margin:0 0 7px}
/* 总览 */
.gk-dash{padding:16px 20px;display:flex;flex-direction:column;gap:14px}
.gk-kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:1px;background:var(--gk-line2)}
.gk-kpi{background:var(--gk-paper);padding:12px 13px}
.gk-kpi b{display:block;font-family:var(--gk-mono);font-size:25px;font-weight:700;line-height:1;color:var(--gk-ink)}
.gk-kpi span{font-size:10.5px;color:var(--gk-helper);display:block;margin-top:5px}
.gk-kpi.accent{background:var(--gk-accent)} .gk-kpi.accent b{color:#fff} .gk-kpi.accent span{color:rgba(255,255,255,.85)}
.gk-dash-grid{display:grid;grid-template-columns:1.35fr 1fr;gap:14px}
.gk-panel{background:var(--gk-paper2);padding:14px 16px}
.gk-panel h3{font-size:13px;font-weight:600;margin:0 0 10px}
.gk-acc-row{display:flex;align-items:center;gap:9px;margin:7px 0;font-size:12px}
.gk-acc-name{width:54px;color:var(--gk-sec);flex:none}
.gk-acc-bar{flex:1;height:7px;background:var(--gk-paper);overflow:hidden}
.gk-acc-bar i{display:block;height:100%;background:var(--gk-accent)}
.gk-acc-val{width:40px;text-align:right;font-family:var(--gk-mono);color:var(--gk-ink)}
.gk-quick{display:flex;gap:8px;flex-wrap:wrap;margin-top:2px}
.gk-mini-task{display:flex;align-items:center;gap:7px;font-size:12.5px;padding:4px 0;color:var(--gk-body)}
.gk-mini-task .d{width:7px;height:7px;background:var(--gk-line);flex:none}
.gk-mini-task.done{color:var(--gk-helper);text-decoration:line-through}
.gk-mini-task.done .d{background:var(--gk-accent)}
.gk-heat{display:grid;grid-template-columns:repeat(14,1fr);gap:3px}
.gk-heat i{aspect-ratio:1;background:var(--gk-paper);border:1px solid var(--gk-line)}
.gk-heat i.on{background:var(--gk-accent);border-color:var(--gk-accent)}
.gk-heat i.today{outline:1.5px solid var(--gk-ink);outline-offset:1px}
/* 总览 v2 */
.gk-dash2{padding:14px 18px;display:flex;flex-direction:column;gap:13px;min-height:100%;box-sizing:border-box}
.gk-hero{background:var(--gk-ink);color:var(--gk-paper);padding:15px 20px;display:flex;flex-wrap:wrap;gap:20px;align-items:stretch;justify-content:space-between}
.gk-hero-main{display:flex;gap:36px;flex-wrap:wrap;align-items:flex-start}
.gk-hero-k{font-family:var(--gk-mono);font-size:12px;letter-spacing:.14em;color:rgba(255,255,255,.6);margin-bottom:8px}
.gk-hero-days{font-family:var(--gk-mono);font-size:28px;font-weight:300;line-height:1.1;color:rgba(255,255,255,.7);display:flex;align-items:baseline;gap:2px}
.gk-hero-days b{font-size:46px;font-weight:700;color:#fff;letter-spacing:-.02em;line-height:1.16}
.gk-hero-bar{width:200px;height:5px;background:rgba(255,255,255,.15);margin-top:14px;overflow:hidden}
.gk-hero-bar i{display:block;height:100%;background:var(--gk-accent);transition:width .4s}
.gk-hero-sub{font-size:12px;color:rgba(255,255,255,.6);margin-top:10px;line-height:1.5}
.gk-hero-acc{min-width:150px;display:flex;flex-direction:column}
.gk-hero-accval{font-family:var(--gk-mono);font-size:46px;font-weight:700;line-height:1.16;color:#fff;letter-spacing:-.02em}
.gk-hero-stats{display:grid;grid-template-columns:repeat(2,auto);gap:16px 28px;align-content:center;border-left:1px solid rgba(255,255,255,.14);padding-left:24px}
.gk-hs{display:flex;flex-direction:column;gap:5px}
.gk-hs b{font-family:var(--gk-mono);font-size:24px;font-weight:700;color:#fff;line-height:1.2}
.gk-hs span{font-size:12px;color:rgba(255,255,255,.65)}
.gk-hs.hot b{color:#ffd166}
.gk-dash2-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}
.gk-dash3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:stretch}
.gk-dash3>.gk-panel2{height:100%}
.gk-trend{display:flex;align-items:flex-end;gap:9px;flex:1;min-height:132px;margin-top:2px}
.gk-tbar{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;height:100%}
.gk-tbar-fill{width:100%;max-width:36px;background:var(--gk-line);display:flex;align-items:flex-end;min-height:3px}
.gk-tbar-fill i{display:block;width:100%;background:var(--gk-accent)}
.gk-tbar-n{font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec);line-height:1}
.gk-tbar-l{font-size:12px;color:var(--gk-sec);font-family:var(--gk-mono);line-height:1}
.gk-legend{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--gk-sec);margin-top:10px}
.gk-legend i{width:11px;height:11px;background:var(--gk-accent);display:inline-block;margin-left:6px}
.gk-legend i:first-child{margin-left:0}
.gk-legend i.dim{background:var(--gk-line)}
.gk-dash-bottom{display:grid;grid-template-columns:1.5fr 1fr;gap:16px;align-items:stretch}
.gk-wbars{display:flex;flex-direction:column;gap:10px}
.gk-wbar{display:grid;grid-template-columns:70px 1fr 36px;align-items:center;gap:10px;font-size:12px}
.gk-wbar-n{color:var(--gk-sec)}
.gk-wbar-track{height:9px;background:var(--gk-paper)}
.gk-wbar-track i{display:block;height:100%;background:#b91c1c}
.gk-wbar b{font-family:var(--gk-mono);text-align:right;font-size:13px;color:var(--gk-ink)}
.gk-lastexam{display:flex;flex-direction:column;gap:7px}
.gk-lastexam b{font-size:14px;font-weight:600}
.gk-le-meta{font-size:12px;color:var(--gk-sec);font-family:var(--gk-mono)}
.gk-le-go{font-size:12px;color:var(--gk-accent);cursor:pointer;margin-top:2px}
.gk-le-go:hover{text-decoration:underline}
.gk-goal{margin-top:auto;padding-top:14px}
.gk-goal-top{display:flex;justify-content:space-between;font-size:12px;color:var(--gk-sec);margin-bottom:6px}
.gk-goal-top b{font-family:var(--gk-mono);color:var(--gk-ink)}
.gk-goal-bar{height:8px;background:var(--gk-paper)}
.gk-goal-bar i{display:block;height:100%;background:var(--gk-accent);transition:width .4s}
.gk-panel2{background:var(--gk-paper2);padding:14px 16px;display:flex;flex-direction:column}
.gk-panel2-head{display:flex;align-items:baseline;gap:8px;margin-bottom:14px}
.gk-panel2-head h3{font-size:14px;font-weight:600;margin:0}
.gk-panel2-tip{font-size:12px;color:var(--gk-sec);font-family:var(--gk-mono)}
.gk-mods{display:flex;flex-direction:column;gap:12px;flex:1;justify-content:space-between}
.gk-mod-top{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:5px}
.gk-mod-name{font-size:13px;color:var(--gk-body)}
.gk-mod-pct{font-family:var(--gk-mono);font-size:16px;font-weight:700}
.gk-mod-bar{height:8px;background:var(--gk-paper);overflow:hidden}
.gk-mod-bar i{display:block;height:100%;transition:width .4s}
.gk-mod-sub{font-size:12px;color:var(--gk-sec);font-family:var(--gk-mono);margin-top:3px}
.gk-empty2{padding:26px 8px;color:var(--gk-sec);font-size:12.5px;line-height:1.8}
.gk-exam-stats{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--gk-line2)}
.gk-es{background:var(--gk-paper2);padding:12px 14px}
.gk-es b{display:block;font-family:var(--gk-mono);font-size:22px;font-weight:700;color:var(--gk-accent);line-height:1.2;margin-bottom:6px}
.gk-es span{font-size:12px;color:var(--gk-sec)}
.gk-quick2{display:grid;grid-template-columns:1fr 1fr;gap:8px;grid-auto-rows:1fr;flex:1;margin-bottom:8px}
.gk-qcard{display:flex;align-items:center;gap:10px;text-align:left;background:var(--gk-paper);border:1px solid var(--gk-line);padding:10px 12px;cursor:pointer;transition:border-color .12s,transform .1s}
.gk-qcard:hover{border-color:var(--gk-accent)}
.gk-qcard:active{transform:translateY(1px)}
.gk-qcard.primary{background:var(--gk-accent);border-color:var(--gk-accent)}
.gk-qcard.primary b,.gk-qcard.primary .gk-qc-ic{color:#fff}
.gk-qcard.primary span{color:rgba(255,255,255,.8)}
.gk-qc-ic{font-size:18px;line-height:1}
.gk-qcard b{display:block;font-size:13px;font-weight:600;color:var(--gk-ink);line-height:1.25}
.gk-qcard span{font-size:12px;color:var(--gk-sec)}
@media (max-width:1200px){ .gk-dash3{grid-template-columns:repeat(2,minmax(0,1fr))} .gk-dash-bottom{grid-template-columns:1fr} }
@media (max-width:900px){ .gk-dash2-grid{grid-template-columns:1fr} .gk-dash3{grid-template-columns:1fr} .gk-hero-stats{border-left:0;padding-left:0} }
/* 速查 */
.gk-ref{display:grid;grid-template-columns:180px minmax(0,1fr) 222px;grid-template-rows:100%;align-items:stretch;min-height:0;height:100%}
.gk-rail{padding:16px 12px;background:var(--gk-paper2);display:flex;flex-direction:column;overflow:auto;min-height:0}
.gk-search{display:flex;align-items:center;gap:8px;border:1px solid var(--gk-line);border-radius:0;padding:6px 10px;background:var(--gk-paper);margin-bottom:8px}
.gk-search input{flex:1;border:0;outline:none;background:transparent;color:var(--gk-ink);font-size:12.5px;min-width:0;min-height:24px}
.gk-rail-mod{display:block;width:100%;text-align:left;border:0;background:transparent;color:var(--gk-sec);font-size:13.5px;font-weight:500;padding:7px 9px;cursor:pointer}
.gk-rail-mod:hover{color:var(--gk-ink);background:var(--gk-line2)}
.gk-rail-mod.is-on{background:var(--gk-ink);color:var(--gk-paper);font-weight:600}
.gk-rail-file{display:block;width:100%;text-align:left;border:0;background:transparent;color:var(--gk-sec);font-size:12px;padding:5px 9px;cursor:pointer;line-height:1.4}
.gk-rail-file:hover{color:var(--gk-ink);background:var(--gk-line2)}
.gk-rail-file.is-on{color:var(--gk-accent);font-weight:600}
.gk-paper{padding:20px 28px;background:var(--gk-paper);min-width:0;overflow:auto;min-height:0}
.gk-paper-head{display:flex;align-items:center;gap:10px;margin-bottom:3px}
.gk-paper-head h2{font-size:20px;font-weight:400;letter-spacing:-.01em;margin:0}
.gk-rule{height:0;border-top:1px solid var(--gk-line);margin:10px 0 14px}
.gk-outline{padding:16px 14px;border-left:1px solid var(--gk-line2);display:flex;flex-direction:column;background:var(--gk-paper);overflow:auto;min-height:0}
.gk-refnote{background:var(--gk-paper2);border-left:2px solid var(--gk-accent);padding:6px 9px;margin-bottom:6px}
.gk-refnote b{display:block;font-size:12.5px;font-weight:600;margin-bottom:2px}
.gk-refnote p{margin:0;font-size:12px;line-height:1.5;color:var(--gk-sec)}
.gk-outline-item{font-size:12px;color:var(--gk-sec);padding:3px 7px;cursor:pointer;line-height:1.4}
.gk-outline-item:hover{color:var(--gk-accent)}
.gk-outline-item.h1{color:var(--gk-ink);font-weight:600}
.gk-article{font-size:14px;line-height:1.72;color:var(--gk-body)}
.gk-article h1,.gk-article h2,.gk-article h3,.gk-article h4{font-weight:500;line-height:1.35;margin:1em 0 .45em;color:var(--gk-ink);scroll-margin-top:12px}
.gk-article h2{font-size:18px}
.gk-article h3{font-size:15.5px}
.gk-article h4{font-size:14.5px}
.gk-article p{margin:.5em 0;max-width:76ch}
.gk-article ul,.gk-article ol{margin:.45em 0;padding-left:1.3em;max-width:76ch}
.gk-article li{margin:.22em 0}
.gk-article strong{font-weight:600;color:var(--gk-ink)}
.gk-article code{font-family:var(--gk-mono);font-size:.9em;background:var(--gk-paper2);padding:1px 5px}
.gk-article blockquote{margin:.8em 0;padding:8px 13px;border-left:3px solid var(--gk-accent);background:var(--gk-paper2);color:var(--gk-sec);max-width:76ch}
.gk-article pre{background:var(--gk-paper2);color:var(--gk-body);border-left:3px solid var(--gk-accent);padding:11px 13px;overflow:auto;font-size:12.5px;line-height:1.75;white-space:pre-wrap;word-break:break-word}
.gk-article pre code{background:none;padding:0;color:inherit;font-family:var(--gk-sans);font-size:13px}
.gk-article table{border-collapse:collapse;margin:.6em 0;font-size:12.5px}
.gk-article th,.gk-article td{border:0;border-bottom:1px solid var(--gk-line);padding:6px 10px;text-align:left;vertical-align:top}
.gk-article th{background:var(--gk-ink);color:var(--gk-paper);font-weight:600}
.gk-article tbody tr:nth-child(even) td{background:var(--gk-paper2)}
.gk-article hr{border:0;border-top:1px solid var(--gk-line);margin:1em 0}
/* 刷题 */
.gk-practice{display:grid;grid-template-columns:minmax(0,1fr) 216px;gap:16px;padding:14px 18px;height:100%;min-height:0;box-sizing:border-box;overflow:hidden}
.gk-practice>*{min-height:0}
.gk-practice-main{overflow:auto;min-height:0;padding-right:6px}
.gk-pbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--gk-paper2);padding:8px 12px;margin-bottom:10px}
.gk-pbar-clock{font-family:var(--gk-mono);font-size:18px;font-weight:700;color:var(--gk-ink);font-variant-numeric:tabular-nums;min-width:64px;text-align:center}
.gk-pbar-clock.running{color:var(--gk-accent)}
.gk-q-meta{display:flex;align-items:center;gap:8px;margin:10px 0 8px;flex-wrap:wrap}
.gk-q-meta .gk-mono{font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec)}
.gk-q{background:var(--gk-paper2);padding:20px 24px}
.gk-q h3{font-size:17px;font-weight:500;margin:0 0 10px}
.gk-reveal{border-top:1px solid var(--gk-line);margin-top:14px;padding-top:12px}
.gk-answer{display:inline-flex;align-items:center;gap:8px;font-family:var(--gk-mono);font-weight:700;color:var(--gk-accent-on);background:var(--gk-accent);padding:3px 11px;font-size:12.5px}
.gk-actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;align-items:center}
.gk-star{border:0;background:transparent;font-size:16px;cursor:pointer;color:var(--gk-line);line-height:1}
.gk-star.on{color:var(--gk-accent)}
.gk-answerside{background:var(--gk-paper2);padding:13px;overflow:auto;min-height:0;align-self:stretch;box-sizing:border-box;width:100%}
/* repeat(5,1fr) 的 1fr 是 minmax(auto,1fr)：button 的 min-content（3 位数+按钮内边距）会把轨道撑宽 → 第 5 列被裁。
   改成 minmax(0,1fr) 并把按钮的默认 padding 去掉，列宽就能随容器收缩。 */
.gk-qgrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin-bottom:6px}
.gk-qnum{aspect-ratio:1;min-width:0;padding:0;display:flex;align-items:center;justify-content:center;background:var(--gk-paper);border:1px solid var(--gk-line);font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec);cursor:pointer;box-sizing:border-box;line-height:1}
.gk-qnum:hover{border-color:var(--gk-accent);color:var(--gk-accent)}
.gk-qnum.is-on{background:var(--gk-accent);color:var(--gk-accent-on);border-color:var(--gk-accent)}
.gk-qnum.is-done{background:var(--gk-accent-soft);border-color:var(--gk-accent-soft)}
/* 全真模考 */
.gk-exam-bar{display:flex;align-items:center;gap:12px;background:var(--gk-ink);color:#fff;padding:9px 14px;margin-bottom:10px;flex-wrap:wrap}
.gk-exam-bar b{font-size:14px;font-weight:600;min-width:0}
.gk-exam-bar .gk-btn{white-space:nowrap;flex:none}
.gk-exam-clock{font-family:var(--gk-mono);font-size:20px;font-weight:700;color:#fff;font-variant-numeric:tabular-nums}
.gk-exam-clock.urgent{color:#ff6b6b}
.gk-exam-clock.done{font-size:13px;color:rgba(255,255,255,.7)}
.gk-exam-result{display:flex;align-items:baseline;gap:16px;background:var(--gk-paper2);padding:14px 16px;margin-bottom:12px;border-left:4px solid var(--gk-accent)}
.gk-er-big{font-family:var(--gk-mono);font-size:40px;font-weight:700;color:var(--gk-accent);line-height:1}
.gk-er-meta{font-size:13px;color:var(--gk-sec);line-height:1.6}
.gk-review{background:var(--gk-paper2);padding:12px 14px;margin-bottom:12px}
.gk-review-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:6px}
.gk-rv{display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 2px;border:1px solid var(--gk-line);background:var(--gk-paper);cursor:pointer;font-family:var(--gk-mono);font-size:11px;color:var(--gk-sec);line-height:1.1}
.gk-rv span{font-size:12px;font-weight:700}
.gk-rv.rv-right{border-color:#15803d;color:#15803d;background:rgba(21,128,61,.08)}
.gk-rv.rv-wrong{border-color:#b91c1c;color:#b91c1c;background:rgba(185,28,28,.08)}
.gk-rv.rv-blank{border-color:var(--gk-line);color:var(--gk-helper)}
.gk-rv.rv-unk{border-color:var(--gk-line);color:var(--gk-helper);background:repeating-linear-gradient(45deg,var(--gk-paper),var(--gk-paper) 3px,var(--gk-paper2) 3px,var(--gk-paper2) 6px)}
.gk-rv.rv-cur{outline:2px solid var(--gk-ink);outline-offset:-1px}
.gk-pick-label{font-family:var(--gk-mono);font-size:12px;letter-spacing:.08em;color:var(--gk-sec);margin:0 0 8px}
.gk-examlog{display:flex;flex-direction:column;gap:1px;background:var(--gk-line2)}
.gk-examlog-row{display:flex;justify-content:space-between;align-items:center;gap:12px;background:var(--gk-paper2);padding:9px 12px;flex-wrap:wrap}
.gk-xl-main b{font-size:13px;font-weight:600;margin-right:8px}
.gk-xl-main span{font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec)}
.gk-xl-info{font-size:12px;color:var(--gk-sec);font-family:var(--gk-mono)}
.gk-qnum.is-right{background:rgba(22,163,74,.18);border-color:#16a34a;color:#166534}
.gk-qnum.is-wrong{background:rgba(220,38,38,.15);border-color:#dc2626;color:#991b1b}
/* 可点选项 */
.gk-options{display:flex;flex-direction:column;gap:8px;margin-top:4px}
.gk-opt{display:flex;align-items:flex-start;gap:10px;width:100%;text-align:left;background:var(--gk-paper);border:1.5px solid var(--gk-line);padding:10px 13px;cursor:pointer;font-size:13.5px;line-height:1.6;color:var(--gk-ink);transition:border-color .12s,background .12s}
.gk-opt:hover:not(:disabled){border-color:var(--gk-accent);background:var(--gk-paper)}
.gk-opt-l{flex:none;width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-family:var(--gk-mono);font-weight:700;font-size:12px;border:1.5px solid var(--gk-line);color:var(--gk-ink);background:var(--gk-paper)}
.gk-opt-t{flex:1;min-width:0}
.gk-opt:disabled{cursor:default}
.gk-opt.is-on{border-color:var(--gk-accent);background:var(--gk-accent-soft)}
.gk-opt.is-right{border-color:#16a34a;background:rgba(22,163,74,.10)}
.gk-opt.is-right .gk-opt-l{background:#15803d;border-color:#15803d;color:#fff}
.gk-opt.is-wrong{border-color:#dc2626;background:rgba(220,38,38,.08)}
.gk-opt.is-wrong .gk-opt-l{background:#dc2626;border-color:#dc2626;color:#fff}
.gk-opt.is-dim{opacity:.72}
.gk-verdict{font-weight:700;font-size:14px;padding:3px 10px;color:#fff}
.gk-verdict.ok{background:#16a34a}
.gk-qimg{display:block;max-width:100%;height:auto;margin:8px 0;border:1px solid var(--gk-line);background:#fff}
.gk-verdict.no{background:#dc2626}
.gk-verdict.neutral{background:var(--gk-accent)}
.gk-reveal-hint{font-size:12.5px;color:var(--gk-sec);margin-top:4px}
.gk-ai-exp{background:var(--gk-paper);padding:8px 12px;border-left:3px solid var(--gk-accent);margin-top:6px}
.gk-refans{background:var(--gk-paper2);border-left:3px solid #15803d;padding:10px 14px}
.gk-hlbar{display:flex;align-items:center;gap:6px;background:var(--gk-ink);padding:6px 8px;z-index:60;box-shadow:0 4px 16px rgba(0,0,0,.28)}
.gk-hlbar-l{font-size:11px;color:rgba(255,255,255,.7);font-family:var(--gk-mono);margin-right:2px}
.gk-hlsw{width:22px;height:22px;border:2px solid rgba(255,255,255,.85);cursor:pointer;border-radius:3px;padding:0}
.gk-hlsw:hover{transform:scale(1.12)}
.gk-hlclr{width:22px;height:22px;border:0;background:transparent;color:rgba(255,255,255,.7);cursor:pointer;font-size:13px;line-height:1}
.gk-hlclr:hover{color:#fff}
.gk-stem mark{background:#ffe066;color:inherit;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.04)}
.gk-stem .gk-anno{background:rgba(22,163,74,.14);border-bottom:2px solid #15803d;border-radius:1px;cursor:help}
/* 错题本 */
.gk-wrong{padding:16px 20px}
.gk-filters{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;align-items:center}
.gk-wlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.gk-wcard{position:relative;background:var(--gk-paper2);padding:14px 16px}
.gk-wcard.is-mastered{opacity:.55}
.gk-wcard .gk-stamp{position:absolute;top:11px;right:12px;font-family:var(--gk-mono);font-size:12px;letter-spacing:.06em;background:var(--gk-accent);color:var(--gk-accent-on);padding:2px 7px}
.gk-wcard h4{font-size:14px;font-weight:600;margin:0 0 7px;padding-right:64px}
.gk-wcard .gk-wmeta{font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec);margin-bottom:9px}
.gk-empty{padding:40px 22px;color:var(--gk-sec);font-size:13px;line-height:2;text-align:center;white-space:pre-line}
/* 错因标签 */
.gk-causes{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0}
.gk-cause-label{font-size:12px;color:var(--gk-sec)}
.gk-cause{border:1px solid var(--gk-line);background:var(--gk-paper);color:var(--gk-sec);font-size:12px;padding:5px 10px;min-height:24px;cursor:pointer}
.gk-cause:hover{border-color:var(--gk-accent);color:var(--gk-accent)}
.gk-cause.is-on{background:var(--gk-accent);color:var(--gk-accent-on);border-color:var(--gk-accent)}
/* 考情 */
.gk-exam{padding:16px 20px;display:flex;flex-direction:column;gap:14px;max-width:1200px}
.gk-exam-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:10px;border-bottom:2px solid var(--gk-ink)}
.gk-exam-grid{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start}
.gk-exam-main h2{font-size:20px;font-weight:500;margin:0 0 4px}
.gk-exam-note{font-size:12.5px;color:var(--gk-sec);line-height:1.7;margin:0 0 12px}
.gk-sub-card{background:var(--gk-paper2);padding:14px 16px;margin-bottom:12px}
.gk-sub-head{display:flex;align-items:baseline;gap:10px;margin-bottom:10px;flex-wrap:wrap}
.gk-sub-head b{font-size:14.5px}
.gk-sub-head span{font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec)}
.gk-exam-table{border-collapse:collapse;width:100%;font-size:12.5px}
.gk-exam-table th,.gk-exam-table td{border-bottom:1px solid var(--gk-line);padding:6px 9px;text-align:left;vertical-align:top}
.gk-exam-table th{background:var(--gk-ink);color:var(--gk-paper);font-weight:600}
.gk-extra-row{padding:8px 0;border-bottom:1px solid var(--gk-line2);line-height:1.6}
.gk-extra-row b{font-size:12.5px;display:block;margin-bottom:2px}
.gk-exam-side{background:var(--gk-paper2);padding:14px 16px;position:sticky;top:0}
.gk-exam-side h3{font-size:14px;font-weight:600;margin:0 0 12px}
.gk-exam-side .gk-rail-label{color:var(--gk-sec)}
.gk-exam-hint{font-size:12px;color:var(--gk-sec);margin-top:10px;line-height:1.6}
.gk-field{margin-bottom:10px}
.gk-field label{display:block;font-size:12px;color:var(--gk-sec);margin-bottom:4px}
.gk-field .gk-input{width:100%}
.gk-baseline-row{display:flex;align-items:center;gap:8px;margin:5px 0}
.gk-baseline-row span{flex:1;font-size:12px;color:var(--gk-body)}
.gk-baseline-row .gk-input{width:64px;text-align:center;padding:3px 6px}
/* 笔记 */
.gk-notes{padding:16px 20px}
.gk-notes-bar{display:flex;gap:10px;align-items:center;margin-bottom:12px;flex-wrap:wrap}
.gk-notes-filters{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.gk-notes-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;align-items:start}
.gk-note-card{background:var(--gk-paper2);padding:13px 15px;display:flex;flex-direction:column}
.gk-note-meta{display:flex;gap:8px;align-items:center;font-family:var(--gk-mono);font-size:12px;color:var(--gk-sec);margin-bottom:7px}
.gk-note-kind{background:var(--gk-accent);color:var(--gk-accent-on);padding:1px 6px;font-size:12px}
.gk-note-card h4{font-size:14px;font-weight:600;margin:0 0 6px}
.gk-note-body{font-size:12.5px;line-height:1.65;color:var(--gk-body);white-space:pre-line;word-break:break-word}
/* 计时 */
.gk-timer{display:grid;grid-template-columns:1fr auto 1fr;gap:20px;padding:22px 24px;align-items:center;min-height:100%}
.gk-timer-side{display:flex;flex-direction:column;gap:12px}
.gk-timer-main{display:flex;flex-direction:column;align-items:center}
.gk-presets{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:16px}
.gk-clock{position:relative;width:214px;height:214px;display:flex;align-items:center;justify-content:center}
.gk-clock svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.gk-clock .ring-bg{fill:none;stroke:var(--gk-line);stroke-width:8}
.gk-clock .ring-fg{fill:none;stroke:var(--gk-accent);stroke-width:8;transition:stroke-dashoffset .9s linear}
.gk-clock .gk-time{font-family:var(--gk-mono);font-size:48px;font-weight:600;letter-spacing:1px;font-variant-numeric:tabular-nums}
.gk-clock .gk-tlabel{position:absolute;bottom:56px;font-size:11.5px;color:var(--gk-sec);letter-spacing:.14em}
.gk-plan{width:100%;max-width:270px;margin-top:6px}
.gk-plan-bar{display:flex;height:28px}
.gk-plan-seg{display:flex;align-items:center;justify-content:center;font-family:var(--gk-mono);font-size:10px;color:var(--gk-sec)}
.gk-plan-cap{display:flex;justify-content:space-between;font-size:10px;color:var(--gk-helper);margin-top:5px;font-family:var(--gk-mono)}
.gk-tstat{background:var(--gk-paper2);padding:12px 14px}
.gk-tstat b{display:block;font-family:var(--gk-mono);font-size:23px;color:var(--gk-ink);line-height:1}
.gk-tstat span{font-size:11px;color:var(--gk-helper)}
/* 计划 */
.gk-planpage{padding:16px 20px;display:grid;grid-template-columns:1fr 1fr;gap:14px;max-width:1160px}
.gk-sec{background:var(--gk-paper2);padding:16px 18px}
.gk-sec h3{font-size:14px;font-weight:600;margin:0 0 10px}
.gk-full{grid-column:1 / -1}
.gk-streak{display:flex;align-items:baseline;gap:10px;margin-bottom:10px}
.gk-streak b{font-family:var(--gk-mono);font-size:38px;color:var(--gk-accent);line-height:1.2}
.gk-streak span{color:var(--gk-sec);font-size:12.5px}
.gk-phase{display:flex;flex-direction:column;gap:8px}
.gk-phase-row{display:flex;align-items:center;gap:12px;padding:9px 11px;background:var(--gk-paper)}
.gk-phase-row.is-cur{background:var(--gk-accent-soft);box-shadow:inset 3px 0 0 var(--gk-accent)}
.gk-weak-tip{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;font-size:12.5px;color:var(--gk-body);background:var(--gk-paper);padding:8px 11px;border-left:3px solid var(--gk-accent)}
.gk-phase-row .gk-pnum{font-family:var(--gk-mono);font-weight:700;color:var(--gk-accent);min-width:36px}
.gk-phase-row .gk-pbody b{font-size:13.5px}
.gk-phase-row .gk-pbody p{margin:2px 0 0;font-size:12px;color:var(--gk-sec)}
.gk-tasks{display:flex;flex-direction:column;gap:7px;margin-top:4px}
.gk-task{display:flex;align-items:center;gap:9px;padding:8px 10px;background:var(--gk-paper)}
.gk-task.done .gk-ttext{text-decoration:line-through;color:var(--gk-helper)}
.gk-task .gk-check{width:22px;height:22px;border:1.5px solid var(--gk-line);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--gk-accent-on);font-size:12px;flex:none}
.gk-task.done .gk-check{background:var(--gk-accent);border-color:var(--gk-accent)}
.gk-task .gk-ttext{flex:1;font-size:13px}
.gk-addtask{display:flex;gap:8px;margin-top:10px}
.gk-del{border:0;background:transparent;color:var(--gk-helper);font-size:16px;cursor:pointer;line-height:1;min-width:24px;min-height:24px}
.gk-del:hover{color:var(--gk-accent)}
/* 卡片 */
.gk-cards{padding:18px 20px;display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:18px;align-items:start;max-width:900px;margin:0 auto}
.gk-cmain{display:flex;flex-direction:column;align-items:center}
.gk-cmeta{display:flex;gap:8px;align-items:baseline;margin-bottom:14px;font-family:var(--gk-mono);font-size:11.5px;color:var(--gk-sec)}
.gk-cmeta b{color:var(--gk-accent);font-size:19px}
.gk-flash{width:100%;min-height:210px;background:var(--gk-paper2);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;cursor:pointer;text-align:center}
.gk-flash .gk-ftag{font-family:var(--gk-mono);font-size:10px;letter-spacing:.16em;color:var(--gk-helper);margin-bottom:12px}
.gk-flash .gk-front{font-size:24px;font-weight:500;line-height:1.35;letter-spacing:-.01em}
.gk-flash .gk-back{margin-top:14px;font-size:14.5px;line-height:1.75;color:var(--gk-body);max-width:52ch}
.gk-flash .gk-flip{font-family:var(--gk-mono);font-size:11px;color:var(--gk-helper);margin-top:16px}
.gk-rate{display:flex;gap:8px;margin-top:14px}
.gk-done{padding:36px;color:var(--gk-sec);text-align:center;line-height:2;font-size:13.5px;white-space:pre-line}
.gk-cside{background:var(--gk-paper2);padding:12px}
.gk-cside-item{font-size:12px;color:var(--gk-sec);padding:5px 0;border-bottom:1px solid var(--gk-line2);line-height:1.4}
/* 助手 */
.gk-dock{width:328px;flex:none;display:flex;flex-direction:column;min-height:0;background:var(--gk-paper2);position:relative}
.gk-dock-resize{position:absolute;left:0;top:0;bottom:0;width:6px;cursor:col-resize;z-index:5;background:transparent;transition:background .12s}
.gk-dock-resize:hover{background:var(--gk-accent)}
.gk-model-sel{font-family:var(--gk-mono);font-size:11px;color:var(--gk-body);background:var(--gk-paper);border:1px solid var(--gk-line);padding:3px 5px;max-width:104px;cursor:pointer;outline:none;flex:none}
.gk-dock-head{display:flex;align-items:center;gap:7px;padding:12px 14px;border-bottom:1px solid var(--gk-line);flex-wrap:nowrap;white-space:nowrap}
.gk-dock-head b{white-space:nowrap;flex:none;font-size:13px}
.gk-dock-head .gk-ava{width:25px;height:25px;background:var(--gk-accent);color:var(--gk-accent-on);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px}
.gk-dock-head b{font-size:13.5px;font-weight:600}
.gk-dock-x{margin-left:auto;border:0;background:transparent;color:var(--gk-helper);font-size:18px;cursor:pointer;line-height:1}
.gk-bubbles{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
.gk-intro{color:var(--gk-sec);font-size:12.5px;line-height:1.7}
.gk-bubble{max-width:90%;padding:9px 12px;font-size:13px;line-height:1.65;word-break:break-word}
.gk-bubble.user{align-self:flex-end;background:var(--gk-accent);color:var(--gk-accent-on);white-space:pre-wrap}
.gk-bubble.bot{align-self:flex-start;background:var(--gk-paper);color:var(--gk-ink);max-width:94%}
.gk-bubble .gk-article{font-size:13px;line-height:1.68}
.gk-bubble .gk-article h2{font-size:14.5px;margin:.55em 0 .3em}
.gk-bubble .gk-article h3{font-size:13.5px;margin:.5em 0 .28em}
.gk-bubble .gk-article p,.gk-bubble .gk-article ul,.gk-bubble .gk-article ol{max-width:none;margin:.3em 0}
.gk-bubble .gk-article li{margin:.12em 0}
.gk-bubble .gk-article table{font-size:11.5px}
.gk-bubble .gk-article th,.gk-bubble .gk-article td{padding:4px 7px}
.gk-bubble .gk-article blockquote{margin:.5em 0;padding:6px 10px}
.gk-thinking{color:var(--gk-helper);font-size:11.5px;font-family:var(--gk-mono)}
.gk-suggest{display:flex;gap:6px;flex-wrap:wrap;padding:0 14px 9px}
.gk-composer{display:flex;gap:7px;padding:10px 11px;border-top:1px solid var(--gk-line)}
.gk-composer textarea{flex:1;resize:none;border:1px solid var(--gk-line);padding:7px 10px;font-family:var(--gk-sans);font-size:13px;background:var(--gk-paper);color:var(--gk-ink);outline:none}
.gk-composer textarea:focus{border-color:var(--gk-accent)}
.gk-imgrow{display:flex;gap:7px;flex-wrap:wrap;padding:8px 11px 0}
.gk-imgchip{position:relative;width:64px;height:64px;border:1px solid var(--gk-line);background:var(--gk-paper2);flex:none}
.gk-imgchip img{width:100%;height:100%;object-fit:cover;display:block}
.gk-imgdel{position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;border:1px solid var(--gk-line);background:var(--gk-paper);color:var(--gk-sec);font-size:12px;line-height:1;cursor:pointer;padding:0}
.gk-bubble-imgs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:5px}
.gk-chat-img{max-width:100%;max-height:220px;display:block;border:1px solid var(--gk-line);background:#fff}
.gk-hist{position:absolute;inset:0;background:var(--gk-paper);z-index:6;display:flex;flex-direction:column;border-left:1px solid var(--gk-line)}
.gk-hist-head{display:flex;align-items:center;gap:8px;padding:11px 14px;border-bottom:1px solid var(--gk-line)}
.gk-hist-head b{font-size:13.5px;font-weight:600}
.gk-hist-list{flex:1;overflow:auto;padding:8px}
.gk-hist-item{display:flex;align-items:center;gap:8px;padding:9px 10px;background:var(--gk-paper2);margin-bottom:6px;cursor:pointer}
.gk-hist-item:hover{background:var(--gk-line2)}
.gk-hist-item .t{flex:1;min-width:0}
.gk-hist-item .t b{display:block;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gk-hist-item .t span{font-size:10.5px;color:var(--gk-helper);font-family:var(--gk-mono)}
.gk-hist-del{border:0;background:transparent;color:var(--gk-helper);font-size:15px;cursor:pointer;line-height:1}
.gk-hist-del:hover{color:var(--gk-accent)}
.gk-hist-empty{padding:24px;color:var(--gk-sec);font-size:12.5px;text-align:center}
/* 弹窗 */
.gk-mask{position:absolute;inset:0;background:rgba(10,10,10,.42);display:flex;align-items:center;justify-content:center;z-index:40}
.gk-modal{background:var(--gk-paper);width:min(560px,calc(100% - 40px));max-height:80%;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.3)}
.gk-modal-head{display:flex;align-items:center;padding:13px 16px;border-bottom:1px solid var(--gk-line)}
.gk-modal-head h3{font-size:15px;font-weight:600;margin:0;flex:1}
.gk-modal-body{padding:14px 16px;overflow:auto;display:flex;flex-direction:column;gap:9px}
.gk-modal-body textarea{width:100%;min-height:170px;resize:vertical;border:1px solid var(--gk-line);padding:9px 11px;font-family:var(--gk-mono);font-size:12px;line-height:1.6;background:var(--gk-paper2);color:var(--gk-ink);outline:none}
.gk-modal-foot{padding:11px 16px;border-top:1px solid var(--gk-line);display:flex;gap:8px;justify-content:flex-end}
@media (max-width:1100px){
  .gk-ref{grid-template-columns:168px minmax(0,1fr)} .gk-outline{display:none}
  .gk-practice{grid-template-columns:1fr} .gk-answerside{display:none}
  .gk-cards{grid-template-columns:1fr} .gk-cside{display:none}
  .gk-kpis{grid-template-columns:repeat(3,1fr)} .gk-dash-grid{grid-template-columns:1fr}
}
@media (max-width:820px){
  .gk-header{flex-wrap:wrap;gap:8px} .gk-stats{display:none}
  .gk-ref{grid-template-columns:1fr} .gk-rail{display:none}
  .gk-planpage,.gk-timer{grid-template-columns:1fr} .gk-timer-side{display:none}
  .gk-dock{position:absolute;right:0;top:0;bottom:0;width:min(340px,calc(100% - 16px));box-shadow:-8px 0 40px rgba(0,0,0,.2);z-index:20}
}
@media (max-width:1100px){ .gk-exam-grid{grid-template-columns:1fr} .gk-exam-side{position:static} }
@media (prefers-reduced-motion: reduce){ .gk-clock .ring-fg{transition:none} }
`

    // ============================ 工具 ============================
    async function api(path, opts) {
      const o = Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opts || {})
      o.headers = Object.assign({ 'content-type': 'application/json' }, (opts && opts.headers) || {})
      const res = await fetch('/study-workbench' + path, o)
      if (!res.ok) { let t = ''; try { t = await res.text() } catch (e) { /* */ } throw new Error(t || ('HTTP ' + res.status)) }
      const ct = res.headers.get('content-type') || ''
      return ct.indexOf('application/json') >= 0 ? res.json() : res.text()
    }
    const pad = (n) => String(n).padStart(2, '0')
    const fmtDate = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    const todayStr = () => fmtDate(new Date())
    const fmtClock = (s) => pad(Math.floor(s / 60)) + ':' + pad(s % 60)
    const MODULE_ORDER = ['资料分析', '数量关系', '言语理解', '判断推理', '常识判断', '申论']
    const CAUSE_TAGS = ['知识盲区', '技巧不熟', '粗心失误', '时间不够']

    // 题目标题：题库多数是「来源 + 题干前34字」，会和题干重复。
    // 这里去掉重复的题干部分，只保留来源前缀（如「2024山西县级纪委监委30」）；
    // 若标题本身就是题干（无来源），不再显示标题，避免与题干重复。
    function dispTitle(q, stem) {
      const raw = String(q.title || '').replace(/^\s*练习\s*\d+\s*[：:]\s*/, '').trim()
      const flatStem = String(stem || '').replace(/\s+/g, '')
      if (!flatStem) return raw
      // 标题若以题干开头 → 标题就是题干，不显示
      if (flatStem.slice(0, 8) && raw.replace(/\s+/g, '').startsWith(flatStem.slice(0, 8))) return ''
      // 来源形态：「年份 + 地区/考试名 + 题号」，如「2024山西县级纪委监委30」「2025国考行政执法3」
      let m = raw.match(/^(\d{4}\s*[\u4e00-\u9fa5A-Za-z]+?\s*\d+)/)
      if (m) return m[1].replace(/\s+/g, '') + ' ·'
      // 无标准来源（如图推「图形推理 第100页 第1题」）原样显示
      return raw
    }

    // 从题目 body 解析出：题干、ABCD 选项、答案、解析。
    // 兼容多种排版：选项可能在一行 "A. xx  B. xx" 或分行；答案形如「答案：C」。
    function parseQuestion(body) {
      const raw = String(body || '').replace(/\r\n/g, '\n')
      const plainNobold = raw.replace(/\*\*/g, '')
      // 判「答案：X」时先挖掉参考答案区块，避免申论把「参考答案一」/代码围栏当成客观题答案
      const plainForAns = plainNobold.replace(/参考答案[：:][\s\S]*?(?=\n\s*(?:解析[：:]|【解析】)|$)/g, '')
      // 参考答案（申论/主观题）：**参考答案** 之后的代码块内容
      let refAnswer = ''
      const refM = raw.match(/\*\*参考答案\*\*\s*[：:]?\s*\n?([\s\S]*?)(?=\n\s*\*\*解析\*\*|\n\s*解析[：:]|$)/)
      if (refM) {
        refAnswer = refM[1].replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, '').trim()
      }
      // 答案解析分界
      const anaIdx = raw.search(/\*\*解析\*\*|解析[：:]|【解析】/)
      let stemRaw = anaIdx >= 0 ? raw.slice(0, anaIdx) : raw
      let analysis = anaIdx >= 0 ? raw.slice(anaIdx).replace(/^\s*(\*\*解析\*\*|解析|【解析】)\s*[：:]?\s*/, '') : ''
      // 参考答案若混在题干里，从题干剔除
      if (refAnswer) stemRaw = stemRaw.replace(/\*\*参考答案\*\*\s*[：:]?[\s\S]*$/, '')
      // 答案
      const ansM = plainForAns.match(/答案[：:]\s*([A-Da-d])(?![a-zA-Z])/)
      let answer = ansM ? ansM[1].toUpperCase() : ((plainForAns.match(/答案[：:]\s*([^\n]+)/) || [])[1] || '').trim()
      // 「见原书答案页」是占位文案，不是答案：视为无内置答案，否则点任何选项都会被判「答错」
      if (/原书答案页|见答案页|答案见/.test(answer) && answer.length < 40) answer = ''
      // 去题干里可能混入的答案行/「题干：」前缀
      stemRaw = stemRaw.replace(/\n*\s*答案[：:][^\n]*\s*$/m, '').replace(/^\s*(\*\*题干\*\*|题干)[：:]\s*/, '')
      // 统一清除题干里的扫描件噪声：APP/二维码提示、本部分解析见X页、页眉、多余星号
      stemRaw = stemRaw
        .replace(/\*?\s*打开[^\s\n。]{1,16}\s*APP[^\n。]*?(不支持\S*方式[^\n。]*。|扫码[^\n。]*。|扫一扫\s*)/g, '')
        .replace(/\*?\s*打开[^\s\n。]{1,16}\s*APP[，,][^\n。]*/g, '')
        .replace(/点击\s*["“”'']?\s*我\s*["“”'']?[^\n。]*?右上角[^\n。]*?(不支持\S*方式扫码?。|扫码[^\n。]*。)?/g, '')
        .replace(/扫描?[^\n。]{0,8}二维码[^\n。]*?(不支持\S*方式扫码?。|方可观看[^\n。]*。)?/g, '')
        .replace(/["“”'']*\s*[，,]?\s*不支持[^\n。]{0,8}方式[^\n。]*?。?/g, '')
        .replace(/本部分题目解析见[^\n。]*?页[。]?/g, '')
        .replace(/决战行测\s*\d*\s*题?[^\n。]*?(册[）)]?)?/g, '')
        .replace(/\*+/g, '')
        .replace(/\s{2,}/g, ' ')
      // 清理 OCR 冗余标点：引用符、连续重复标点、孤立引号
      stemRaw = stemRaw
        .replace(/(^|\s)>[ \t]?/g, '$1')
        .replace(/([，,、。；;：:！!？?])\s*\1+/g, '$1')
        .replace(/([，,、。；;：:])\s*([，,、。；;：:])/g, '$2')
        .replace(/([。！？；])[\s]*\d{1,2}[。.、][\s]*(?=[一-龥])/g, '$1')
        .replace(/[，,]?\s*\d{1,2}\s*[。.、][\s]*(?=[一-龥])/g, '')
        .replace(/,\s*(?=[一-龥])/g, '，')
        .replace(/[""]\s*[""]/g, '')
        .replace(/\s+([，。、；：！？）】」』])/g, '$1')
        .replace(/([（【「『])\s+/g, '$1')
      // 先剥离图片行、分隔线、答案行，避免干扰选项切分
      // 图片先用占位符留在原位置（选项里的图要留在选项上，不能一律挪到题干末尾）
      const imgs = []
      stemRaw = stemRaw
        .replace(/!\[[^\]]*\]\([^)]*\)/g, (mm) => { imgs.push(mm); return `\u0001IMG${imgs.length - 1}\u0001` })
        .replace(/^\s*-{3,}\s*$/gm, '')
        .replace(/\n*\s*答案[：:][^\n]*/g, '')
      const restoreImgs = (s) => String(s || '').replace(/\u0001IMG(\d+)\u0001/g, (m0, n0) => imgs[+n0] || '')
      // 从题干文本中抽选项：字母 + 点/顿号。允许字母前是数字/标点（两栏排版常把 A/B 粘一起）
      // OCR 常把某选项字母扫成小写（"c. ②①④③"）：同时接受小写，L 统一转大写
      const optRe = /([ABCDabcd])\s*[.．、]\s*/g
      const marks = []
      let m
      while ((m = optRe.exec(stemRaw))) {
        // 排除形如「1.5A」误判——要求该字母不是紧跟在另一个字母选项值后面且确实是选项起点
        marks.push({ L: m[1].toUpperCase(), start: m.index, end: optRe.lastIndex })
      }
      const opts = {}
      let stem = stemRaw
      if (marks.length >= 2) {
        stem = stemRaw.slice(0, marks[0].start).replace(/\s+/g, ' ').trim()
        for (let i = 0; i < marks.length; i += 1) {
          const s = marks[i].end
          const e = i + 1 < marks.length ? marks[i + 1].start : stemRaw.length
          let val = stemRaw.slice(s, e).replace(/\s+/g, ' ').trim()
          // 去掉选项值末尾误粘的「答案见…」「---」等
          val = val.replace(/\s*答案[：:].*$/, '').replace(/\s*-{2,}.*$/, '').replace(/\s*\d{1,2}\s*第[一二三四五六七八九十百]+章[^\n]*$/, '').replace(/\s+\d{1,2}$/, '').trim()
          val = restoreImgs(val).trim()
          if (!opts[marks[i].L]) opts[marks[i].L] = val
        }
      } else {
        stem = stemRaw.replace(/\s+/g, ' ').trim()
      }
      // 题干里的图片占位符还原（并让图片独占一段，mdToStemHtml 才会当 <img> 渲染）
      stem = restoreImgs(stem).replace(/\s*(\n?\s*!\[[^\]]*\]\([^)]*\))\s*/g, (m0, g1) => '\n\n' + g1.trim() + '\n\n')
      // 不在题干里的图（选项里的图等）：如果 stem 里没引用，就不追加了（以前都拼到题干末尾）
      // 材料与题干在同一段里被压成一行时（压平换行导致「给定材料： 题干：…」挤在一起），
      // 让「题干」另起一段，并把材料图片放回「给定材料」之后。
      if (/题干\s*[：:]/.test(stem) && !/^题干\s*[：:]/.test(stem)) {
        const m = stem.match(/^(.*?)(题干\s*[：:][\s\S]*)$/)
        if (m) {
          let matPart = m[1].replace(/\s+$/, '')
          let stemPart = m[2].replace(/\s+$/, '')
          // 把位于「题干」段里的材料图挪到材料段（一般为给定材料图）
          const imgLines = []
          stemPart = stemPart.replace(/\n?\s*(!\[[^\]]*\]\([^)]*\))\s*\n?/g, (m0, g1) => { imgLines.push(g1); return '' })
          if (imgLines.length) matPart = (matPart ? matPart + '\n\n' : '') + imgLines.join('\n')
          stem = (matPart ? matPart + '\n\n' : '') + stemPart.trim()
        }
      }
      const optKeys = Object.keys(opts)
      // 图形推理等题的选项是占位字母（A. A、B. B…），真实选项在题干配图里：标出来，别当普通文字选项盲判
      const optsPlaceholder = optKeys.length >= 2 && optKeys.every(L => { const v = String(opts[L]).trim(); return v === L || v === '见图' })
      return { stem: stem.trim(), opts, answer, analysis: analysis.trim(), refAnswer, optsPlaceholder }
    }

    function calcStreak(checkins) {
      const set = new Set(checkins || [])
      let n = 0; const d = new Date(todayStr() + 'T00:00:00'); if (!set.has(todayStr())) d.setDate(d.getDate() - 1)
      while (set.has(fmtDate(d))) { n += 1; d.setDate(d.getDate() - 1) }
      return n
    }

    function inline(text) {
      const parts = []; let rest = String(text == null ? '' : text); let k = 0; const re = /(\*\*([^*]+)\*\*|`([^`]+)`)/g; let m; let last = 0
      while ((m = re.exec(rest))) { if (m.index > last) parts.push(rest.slice(last, m.index)); if (m[2] !== undefined) parts.push(h('strong', { key: 'b' + (k++) }, m[2])); else parts.push(h('code', { key: 'c' + (k++) }, m[3])); last = m.index + m[0].length }
      if (last < rest.length) parts.push(rest.slice(last)); return parts
    }
    // 题干 → 简单 HTML（用于划词高亮容器，dangerouslySetInnerHTML）。
    // 选项文本里可能是「图」（例如饼图选项：`A. ![](/study-workbench/img/xxx.png)`）。
    // 选项文本是纯文本渲染的，这里把 markdown 图片切成 <img>，其余按纯文本。
    function optContent (text) {
      const s = String(text == null ? '' : text)
      const re = /!\[[^\]]*\]\(([^)\s]+)\)/g
      if (!re.test(s)) return s
      const out = []; let last = 0; let m; let k = 0
      re.lastIndex = 0
      while ((m = re.exec(s))) {
        if (m.index > last) out.push(s.slice(last, m.index))
        out.push(h('img', { key: 'oi' + (k++), className: 'gk-qimg gk-opt-img', src: m[1], alt: '选项图', loading: 'lazy' }))
        last = re.lastIndex
      }
      if (last < s.length) out.push(s.slice(last))
      return out.length === 1 ? out[0] : out
    }
    // 只处理题干常见内容：换行、图片、**加粗**、转义；高亮后 innerHTML 会带上 <mark>/<span style> 样式。
    function mdToStemHtml(md) {
      const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const lines = String(md || '').split(/\r?\n/)
      const out = []
      for (const ln of lines) {
        const img = ln.match(/^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/)
        if (img) { out.push('<div><img class="gk-qimg" src="' + img[2].replace(/"/g, '&quot;') + '" alt="' + esc(img[1]) + '"></div>'); continue }
        if (!ln.trim()) { out.push(''); continue }
        let s = esc(ln)
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        out.push('<p style="margin:0 0 4px">' + s + '</p>')
      }
      return out.join('')
    }
    // 高亮（marks[q.id]）存的是整段 innerHTML。题库文本改过之后旧 HTML 会把旧版题干盖回来，
    // 所以要先比对「纯文本」是否与当前题干一致，一致才用高亮 HTML，否则退回重新渲染。
    const _txtOfHtml = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, '').trim()
    function stemHtmlFor(q, parsed, marks) {
      const fresh = mdToStemHtml(parsed.stem)
      const old = marks && marks[q.id]
      if (old) {
        try { if (_txtOfHtml(old) === _txtOfHtml(fresh)) return old } catch (e) { /* empty */ }
      }
      return fresh
    }
    // ── 数学公式：复用 DSH 自带的 KaTeX 渲染器（@deepseek-ai/dsh-client-ui-primitives 的 MarkdownText）──
    // 模型讲题爱用 \(...\) / \[...\] / $$...$$，原 renderMd 不认识，会原样显示成 \text 这类源码。
    let _mdMath = null
    try { _mdMath = require('@deepseek-ai/dsh-client-ui-primitives').MarkdownText || null } catch (e) { _mdMath = null }
    const _MD_LABELS = { code: { copyLabel: '复制', copiedLabel: '已复制', toolbarLabels: { codeLabel: '代码', wrapLabel: '换行', unwrapLabel: '不换行' } }, footnotes: '脚注' }
    const hasMath = (md) => /\\\(|\\\[|\$\$|(?<!\\)\$(?!\s)[^$\n]+(?<!\s)\$/.test(String(md || ''))
    function MathMd({ text, style }) {
      if (!_mdMath) return null
      return h('div', { className: 'gk-mathmd', style }, h(_mdMath, { text, labels: _MD_LABELS, streaming: false }))
    }
    function renderMd(md, idPrefix) {
      // 有数学语法且 DSH 自带 KaTeX 渲染器可用 → 交给它（返回单个节点数组包一层）
      if (_mdMath && hasMath(md)) return [h(MathMd, { key: 'mathmd', text: String(md || '') })]
      const lines = String(md || '').split(/\r?\n/); const nodes = []; let i = 0; let listBuf = []; let listTag = 'ul'
      const flush = () => { if (listBuf.length) { nodes.push(h(listTag, { key: 'l' + nodes.length }, listBuf.map((t, k) => h('li', { key: k }, inline(t))))); listBuf = [] } }
      const blockStart = (s) => /^(#{1,6})\s/.test(s) || /^\s*>/.test(s) || /^\s*([-*+]|\d+\.)\s+/.test(s) || /^\s*\|.*\|\s*$/.test(s) || /^\s*```/.test(s)
      while (i < lines.length) {
        const line = lines[i]
        if (/^\s*$/.test(line)) { flush(); i++; continue }
        let m
        if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { flush(); nodes.push(h('h' + Math.min(m[1].length + 1, 4), { key: 'h' + i, id: idPrefix ? (idPrefix + '-L' + i) : undefined }, inline(m[2]))); i++; continue }
        if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { flush(); nodes.push(h('hr', { key: 'hr' + i })); i++; continue }
        if (/^\s*>/.test(line)) { flush(); const buf = []; while (i < lines.length && /^\s*>/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++ } nodes.push(h('blockquote', { key: 'q' + i }, renderMd(buf.join('\n')))); continue }
        if (/^\s*([-*+]|\d+\.)\s+/.test(line)) { flush(); listTag = /^\s*\d+\./.test(line) ? 'ol' : 'ul'; while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) { listBuf.push(lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, '')); i++ } continue }
        if (/^\s*\|.*\|\s*$/.test(line)) {
          flush(); const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(lines[i]); i++ }
          const cells = rows.filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
          nodes.push(h('table', { key: 't' + i }, h('tbody', null, cells.map((row, ri) => h('tr', { key: ri }, row.map((c, ci) => h(ri === 0 ? 'th' : 'td', { key: ci }, inline(c)))))))); continue
        }
        if (/^\s*```/.test(line)) { flush(); const buf = []; i++; while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++ } i++; nodes.push(h('pre', { key: 'p' + i }, h('code', null, buf.join('\n')))); continue }
        if ((m = line.match(/^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/))) { flush(); nodes.push(h('img', { key: 'img' + i, src: m[2], alt: m[1] || '', className: 'gk-qimg', loading: 'lazy' })); i++; continue }
        flush(); const buf = [line]; i++; while (i < lines.length && !/^\s*$/.test(lines[i]) && !blockStart(lines[i])) { buf.push(lines[i]); i++ } nodes.push(h('p', { key: 'p' + i }, inline(buf.join(' '))))
      }
      flush(); return nodes
    }
    // 用户气泡：把正文里的题图链接渲染成真正的图片（发给后端时仍保留链接，后端会把图作为附件交给模型）
    function userBubble (text) {
      const s = String(text == null ? '' : text)
      const re = /!\[[^\]]*\]\(\/study-workbench\/img\/([^)\s]+)\)/g
      const parts = []; let last = 0; let m; let k = 0
      while ((m = re.exec(s))) {
        if (m.index > last) parts.push(s.slice(last, m.index))
        parts.push(h('img', { key: 'ub' + (k++), className: 'gk-qimg', src: '/study-workbench/img/' + m[1], alt: '题图', loading: 'lazy' }))
        last = re.lastIndex
      }
      if (last < s.length) parts.push(s.slice(last))
      return parts.length ? parts : s
    }
    class Boundary extends React.Component {
      constructor(p) { super(p); this.state = { err: null } }
      static getDerivedStateFromError(err) { return { err: err } }
      componentDidCatch(err) { try { console.error('[study-workbench] tab crashed', err) } catch (e) { /* */ } }
      render() { if (this.state.err) return h('div', { className: 'gk-err' }, '这个标签页加载出错了：' + (this.state.err.message || String(this.state.err)) + '。刷新或切到其他标签重试。'); return this.props.children }
    }

    // ============================ 顶部 ============================
    function Header({ ver }) {
      const [state, setState] = useState(null)
      useEffect(() => { api('/state').then(setState).catch(() => {}) }, [ver])
      const s = state || { settings: {}, wrong: [], log: [] }
      const examDate = s.settings && s.settings.examDate
      let dayLeft = null
      if (examDate) { const t = new Date(examDate + 'T00:00:00'); const n = new Date(todayStr() + 'T00:00:00'); dayLeft = Math.round((t - n) / 86400000) }
      const practicedToday = (s.log || []).filter(e => (e.result === 'right' || e.result === 'wrong') && (e.at || '').slice(0, 10) === todayStr()).length
      const wrongCount = (s.wrong || []).length
      const save = (v) => api('/settings', { method: 'POST', body: JSON.stringify({ settings: { examDate: v } }) }).then(() => api('/state').then(setState)).catch(() => {})
      return h('div', { className: 'gk-header' },
        h('div', { className: 'gk-id' }, h('div', { className: 'gk-kicker' }, 'LOCAL STUDY WORKBENCH'), h('div', { className: 'gk-title' }, '公考学习', h('b', null, '工作台')), h('div', { className: 'gk-sub' }, '行测 · 申论 · 错题复盘 · 本地资料')),
        h('div', { className: 'gk-hspace' }),
        h('div', { className: 'gk-stats' }, h('div', { className: 'gk-stat' }, h('b', null, String(practicedToday)), h('span', null, '今日已练')), h('div', { className: 'gk-stat' }, h('b', null, String(wrongCount)), h('span', null, '错题'))),
        dayLeft !== null
          ? h('div', { className: 'gk-seal', title: '距考试（点击改日期）', style: { cursor: 'pointer' }, onClick: () => { try { const v = window.prompt('考试日期（YYYY-MM-DD）', examDate || todayStr()); if (v) save(v) } catch (e) { /* */ } } }, h('b', null, 'D-' + Math.max(0, dayLeft)), h('span', null, '距考试'))
          : h('div', { className: 'gk-seal' }, h('span', null, '设考试日期'), h('input', { type: 'date', onChange: e => save(e.target.value) }))
      )
    }

    // ============================ 总览 ============================
    function Dashboard({ go, ver }) {
      const [state, setState] = useState(null); const [cards, setCards] = useState([])
      useEffect(() => { Promise.all([api('/state'), api('/cards')]).then(([s, c]) => { setState(s); setCards(c.cards || []) }).catch(() => setState({ settings: {}, log: [], wrong: [] })) }, [ver])
      if (!state) return h('div', { className: 'gk-loading' }, '正在汇总学习数据…')
      const st = state.settings || {}; const log = state.log || []; const wrong = state.wrong || []
      const examDate = st.examDate; let dayLeft = null
      if (examDate) dayLeft = Math.max(0, Math.round((new Date(examDate + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 86400000))
      const streak = calcStreak(st.checkins)
      const practicedToday = log.filter(e => (e.result === 'right' || e.result === 'wrong') && (e.at || '').slice(0, 10) === todayStr()).length
      const attempts = log.filter(e => e.result === 'right' || e.result === 'wrong')
      const overall = attempts.length ? Math.round(attempts.filter(e => e.result === 'right').length / attempts.length * 100) : null
      const byMod = MODULE_ORDER.map(m => { const a = attempts.filter(e => e.module === m); const r = a.filter(e => e.result === 'right').length; return { m, a: a.length, acc: a.length ? Math.round(r / a.length * 100) : null } }).filter(x => x.a > 0)
      const cs = st.cardState || {}
      const dueCards = cards.filter(c => { const x = cs[c.id]; return !x || !x.due || x.due <= todayStr() }).length
      const timerToday = log.filter(e => e.kind === 'timer' && (e.at || '').slice(0, 10) === todayStr())
      const timedSecs = timerToday.reduce((a, e) => a + (Number(e.secs) || 0), 0)
      const doneBlocks = timerToday.filter(e => e.ended === 'complete').length
      // 距考试进度：假设从「基础/强化/冲刺」视角给个进度条（以 90 天为满格近似）
      const examPct = dayLeft === null ? null : Math.max(0, Math.min(100, Math.round((1 - dayLeft / 90) * 100)))
      const accColor = (v) => v === null ? 'var(--gk-helper)' : v >= 75 ? '#15803d' : v >= 50 ? 'var(--gk-accent)' : '#b91c1c'
      // 近 7 日答题趋势
      const last7 = []
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(todayStr() + 'T00:00:00'); d.setDate(d.getDate() - i)
        const ds = fmtDate(d)
        const da = attempts.filter(e => (e.at || '').slice(0, 10) === ds)
        last7.push({ ds, total: da.length, right: da.filter(e => e.result === 'right').length, label: (d.getMonth() + 1) + '/' + d.getDate() })
      }
      const max7 = Math.max(1, ...last7.map(x => x.total))
      const weekTotal = last7.reduce((a, x) => a + x.total, 0)
      // 错题模块分布
      const wrongByMod = MODULE_ORDER.map(m => ({ m, n: wrong.filter(w => w.module === m).length })).filter(x => x.n > 0)
      const wrongTop = Math.max(1, ...wrongByMod.map(x => x.n))
      const lastExam = (state.exams || [])[0]
      return h('div', { className: 'gk-dash2' },
        // 顶部：英雄 KPI 区
        h('div', { className: 'gk-hero' },
          h('div', { className: 'gk-hero-main' },
            h('div', { className: 'gk-hero-exam' },
              h('div', { className: 'gk-hero-k' }, '距考试'),
              dayLeft === null
                ? h('div', { className: 'gk-hero-days', style: { fontSize: 26 } }, '未设置日期')
                : h('div', { className: 'gk-hero-days' }, 'D-', h('b', null, String(dayLeft))),
              examPct !== null ? h('div', { className: 'gk-hero-bar' }, h('i', { style: { width: examPct + '%' } })) : null,
              h('div', { className: 'gk-hero-sub' }, dayLeft === null ? '在「规划」里设置考试日期' : ('已走过备考 ' + examPct + '%'))
            ),
            h('div', { className: 'gk-hero-acc' },
              h('div', { className: 'gk-hero-k' }, '综合正确率'),
              h('div', { className: 'gk-hero-accval' }, overall === null ? '—' : overall + '%'),
              h('div', { className: 'gk-hero-sub' }, '已答 ' + attempts.length + ' 题')
            )
          ),
          h('div', { className: 'gk-hero-stats' },
            [['连续打卡', streak], ['今日已练', practicedToday], ['错题总数', wrong.length], ['待复习卡', dueCards]].map(([k, v], i) =>
              h('div', { key: k, className: 'gk-hs' + (i === 3 && dueCards ? ' hot' : '') },
                h('b', null, String(v)), h('span', null, k)
              )
            )
          )
        ),
        // 三栏主体
        h('div', { className: 'gk-dash3' },
          // 1) 模块正确率
          h('div', { className: 'gk-panel2' },
            h('div', { className: 'gk-panel2-head' }, h('h3', null, '模块正确率'), h('span', { className: 'gk-panel2-tip' }, byMod.length ? byMod.length + ' 个模块' : '')),
            byMod.length ? h('div', { className: 'gk-mods' }, byMod.map(x => h('div', { key: x.m, className: 'gk-mod' },
              h('div', { className: 'gk-mod-top' }, h('span', { className: 'gk-mod-name' }, x.m), h('b', { className: 'gk-mod-pct', style: { color: accColor(x.acc) } }, x.acc + '%')),
              h('div', { className: 'gk-mod-bar' }, h('i', { style: { width: (x.acc || 0) + '%', background: accColor(x.acc) } })),
              h('div', { className: 'gk-mod-sub' }, x.a + ' 题')
            ))) : h('div', { className: 'gk-empty2' }, '还没有答题记录，去「刷题」练几道，这里会出现各模块正确率。')
          ),
          // 2) 近 7 日答题趋势
          h('div', { className: 'gk-panel2' },
            h('div', { className: 'gk-panel2-head' }, h('h3', null, '近 7 天答题'), h('span', { className: 'gk-panel2-tip' }, weekTotal + ' 题')),
            h('div', { className: 'gk-trend' }, last7.map(x => h('div', { key: x.ds, className: 'gk-tbar', title: x.ds + '：' + x.total + ' 题' },
              h('div', { className: 'gk-tbar-fill', style: { height: Math.max(3, Math.round(x.total / max7 * 100)) + '%' } },
                x.total && x.right ? h('i', { style: { height: Math.round(x.right / x.total * 100) + '%' } }) : null),
              h('span', { className: 'gk-tbar-n' }, x.total ? String(x.total) : ''),
              h('span', { className: 'gk-tbar-l' }, x.label)
            ))),
            h('div', { className: 'gk-legend' }, h('i', null), '正确', h('i', { className: 'dim' }, ''), '总答题')
          ),
          // 3) 今日模考 + 快捷开始
          h('div', { className: 'gk-panel2' },
            h('div', { className: 'gk-panel2-head' }, h('h3', null, '今日模考')),
            h('div', { className: 'gk-exam-stats' },
              h('div', { className: 'gk-es' }, h('b', null, fmtClock(timedSecs)), h('span', null, '计时时长')),
              h('div', { className: 'gk-es' }, h('b', null, String(doneBlocks)), h('span', null, '完成块次'))
            ),
            h('div', { className: 'gk-rail-label', style: { marginTop: 14 } }, '快捷开始'),
            h('div', { className: 'gk-quick2' },
              h('button', { className: 'gk-qcard primary', onClick: () => go('practice') }, h('span', { className: 'gk-qc-ic' }, '✍️'), h('div', null, h('b', null, '去刷题'), h('span', null, '选择题型 · 计时作答'))),
              h('button', { className: 'gk-qcard', onClick: () => go('cards') }, h('span', { className: 'gk-qc-ic' }, '🃏'), h('div', null, h('b', null, '复习卡片'), h('span', null, dueCards ? (dueCards + ' 张待复习') : '今天的刷完了'))),
              h('button', { className: 'gk-qcard', onClick: () => go('refs') }, h('span', { className: 'gk-qc-ic' }, '📚'), h('div', null, h('b', null, '翻速查'), h('span', null, '方法 · 公式 · 易错点'))),
              h('button', { className: 'gk-qcard', onClick: () => go('plan') }, h('span', { className: 'gk-qc-ic' }, '🎯'), h('div', null, h('b', null, '规划/打卡'), h('span', null, '档案 · 任务 · 节奏')))
            ),
            h('div', { className: 'gk-goal' },
              h('div', { className: 'gk-goal-top' }, h('span', null, '今日目标'), h('span', null, h('b', null, String(practicedToday)), ' / 50 题')),
              h('div', { className: 'gk-goal-bar' }, h('i', { style: { width: Math.min(100, Math.round(practicedToday / 50 * 100)) + '%' } }))
            )
          )
        ),
        // 底部整宽：错题分布 + 最近套题
        h('div', { className: 'gk-dash-bottom' },
          h('div', { className: 'gk-panel2 gk-wrongbox' },
            h('div', { className: 'gk-panel2-head' }, h('h3', null, '错题分布'), h('span', { className: 'gk-panel2-tip' }, wrong.length + ' 道')),
            wrongByMod.length
              ? h('div', { className: 'gk-wbars' }, wrongByMod.map(x => h('div', { key: x.m, className: 'gk-wbar' },
                  h('span', { className: 'gk-wbar-n' }, x.m),
                  h('div', { className: 'gk-wbar-track' }, h('i', { style: { width: Math.round(x.n / wrongTop * 100) + '%' } })),
                  h('b', null, String(x.n))
                )))
              : h('div', { className: 'gk-empty2' }, '错题本还是空的，答错的题会自动收进来。')
          ),
          h('div', { className: 'gk-panel2 gk-exambox' },
            h('div', { className: 'gk-panel2-head' }, h('h3', null, '最近套题')),
            lastExam
              ? h('div', { className: 'gk-lastexam' },
                  h('b', null, lastExam.title || '套题复盘'),
                  h('div', { className: 'gk-le-meta' }, (lastExam.date || '') + (lastExam.total != null ? ' · 总分 ' + lastExam.total : '') + (lastExam.minutes ? ' · 用时 ' + lastExam.minutes + ' 分' : '')),
                  h('div', { className: 'gk-le-go', onClick: () => go('plan') }, '查看规划 →')
                )
              : h('div', { className: 'gk-empty2' }, '还没有套题记录。在「规划」里记录一次模考，这里会显示最近成绩。')
          )
        )
      )
    }

    // ============================ 速查 ============================
    // `dataSource` is the host's resolved local data directory (null when unconfigured or missing).
    // The quick-reference tab never guesses a third-party location.
    function RefTab({ openAssistant, dataSource }) {
      const [refs, setRefs] = useState(null); const [err, setErr] = useState(null)
      const [mod, setMod] = useState(null); const [fileId, setFileId] = useState(null); const [q, setQ] = useState('')
      const [notes, setNotes] = useState([]); const [noteDraft, setNoteDraft] = useState(''); const [noteOpen, setNoteOpen] = useState(false)
      const loadNotes = () => api('/notes').then(d => setNotes(d.notes || [])).catch(() => {})
      useEffect(() => { api('/refs').then(d => { setRefs(d.refs || []); if (d.refs && d.refs[0]) { setMod(d.refs[0].module); setFileId(d.refs[0].id) } }).catch(e => setErr(String(e.message || e))); loadNotes() }, [])
      const addNote = (modName) => { const b = noteDraft.trim(); if (!b) return; api('/notes', { method: 'POST', body: JSON.stringify({ action: 'add', note: { kind: '方法笔记', module: modName || '综合', title: (b.split('\n')[0] || '速查笔记').slice(0, 40), body: b } }) }).then(() => { setNoteDraft(''); setNoteOpen(false); loadNotes() }).catch(e => alert('保存失败：' + e.message)) }
      if (err) return h('div', { className: 'gk-err' }, '读取速查库失败：' + err)
      if (!refs) return h('div', { className: 'gk-loading' }, '正在读取速查库…')
      if (!dataSource) return h('div', { className: 'gk-empty2', style: { padding: 28 } },
        h('h3', null, '尚未配置资料源'),
        h('p', null, '本插件不内置课程或题库。请在插件设置里填写你有权使用的本地资料目录（skillDir），或设置环境变量 STUDY_WORKBENCH_SKILL_DIR。'),
        h('p', null, '资料目录下可放 references/*.md（速查）与 examples/*.md（练习）；也可以直接在「刷题 → ＋ 导入」里导入自己的题目。'))
      if (!refs.length) return h('div', { className: 'gk-empty2', style: { padding: 28 } },
        h('h3', null, '这个资料源里没有可速查的文档'),
        h('p', null, '请确认资料目录下有 references/*.md，然后在资料源配置里保存即可重新读取。也可以直接在「刷题 → ＋ 导入」里导入自己的题目。'))
      const ql = q.trim().toLowerCase()
      const match = (r) => !ql || r.title.toLowerCase().indexOf(ql) >= 0 || r.module.indexOf(q) >= 0 || r.md.toLowerCase().indexOf(ql) >= 0
      const modules = []; refs.forEach(r => { if (modules.indexOf(r.module) < 0) modules.push(r.module) })
      const filesInMod = refs.filter(r => r.module === mod).filter(match)
      const cur = refs.find(r => r.id === fileId)
      const hits = ql ? refs.filter(match).slice(0, 30) : null
      const base = cur ? cur.md.replace(/^#\s+.*\r?\n/, '') : ''
      const heads = cur ? base.split(/\r?\n/).map((s, idx) => ({ s: s, idx: idx })).filter(x => /^#{1,3}\s+/.test(x.s)).map(x => ({ t: x.s.replace(/^#+\s+/, ''), lvl: (x.s.match(/^#+/) || [''])[0].length, line: x.idx })) : []
  const scrollToHead = (line) => { const el = document.getElementById('gkdoc-L' + line); const sc = document.getElementById('gk-paper-scroll'); if (el && sc) sc.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' }) }
      return h('div', { className: 'gk-ref' },
        h('div', { className: 'gk-rail' },
          h('div', { className: 'gk-search' }, h('span', null, '🔎'), h('input', { value: q, onChange: e => setQ(e.target.value), placeholder: '搜方法 / 关键词' })),
          !ql ? modules.map(mm => h('button', { key: mm, className: 'gk-rail-mod' + (mod === mm ? ' is-on' : ''), onClick: () => { setMod(mm); const f = refs.find(r => r.module === mm); if (f) setFileId(f.id) } }, mm)) : null,
          !ql && mod ? h('div', { className: 'gk-rail-label', style: { marginTop: 10 } }, '本模块') : null,
          !ql ? filesInMod.map(f => h('button', { key: f.id, className: 'gk-rail-file' + (fileId === f.id ? ' is-on' : ''), onClick: () => setFileId(f.id) }, f.title)) : null,
          ql ? h('div', { className: 'gk-rail-label' }, '结果 ' + hits.length) : null,
          ql ? hits.map(f => h('button', { key: f.id, className: 'gk-rail-file' + (fileId === f.id ? ' is-on' : ''), onClick: () => setFileId(f.id) }, '[' + f.module + '] ' + f.title)) : null
        ),
        h('div', { className: 'gk-paper', id: 'gk-paper-scroll' },
          cur ? h(React.Fragment, null,
            h('div', { className: 'gk-paper-head' }, h('h2', null, cur.title), h('span', { style: { flex: 1 } }), h('button', { className: 'gk-btn', onClick: () => openAssistant({ module: cur.module }) }, '🤖 问助手')),
            h('div', { className: 'gk-rule' }),
            h('div', { className: 'gk-article' }, renderMd(base, 'gkdoc'))
          ) : h('div', { className: 'gk-loading' }, '选择左侧模块或文件')
        ),
        h('aside', { className: 'gk-outline' },
          h('div', { className: 'gk-rail-label' }, '本页目录'),
          heads.length ? heads.map((x, i) => h('div', { key: i, className: 'gk-outline-item' + (x.lvl === 1 ? ' h1' : ''), onClick: () => scrollToHead(x.line) }, x.t)) : h('div', { className: 'gk-outline-item' }, '（无小标题）'),
          // 我的笔记（当前模块）
          h('div', { className: 'gk-rail-label', style: { marginTop: 16, display: 'flex', alignItems: 'center', gap: 6 } },
            h('span', { style: { flex: 1 } }, '我的笔记'), h('button', { className: 'gk-btn', style: { height: 24, padding: '0 8px', fontSize: 12 }, onClick: () => setNoteOpen(v => !v) }, noteOpen ? '收起' : '＋记一条')),
          noteOpen ? h('div', { style: { marginBottom: 8 } },
            h('textarea', { className: 'gk-input', style: { width: '100%', minHeight: 70, fontSize: 12.5, resize: 'vertical' }, value: noteDraft, onChange: e => setNoteDraft(e.target.value), placeholder: '记下这条方法的要点 / 易错点…' }),
            h('button', { className: 'gk-btn primary', style: { marginTop: 6, width: '100%' }, onClick: () => addNote(mod) }, '保存到「' + (mod || '综合') + '」笔记')
          ) : null,
          (function () {
            const modNotes = notes.filter(n => n.module === mod).slice(0, 8)
            if (!modNotes.length) return h('div', { className: 'gk-outline-item' }, noteOpen ? '' : '（本模块还没有笔记）')
            return modNotes.map(n => h('div', { key: n.id, className: 'gk-refnote' }, h('b', null, n.title || '笔记'), h('p', null, (n.body || '').slice(0, 60))))
          })(),
          cur ? h('div', { className: 'gk-rail-label', style: { marginTop: 16 } }, '同模块文件') : null,
          cur ? refs.filter(r => r.module === cur.module).map(f => h('button', { key: f.id, className: 'gk-rail-file' + (f.id === fileId ? ' is-on' : ''), onClick: () => setFileId(f.id) }, f.title)) : null
        )
      )
    }

    // ============================ 刷题（可点选项 · 即时判卷 · 计时） ============================
    function PracticeTab({ openAssistant, bump }) {
      const [qs, setQs] = useState(null); const [state, setState] = useState(null); const [err, setErr] = useState(null)
      const [dataSource, setDataSource] = useState(null)
      const [mod, setMod] = useState('资料分析'); const [idx, setIdx] = useState(0)
      const [bank, setBank] = useState('all') // 题库切换：all / zhenti / skill / custom
      const [paperPick, setPaperPick] = useState(false) // 整卷做题：选卷面板
      const [papers, setPapers] = useState(null)        // 整卷清单
      const [paperFilter, setPaperFilter] = useState({ subject: '行测', region: '全部', year: '全部' })
      const [picked, setPicked] = useState(null) // 当前题用户选的字母
      const [answered, setAnswered] = useState({}) // {qid: 'A'} 已作答记录
      const [aiExp, setAiExp] = useState({}) // {qid: {loading, text}} 每题 AI 讲解缓存
      const [impOpen, setImpOpen] = useState(false); const [impText, setImpText] = useState(''); const [impMod, setImpMod] = useState('资料分析')
      const [examRun, setExamRun] = useState(null) // 全真模考：{paper:[q], answers:{}, startTs, durationSec, remain, submitted, name}
      const [examPick, setExamPick] = useState(false) // 是否正在选模考类型
      // 题干高亮：{qid: html} 存在 settings.highlights；当前题的划词工具栏状态
      const [marks, setMarks] = useState({})
      const [hlBar, setHlBar] = useState(null) // {x,y} 划词工具栏位置，null 表示不显示
      const stemRef = useRef(null)
      const restoredRef = useRef(false)
      const submitGuardRef = useRef(false)
      const loadAll = () => Promise.all([api('/questions'), api('/state'), api('/refs').catch(() => ({}))]).then(([d, s, r]) => {
        setQs(d.questions || []); setState(s); setDataSource(r.skillDir || null)
        // 首次加载：恢复上次做题进度（模块/题序/已答记录）+ 未交卷的模考
        if (!restoredRef.current) {
          restoredRef.current = true
          const pp = (s.settings && s.settings.practiceProgress) || null
          if (pp) {
            if (pp.mod) setMod(pp.mod)
            if (typeof pp.idx === 'number') setIdx(pp.idx)
            if (pp.answered && typeof pp.answered === 'object') setAnswered(pp.answered)
          }
          if (s.settings && s.settings.practiceBank) setBank(s.settings.practiceBank)
          if (s.settings && s.settings.highlights) setMarks(s.settings.highlights)
          const mr = (s.settings && s.settings.mockRun) || null
          if (mr && Array.isArray(mr.paper) && mr.paper.length) {
            // 重算剩余时间（可能已过很久），未交卷则续上，已交卷则显示成绩
            const remain = mr.submitted ? 0 : Math.max(0, (mr.durationSec || 0) - Math.floor((Date.now() - (mr.startTs || Date.now())) / 1000))
            setExamRun({ ...mr, remain })
          }
        }
      }).catch(e => setErr(String(e.message || e)))
      useEffect(() => { loadAll() }, [])
      // 进度变化 → 节流写回后端 settings.practiceProgress（重启后可恢复）
      const saveProgress = (patch) => api('/settings', { method: 'POST', body: JSON.stringify({ settings: { practiceProgress: patch } }) }).catch(() => {})
      useEffect(() => {
        if (!restoredRef.current) return undefined
        const t = setTimeout(() => { saveProgress({ mod, idx, answered }) }, 500)
        return () => clearTimeout(t)
      }, [mod, idx, answered])
      // 全真模考倒计时
      useEffect(() => {
        if (!examRun || examRun.submitted) return undefined
        const id = setInterval(() => setExamRun(r => {
          if (!r || r.submitted) return r
          const remain = Math.max(0, r.durationSec - Math.floor((Date.now() - r.startTs) / 1000))
          if (remain <= 0 && !submitGuardRef.current) {
            submitGuardRef.current = true
            setTimeout(() => { try { submitExam(r) } catch (e) { /* */ } }, 0)
            return { ...r, remain: 0 }
          }
          return { ...r, remain }
        }), 1000)
        return () => clearInterval(id)
      }, [examRun && examRun.startTs, examRun && examRun.submitted])
      // 重新渲染后，若当前题已有 AI 标注，重新画到题干上（防被 React 重写冲掉）
      useEffect(() => {
        try {
          const cid = window.__gkCurQid
          const am = cid && aiExp[cid] && aiExp[cid].marks
          if (am && am.length && stemRef.current) applyAnnotations(cid, am)
        } catch (e) { /* */ }
      }, [idx, mod, aiExp, marks])
      if (err) return h('div', { className: 'gk-err' }, '读取题库失败：' + err)
      if (!qs) return h('div', { className: 'gk-loading' }, '正在装配题库…')
      if (!dataSource && !qs.length) return h('div', { className: 'gk-empty2', style: { padding: 28 } },
        h('h3', null, '尚未配置资料源'),
        h('p', null, '本插件不内置课程或题库。请在插件设置里填写你有权使用的本地资料目录（skillDir），或设置环境变量 STUDY_WORKBENCH_SKILL_DIR；也可以在「＋ 导入」里添加自己的题目。'))
      const st = state.settings || {}; const wrong = state.wrong || []; const favs = st.favorites || []
      // 题库归属：zhenti=真题库(gwy-*) / skill=技能自带练习 / custom=自己导入
      const bankOf = (q) => q.bank || (String(q.id || '').startsWith('u-') ? 'custom' : 'skill')
      const bankCounts = { all: qs.length, zhenti: 0, skill: 0, custom: 0 }
      qs.forEach(q => { const b = bankOf(q); bankCounts[b] = (bankCounts[b] || 0) + 1 })
      const effBank = bank
      const pool = effBank === 'all' ? qs : qs.filter(q => bankOf(q) === effBank)
      const qById = new Map(qs.map(q => [q.id, q]))
      const wrongIn = bank === 'all' ? wrong : wrong.filter(w => { const qq = qById.get(w.id); return qq ? bankOf(qq) === bank : false })
      const realModules = MODULE_ORDER.filter(m => pool.some(q => q.module === m))
      const sources = realModules.slice()
      if (wrongIn.length) sources.push('错题重练')
      const favQs = pool.filter(q => favs.indexOf(q.id) >= 0)
      if (favQs.length) sources.push('收藏')
      const useMod = sources.indexOf(mod) >= 0 ? mod : (sources[0] || '（空）')
      let list
      if (useMod === '错题重练') list = wrongIn.map(w => ({ id: w.id, module: w.module, title: w.title, body: w.body, answer: w.answer }))
      else if (useMod === '收藏') list = favQs
      else if (!sources.length) list = [{ id: 'none', module: '（空）', title: '这个题库还没有题', body: '点上方「＋ 导入」粘贴题目；或把 .md / .txt / .json 放进 ~/.dsh/study-workbench/questions/（文件名不要以 gwy- 开头，就会归到「自定义」）。', answer: '' }]
      else list = pool.filter(q => q.module === useMod)
      if (!list.length) list = [{ id: 'none', module: useMod, title: '暂无题目', body: '（这里还没有可练的题）', answer: '' }]
      const ci = idx % list.length
      const q = list[ci]
      window.__gkCurQid = q.id
      const isFav = favs.indexOf(q.id) >= 0
      const parsed = parseQuestion(q.body)
      const answer = parsed.answer || q.answer || ''
      const hasOpts = Object.keys(parsed.opts).length >= 2
      const optsPH = !!parsed.optsPlaceholder
      const chosen = picked
      const revealIt = chosen != null || !!answered[q.id]
      const userPicked = chosen != null ? chosen : answered[q.id]
      const isRight = userPicked && answer && userPicked === answer
      const resetQ = () => { setPicked(null) }
      const gotoTab = (n) => { setIdx(((n % list.length) + list.length) % list.length); setPicked(null) }
      const pick = (m) => { setMod(m); setIdx(0); setPicked(null) }
      const pickBank = (b) => { setBank(b); setIdx(0); setPicked(null); api('/settings', { method: 'POST', body: JSON.stringify({ settings: { practiceBank: b } }) }).catch(() => {}) }
      const logAttempt = (result) => api('/log', { method: 'POST', body: JSON.stringify({ entry: { module: q.module, id: q.id, result } }) })
      const addWrong = () => api('/wrong', { method: 'POST', body: JSON.stringify({ action: 'add', item: { id: q.id, module: q.module, title: q.title, answer, body: q.body } }) })
      // 无内置解析时：让 AI 现算这道题的答案与解析，内联显示
      const askAI = () => {
        const qid = q.id
        const optLines = Object.keys(parsed.opts).map(L => L + '. ' + parsed.opts[L]).join('\n')
        const isEssay = q.module === '申论' || Object.keys(parsed.opts).length < 2
        const isFill = /画横线|依次填[入人]|依次填入画横线|填入横线/.test(parsed.stem)
        let instr
        if (isEssay) {
          instr = '请讲解这道' + q.module + '题：先给出参考答案/示范作答（按题型结构，含要点与规范表达），再讲「审题→找点→分类→书写」的思路和评分要点。'
        } else if (isFill) {
          instr = '这是逻辑填空题（题干中的横线在扫描时可能丢失，显示为断句或空白）。请：①先给正确答案；②把题干按原文还原，用 ____ 标出每个空格；③**逐空讲解**——第一空、第二空、第三空分别该填什么词、为什么（词义+语境），并说明其余选项为何不合适；④给易错提示。题目：'
        } else {
          instr = '请解答这道' + q.module + '题，先给正确答案（A/B/C/D），再按「题型识别→解题思路→速算/推理过程→易错点」讲解。'
        }
        const fmt = ''
        const head = isFill ? instr : (instr + '题目：\n')
        const userMsg = head + parsed.stem + (isEssay ? '' : '\n' + optLines)
        setAiExp(a => ({ ...a, [qid]: { loading: true, text: '' } }))
        api('/chat', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: userMsg }], context: { module: q.module, question: parsed.stem, wantMarks: true } }) })
          .then(r => {
            if (r.error) { setAiExp(a => ({ ...a, [qid]: { loading: false, text: 'AI 讲解答复失败：' + r.error } })); return }
            const em = extractMarksAndClean(r.text || '（无回答）')
            const raw = em.disp || '（无回答）'; const aiMarks = em.marks
            setAiExp(a => ({ ...a, [qid]: { loading: false, text: raw, marks: aiMarks } }))
            if (aiMarks.length) setTimeout(() => applyAnnotations(qid, aiMarks), 0)
          })
          .catch(e => { setAiExp(a => ({ ...a, [qid]: { loading: false, text: 'AI 讲解答复失败：' + e.message } })) })
      }
      // 把 AI 标注尽量画到题干上：按逐字片段定位，高亮并加下划线（解析标注样式，区分手动高亮）
      const applyAnnotations = (qid, list) => {
        const el = stemRef.current; if (!el) return
        // 先清掉旧的解析标注
        el.querySelectorAll('.gk-anno').forEach(n => { const p = n.parentNode; while (n.firstChild) p.insertBefore(n.firstChild, n); p.removeChild(n) })
        let html = el.innerHTML
        // 用文本节点定位，逐个包裹（从长到短，避免嵌套冲突）
        const sorted = list.filter(x => x && x.text && x.text.trim().length >= 2).sort((a, b) => b.text.length - a.text.length)
        for (const mk of sorted) {
          const esc = mk.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          // 只在纯文本（不在已有标签属性里）里替换：用 DOM 遍历文本节点更稳，这里用简易方式——替换第一个不跨标签的匹配
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          let node; let done = false
          while ((node = walker.nextNode())) {
            if (done) break
            if (node.parentNode.closest('.gk-anno')) continue
            const idx = (node.nodeValue || '').indexOf(mk.text)
            if (idx >= 0) {
              const r = document.createRange()
              r.setStart(node, idx); r.setEnd(node, idx + mk.text.length)
              const span = document.createElement('span')
              span.className = 'gk-anno'
              span.title = mk.note || ''
              try { r.surroundContents(span); done = true } catch (e) { /* 跨节点无法包，跳过 */ }
            }
          }
        }
      }
      // 用户点选项：判定 + 记录
      const choose = (L) => {
        if (revealIt) return
        setPicked(L)
        setAnswered(a => ({ ...a, [q.id]: L }))
        // 本题没有内置答案时不能判错：只记「已作答」，不写 wrong、不进错题本
        if (!answer) { bump && bump(); return }
        const ok = L === answer
        logAttempt(ok ? 'right' : 'wrong').then(() => { if (!ok) addWrong(); bump && bump() }).catch(() => {})
      }
      const toggleFav = () => {
        const nextFav = isFav ? favs.filter(x => x !== q.id) : favs.concat([q.id])
        api('/settings', { method: 'POST', body: JSON.stringify({ settings: { favorites: nextFav } }) }).then(() => loadAll()).catch(() => {})
      }
      // 题干划词高亮：选中文字 → 弹颜色 → 应用背景色 → 存 settings.highlights[qid]
      const HL_COLORS = [['#ffe066', '黄'], ['#a5d8ff', '蓝'], ['#b2f2bb', '绿'], ['#ffc9c9', '红']]
      const saveMarks = (qid, html) => { setMarks(m => { const nm = { ...m, [qid]: html }; api('/settings', { method: 'POST', body: JSON.stringify({ settings: { highlights: nm } }) }).catch(() => {}); return nm }) }
      const onStemMouseUp = () => {
        try {
          const sel = window.getSelection(); if (!sel || sel.isCollapsed) { setHlBar(null); return }
          const range = sel.getRangeAt(0); const el = stemRef.current
          if (!el || !el.contains(range.commonAncestorContainer)) { setHlBar(null); return }
          const rect = range.getBoundingClientRect()
          setHlBar({ x: rect.left + rect.width / 2, y: rect.top - 8 })
        } catch (e) { setHlBar(null) }
      }
      const applyHL = (color) => {
        try {
          document.execCommand('hiliteColor', false, color)
          document.execCommand('backColor', false, color)
        } catch (e) { /* */ }
        setHlBar(null)
        if (stemRef.current) saveMarks(q.id, stemRef.current.innerHTML)
        try { window.getSelection().removeAllRanges() } catch (e) { /* */ }
      }
      const clearHL = () => {
        try { document.execCommand('hiliteColor', false, 'transparent'); document.execCommand('backColor', false, 'transparent'); document.execCommand('removeFormat') } catch (e) { /* */ }
        setHlBar(null)
        if (stemRef.current) { saveMarks(q.id, stemRef.current.innerHTML) }
      }
      // 切换题目后按保存的 html 还原题干（无则用 mdToStemHtml 正常渲染，交给 dangerouslySetInnerHTML）

      const random = () => { gotoTab(Math.floor(Math.random() * list.length)) }
      const doImport = () => { if (!impText.trim()) return; api('/questions/import', { method: 'POST', body: JSON.stringify({ module: impMod, raw: impText }) }).then(() => { setImpOpen(false); setImpText(''); return loadAll() }).catch(e => alert('导入失败：' + e.message)) }
      const score = (() => { const ids = list.map(x => x.id); let r = 0, t = 0; Object.keys(answered).forEach(id => { if (ids.indexOf(id) >= 0) { t += 1; const qq = list.find(x => x.id === id); const p = parseQuestion(qq.body); if (answered[id] === (p.answer || qq.answer)) r += 1 } }); return { r, t } })()
      // ===== 全真模考 =====
      // 模考状态持久化：切 tab/重挂后能从后端恢复（避免做到一半丢失）
      const saveRun = (run) => api('/settings', { method: 'POST', body: JSON.stringify({ settings: { mockRun: run } }) }).catch(() => {})
      const startExam = (payload) => {
        setExamPick(false)
        const body = typeof payload === 'string' ? { examId: payload } : payload
        api('/mock/paper', { method: 'POST', body: JSON.stringify({ ...body, bank: effBank }) }).then(r => {
          if (!r || !r.ok) { alert('组卷失败：' + (r && r.error || '未知')); return }
          const run = { name: r.name, paper: r.questions, answers: {}, startTs: Date.now(), durationSec: r.durationSec, remain: r.durationSec, submitted: false, note: r.note }
          setExamRun(run); setIdx(0); saveRun(run)
        }).catch(e => alert('组卷失败：' + e.message))
      }
      const examChoose = (qid, L) => { if (examRun && !examRun.submitted) setExamRun(r => { const nr = { ...r, answers: { ...r.answers, [qid]: L } }; saveRun(nr); return nr }) }
      const submitExam = (run) => {
        const rr = run || examRun; if (!rr || rr.submitted) return
        submitGuardRef.current = true
        let right = 0, graded = 0, ungraded = 0
        const modStat = {}
        rr.paper.forEach(qp => {
          const p = parseQuestion(qp.body); const ans = p.answer || qp.answer || ''
          const pickedL = rr.answers[qp.id]
          modStat[qp.module] = modStat[qp.module] || { r: 0, t: 0 }
          if (!ans) { ungraded += 1; return }
          if (!pickedL) return // 未答不计
          graded += 1
          const ok = pickedL === ans
          if (ok) right += 1
          modStat[qp.module].t += 1
          if (ok) modStat[qp.module].r += 1
          // 写入全局 log：对→right 错→wrong（错题进错题本，且下次模考还会出现）
          api('/log', { method: 'POST', body: JSON.stringify({ entry: { module: qp.module, id: qp.id, result: ok ? 'right' : 'wrong' } }) }).catch(() => {})
          if (!ok) api('/wrong', { method: 'POST', body: JSON.stringify({ action: 'add', item: { id: qp.id, module: qp.module, title: qp.title, answer: ans, body: qp.body } }) }).catch(() => {})
        })
        const answered = Object.keys(rr.answers).length
        const total = rr.paper.length
        const acc = graded ? Math.round(right / graded * 100) : 0
        const usedMin = Math.max(1, Math.round((Date.now() - rr.startTs) / 60000))
        // 存一条模考记录（可在总览/规划的历史里看到）
        const modArr = Object.keys(modStat).map(m => ({ m, right: modStat[m].r, total: modStat[m].t, acc: modStat[m].t ? Math.round(modStat[m].r / modStat[m].t * 100) : null }))
        api('/exams', { method: 'POST', body: JSON.stringify({ action: 'add', exam: {
          title: rr.name, date: todayStr(), minutes: usedMin, total: null,
          modules: modArr,
          improve: '答对 ' + right + ' / 已判 ' + graded + '（正确率 ' + acc + '%）· 共答 ' + answered + ' / ' + total + ' 题' + (ungraded ? ' · ' + ungraded + ' 题无内置答案待核对' : ''),
        } }) }).catch(() => {})
        setExamRun(r => {
          const nr = { ...r, submitted: true, result: { right, graded, ungraded, answered, total, usedMin, acc } }
          saveRun(nr)
          return nr
        })
        bump && bump()
      }
      const exitExam = () => { setExamRun(null); setIdx(0); submitGuardRef.current = false; saveRun(null) }
      // ===== 整卷做题（真实试卷，题序/题量/配图与原卷一致）=====
      const openPapers = () => {
        setPaperPick(true)
        api('/papers').then(d => setPapers(d.papers || [])).catch(e => setErr(String(e.message || e)))
      }
      const startPaper = (p) => {
        api('/paper?id=' + encodeURIComponent(p.id)).then(d => {
          if (!d || !Array.isArray(d.questions) || !d.questions.length) { alert('读取整卷失败：卷为空'); return }
          const mins = d.subject === '申论' ? 150 : 120
          const run = { name: d.title || p.title || p.id, paper: d.questions, answers: {}, startTs: Date.now(), durationSec: mins * 60, remain: mins * 60, submitted: false, note: '整卷 · ' + d.questions.length + ' 题 · ' + (d.subject || '') + (d.paperType ? ' ' + d.paperType : '') }
          setPaperPick(false); setExamRun(run); setIdx(0); saveRun(run)
        }).catch(e => alert('读取整卷失败：' + (e.message || e)))
      }
      const renderPaperPicker = () => {
        const list = papers || []
        const f = paperFilter
        const subjects = [...new Set(list.map(p => p.subject).filter(Boolean))]
        const inSub = p => !f.subject || f.subject === '全部' || p.subject === f.subject
        const regions = ['全部', ...[...new Set(list.filter(inSub).map(p => p.region).filter(Boolean))].sort()]
        const inReg = p => inSub(p) && (!f.region || f.region === '全部' || p.region === f.region)
        const years = ['全部', ...[...new Set(list.filter(inReg).map(p => p.year).filter(Boolean))].sort((a, b) => b - a)]
        const shown = list.filter(p => inReg(p) && (!f.year || f.year === '全部' || String(p.year) === String(f.year)))
        return h('div', { className: 'gk-practice', style: { display: 'block' } },
          h('div', { style: { maxWidth: 760, margin: '24px auto', padding: '0 12px' } },
            h('h2', { style: { fontSize: 20, fontWeight: 600, marginBottom: 6 } }, '📄 整卷做题'),
            h('p', { style: { color: 'var(--gk-sec)', fontSize: 13, lineHeight: 1.8, marginBottom: 12 } }, '按真实试卷整卷练习：题序、题量、配图与原卷一致；行测 120 分钟、申论 150 分钟，交卷后自动判分并进错题本。'),
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' } },
              h('div', { style: { display: 'flex', gap: 6 } }, ['全部'].concat(subjects).map(s => h('button', { key: s, className: 'gk-pill' + (f.subject === s ? ' is-on' : ''), onClick: () => setPaperFilter({ subject: s, region: '全部', year: '全部' }) }, s))),
              h('select', { className: 'gk-input', style: { height: 30 }, value: f.region, onChange: e => setPaperFilter({ ...f, region: e.target.value, year: '全部' }) }, regions.map(r => h('option', { key: r, value: r }, r === '全部' ? '全部地区' : r))),
              h('select', { className: 'gk-input', style: { height: 30 }, value: f.year, onChange: e => setPaperFilter({ ...f, year: e.target.value }) }, years.map(y => h('option', { key: y, value: y }, y === '全部' ? '全部年份' : y + ' 年')))
            ),
            papers === null ? h('div', { className: 'gk-loading' }, '正在读取卷清单…')
              : shown.length ? h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
                shown.map(p => h('button', { key: p.id, className: 'gk-qcard', style: { padding: '12px 14px', textAlign: 'left' }, onClick: () => startPaper(p) },
                  h('span', { className: 'gk-qc-ic' }, p.subject === '申论' ? '✍️' : '📄'),
                  h('div', null, h('b', null, `${p.year || ''} ${p.region || ''} ${p.subject || ''}${p.paperType ? ' · ' + p.paperType : ''}`), h('span', null, `${p.questions || '?'} 题`))))
              ) : h('div', { className: 'gk-loading' }, '这个筛选下没有卷'),
            h('button', { className: 'gk-btn', style: { marginTop: 16 }, onClick: () => setPaperPick(false) }, '← 返回练习')
          )
        )
      }
      const renderExamPicker = () => h('div', { className: 'gk-practice', style: { display: 'block' } },
        h('div', { style: { maxWidth: 620, margin: '24px auto', padding: '0 12px' } },
          h('h2', { style: { fontSize: 20, fontWeight: 600, marginBottom: 6 } }, '🎯 全真模考'),
          h('p', { style: { color: 'var(--gk-sec)', fontSize: 13, lineHeight: 1.8, marginBottom: 16 } }, '从题库随机抽题组卷，做对过的题不再出现，做错的题会再次出现。'),
          h('div', { className: 'gk-pick-label' }, '整套模考 · 练节奏'),
          [['xinjiang', '新疆区考 · 行测', '115 题 · 120 分钟'], ['guokao', '国考 · 行测', '135 题 · 120 分钟'], ['shengkao', '省考 · 行测', '125 题 · 120 分钟']].map(([id, name, desc]) =>
            h('button', { key: id, className: 'gk-qcard', style: { width: '100%', marginBottom: 8, padding: '13px 16px' }, onClick: () => startExam(id) },
              h('span', { className: 'gk-qc-ic' }, '📝'), h('div', null, h('b', null, name), h('span', null, desc)))
          ),
          h('div', { className: 'gk-pick-label', style: { marginTop: 16 } }, '单模块模考 · 练速度'),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
            [['资料分析', '20 题 · 25 分钟'], ['数量关系', '15 题 · 12 分钟'], ['判断推理', '40 题 · 35 分钟'], ['言语理解', '40 题 · 35 分钟'], ['常识判断', '20 题 · 8 分钟']].map(([mod, desc]) =>
              h('button', { key: mod, className: 'gk-qcard', style: { padding: '12px 14px' }, onClick: () => startExam({ module: mod }) },
                h('span', { className: 'gk-qc-ic' }, '⏱'), h('div', null, h('b', null, mod), h('span', null, desc)))
            )
          ),
          h('button', { className: 'gk-btn', style: { marginTop: 16 }, onClick: () => setExamPick(false) }, '← 返回练习')
        )
      )
      const renderExam = (run) => {
        const paper = run.paper
        const ci = idx % paper.length
        const qp = paper[ci]
        const p = parseQuestion(qp.body)
        const pickedL = run.answers[qp.id]
        const sub = run.submitted
        const res = run.result
        return h('div', { className: 'gk-practice' },
          h('div', { className: 'gk-practice-main' },
            // 模考横条：卷名 + 倒计时 + 交卷
            h('div', { className: 'gk-exam-bar' },
              h('b', null, run.name),
              h('span', { style: { flex: 1 } }),
              sub ? h('span', { className: 'gk-exam-clock done' }, '已交卷') : h('span', { className: 'gk-exam-clock' + (run.remain < 300 ? ' urgent' : '') }, '⏱ ' + fmtClock(run.remain)),
              sub ? h('button', { className: 'gk-btn primary', style: { height: 28 }, onClick: exitExam }, '退出模考') : h('button', { className: 'gk-btn primary', style: { height: 28 }, onClick: () => { if (confirm('确定交卷？')) submitExam() } }, '交卷')
            ),
            run.note && !sub ? h('div', { style: { fontSize: 12, color: 'var(--gk-helper)', marginBottom: 6 } }, run.note) : null,
            // 交卷成绩单
            sub && res ? h('div', { className: 'gk-exam-result' },
              h('div', { className: 'gk-er-big' }, res.graded ? res.acc + '%' : '—'),
              h('div', { className: 'gk-er-meta' }, '答对 ' + res.right + ' / 已判 ' + res.graded + ' 题；共答 ' + res.answered + ' / ' + res.total + ' 题' + (res.usedMin ? '；用时约 ' + res.usedMin + ' 分钟' : '') + (res.ungraded ? '；' + res.ungraded + ' 题无内置答案待核对' : ''))
            ) : null,
            // 整卷回顾：每题对/错/未答，点击跳转
            sub ? h('div', { className: 'gk-review' },
              h('div', { className: 'gk-rail-label', style: { marginBottom: 8 } }, '整卷回顾（点击跳题）'),
              h('div', { className: 'gk-review-grid' }, paper.map((it, i) => {
                const pp = parseQuestion(it.body); const ans = pp.answer || it.answer || ''
                const ua = run.answers[it.id]
                let cls = 'gk-rv'
                if (!ans) cls += ' rv-unk'
                else if (!ua) cls += ' rv-blank'
                else if (ua === ans) cls += ' rv-right'
                else cls += ' rv-wrong'
                return h('button', { key: it.id || i, className: cls + (i === ci ? ' rv-cur' : ''), onClick: () => setIdx(i), title: (pp.stem || '').slice(0, 30) },
                  String(i + 1), h('span', null, !ans ? '?' : !ua ? '·' : ua === ans ? '✓' : '✗'))
              }))
            ) : null,
            h('div', { className: 'gk-q-meta' },
              h('span', { className: 'gk-mono' }, '第 ' + (ci + 1) + ' / ' + paper.length + ' 题 · ' + qp.module),
              h('span', { style: { flex: 1 } }),
              h('button', { className: 'gk-btn', onClick: () => { setIdx(((ci - 1) + paper.length) % paper.length) } }, '上一题'),
              h('button', { className: 'gk-btn', onClick: () => { setIdx((ci + 1) % paper.length) } }, '下一题')
            ),
            h('div', { className: 'gk-q' },
              (function () { const t = dispTitle(qp, p.stem); return t ? h('h3', null, t) : null })(),
              h('div', { className: 'gk-article gk-stem', ref: stemRef, style: { marginBottom: 12 }, onMouseUp: onStemMouseUp }, renderMd(p.stem)),
              Object.keys(p.opts).length >= 2
                ? h('div', { className: 'gk-options' }, ['A','B','C','D'].filter(L => p.opts[L] != null).map(L => {
                    let st = ''
                    if (sub) { const ans = p.answer || qp.answer; if (ans) st = L === ans ? 'right' : (L === pickedL ? 'wrong' : 'dim'); else if (L === pickedL) st = 'on' }
                    else if (L === pickedL) st = 'on'
                    return h('button', { key: L, className: 'gk-opt' + (st ? ' is-' + st : ''), onClick: () => examChoose(qp.id, L), disabled: sub },
                      h('span', { className: 'gk-opt-l' }, L), h('span', { className: 'gk-opt-t' }, optContent(p.opts[L])))
                  }))
                : h('div', { className: 'gk-reveal-hint' }, '本题需对照配图 / 文字作答。'),
              p.optsPlaceholder ? h('div', { className: 'gk-reveal-hint' }, '⚠ 本题的选项是图（A/B/C/D 的图形在题干图里），这里只显示字母占位，点选项判分仅供参考。') : null,
              sub ? h('div', { className: 'gk-actions', style: { marginTop: 12 } },
                h('button', { className: 'gk-btn', onClick: () => openAssistant({ module: qp.module, wantMarks: true, logicFill: /画横线|依次填[入人]/.test(p.stem), onAnnotate: (ms) => { setAiExp(a => ({ ...a, [qp.id]: { ...(a[qp.id] || { loading: false, text: '' }), marks: ms } })); applyAnnotations(qp.id, ms) }, question: p.stem + '\n' + Object.keys(p.opts).map(L => L + '. ' + p.opts[L]).join('\n') }) }, '🤖 问助手讲这题')
              ) : null
            )
          ),
          h('aside', { className: 'gk-answerside' },
            h('div', { className: 'gk-rail-label' }, '答题卡 · ' + Object.keys(run.answers).length + '/' + paper.length),
            h('div', { className: 'gk-qgrid' }, paper.map((it, i) => h('button', { key: it.id || i, className: 'gk-qnum' + (i === ci ? ' is-on' : '') + (run.answers[it.id] ? ' is-done' : ''), onClick: () => setIdx(i) }, String(i + 1)))),
            h('div', { className: 'gk-rail-label', style: { marginTop: 12 } }, run.name)
          )
        )
      }
      if (examRun) return renderExam(examRun)
      if (examPick) return renderExamPicker()
      if (paperPick) return renderPaperPicker()
      return h('div', { className: 'gk-practice' },
        // 划词高亮浮动工具条
        hlBar ? h('div', { className: 'gk-hlbar', style: { position: 'fixed', left: hlBar.x, top: hlBar.y, transform: 'translate(-50%,-100%)' }, onMouseDown: e => e.preventDefault() },
          h('span', { className: 'gk-hlbar-l' }, '标记'),
          HL_COLORS.map(([c, name]) => h('button', { key: c, className: 'gk-hlsw', title: name, style: { background: c }, onClick: () => applyHL(c) })),
          h('button', { className: 'gk-hlclr', title: '清除', onClick: clearHL }, '✕')
        ) : null,
        h('div', { className: 'gk-practice-main' },
          // 顶部操作条：模考入口（手动计时已并入全真模考）
          h('div', { className: 'gk-pbar' },
            h('span', { className: 'gk-rail-label', style: { margin: 0 } }, '练习'),
            h('span', { style: { flex: 1 } }),
            h('button', { className: 'gk-btn', style: { height: 30, padding: '0 14px', marginRight: 8 }, onClick: openPapers }, '📄 整卷做题'),
            h('button', { className: 'gk-btn primary', style: { height: 30, padding: '0 16px' }, onClick: () => setExamPick(true) }, '🎯 全真模考 / 单模块计时')
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 } },
            h('span', { className: 'gk-rail-label', style: { margin: 0 } }, '题库'),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              [['all', '全部', '所有题库'], ['zhenti', '真题', 'gwy-zhenti 转换来的真题（questions/gwy-*.md）'], ['skill', '资料源练习', '你配置的本地资料源 examples/ 中的练习题'], ['custom', '自定义', '你自己导入的题：点「＋ 导入」，或把文件放进 questions/（文件名不以 gwy- 开头）']]
                .map(([id, label, tip]) => h('button', { key: id, title: tip, className: 'gk-pill' + (effBank === id ? ' is-on' : ''), onClick: () => pickBank(id) }, label + ' ' + (bankCounts[id] || 0)))
            )
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 } },
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } }, sources.map(m => h('button', { key: m, className: 'gk-pill' + (useMod === m ? ' is-on' : ''), onClick: () => pick(m) }, m))),
            h('span', { style: { flex: 1 } }),
            score.t ? h('span', { className: 'gk-mono', style: { fontSize: 12, color: 'var(--gk-sec)' } }, '已答 ' + score.t + ' · 正确率 ' + Math.round(score.r / score.t * 100) + '%') : null
          ),
          h('div', { className: 'gk-q-meta' },
            h('span', { className: 'gk-mono' }, '第 ' + (ci + 1) + ' / ' + list.length + ' 题'),
            h('span', { style: { flex: 1 } }),
            h('button', { className: 'gk-btn', onClick: toggleFav, title: '收藏本题' }, isFav ? '★ 已收藏' : '☆ 收藏'),
            h('button', { className: 'gk-btn', onClick: () => setImpOpen(true) }, '＋ 导入'),
            h('button', { className: 'gk-btn', onClick: random }, '🎲 随机'),
            h('button', { className: 'gk-btn', onClick: () => gotoTab(ci - 1) }, '上一题'),
            h('button', { className: 'gk-btn', onClick: () => gotoTab(ci + 1) }, '下一题')
          ),
          h('div', { className: 'gk-q' },
            (function () { const t = dispTitle(q, parsed.stem); return t ? h('h3', null, t) : null })(),
            h('div', { className: 'gk-article gk-stem', ref: stemRef, contentEditable: true, suppressContentEditableWarning: true, spellCheck: false,
              style: { marginBottom: 12, position: 'relative', userSelect: 'text', outline: 'none' },
              onMouseUp: onStemMouseUp,
              onKeyDown: e => { if (!(e.ctrlKey || e.metaKey)) e.preventDefault() },
              onPaste: e => e.preventDefault(),
              dangerouslySetInnerHTML: { __html: stemHtmlFor(q, parsed, marks) } }),
            !parsed.stem.trim() ? h('div', { className: 'gk-reveal-hint' }, '⚠ 本题题干在题库里缺失（OCR 未识别），可点「问助手」用图片/解析挽回。') : null,
            hasOpts
              ? h('div', { className: 'gk-options' }, ['A','B','C','D'].filter(L => parsed.opts[L] != null).map(L => {
                  const state = revealIt ? (L === answer ? 'right' : (L === userPicked ? 'wrong' : 'dim')) : (L === picked ? 'on' : '')
                  return h('button', { key: L, className: 'gk-opt' + (state ? ' is-' + state : ''), onClick: () => choose(L), disabled: revealIt },
                    h('span', { className: 'gk-opt-l' }, L),
                    h('span', { className: 'gk-opt-t' }, optContent(parsed.opts[L])))
                }))
              : h('div', { className: 'gk-reveal-hint' }, '本题为文字作答 / 无标准选项，作答后对照解析。'),
            optsPH ? h('div', { className: 'gk-reveal-hint' }, '⚠ 本题的选项是图（A/B/C/D 的图形在题干图里），这里只显示字母占位，点选项判分仅供参考。') : null,
            hasOpts ? null : (!revealIt ? h('button', { className: 'gk-btn primary', onClick: () => setPicked('_'), style: { marginTop: 12 } }, '看答案解析') : null),
            revealIt ? h('div', { className: 'gk-reveal' },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 } },
                hasOpts ? h('span', { className: 'gk-verdict ' + (isRight ? 'ok' : userPicked && answer ? 'no' : 'neutral') }, userPicked ? (answer ? (isRight ? '✓ 答对了' : '✗ 答错了') : '已作答 · 本题无内置答案') : '答案') : null,
                answer ? h('span', { className: 'gk-answer' }, '正确答案 ' + answer) : null
              ),
              parsed.refAnswer ? h('div', { style: { marginTop: 8 } },
                h('div', { className: 'gk-rail-label', style: { marginBottom: 4 } }, '参考答案'),
                h('div', { className: 'gk-article gk-refans' }, renderMd(parsed.refAnswer))
              ) : null,
              parsed.analysis ? h('div', { className: 'gk-article', style: { marginTop: 6 } }, renderMd(parsed.analysis)) : null,
              !parsed.analysis ? (aiExp[q.id]
                ? h('div', { className: 'gk-article gk-ai-exp', style: { marginTop: 6 } },
                    aiExp[q.id].loading ? h('div', { style: { color: 'var(--gk-sec)' } }, '🤖 AI 正在讲解…') : renderMd(aiExp[q.id].text))
                : h('button', { className: 'gk-btn primary', style: { marginTop: 8 }, onClick: askAI }, '🤖 AI 讲这道题（看答案解析）')
              ) : null,
              h('div', { className: 'gk-actions' },
                h('button', { className: 'gk-btn', onClick: () => { setPicked(null); setAnswered(a => { const n = { ...a }; delete n[q.id]; return n }) } }, '重做本题'),
                h('span', { style: { flex: 1 } }),
                h('button', { className: 'gk-btn', onClick: () => openAssistant({ module: q.module, wantMarks: true, logicFill: /画横线|依次填[入人]/.test(parsed.stem), onAnnotate: (ms) => { setAiExp(a => ({ ...a, [q.id]: { ...(a[q.id] || { loading: false, text: '' }), marks: ms } })); applyAnnotations(q.id, ms) }, question: parsed.stem + '\n' + Object.keys(parsed.opts).map(L => L + '. ' + parsed.opts[L]).join('\n') }) }, '🤖 问助手')
              )
            ) : null
          )
        ),
        h('aside', { className: 'gk-answerside' },
          h('div', { className: 'gk-rail-label' }, '答题卡'),
          h('div', { className: 'gk-qgrid' }, list.map((it, i) => {
            const ua = answered[it.id]
            const p = ua ? parseQuestion(it.body) : null
            const ok = ua && p && ua === (p.answer || it.answer)
            return h('button', { key: it.id || i, className: 'gk-qnum' + (i === ci ? ' is-on' : '') + (ua ? (ok ? ' is-right' : ' is-wrong') : ''), onClick: () => gotoTab(i), title: it.title }, String(i + 1))
          })),
          h('div', { className: 'gk-rail-label', style: { marginTop: 12 } }, useMod + ' · 共 ' + list.length + ' 题'),
          score.t ? h('div', { style: { fontSize: 12, color: 'var(--gk-sec)', marginTop: 4 } }, '已答 ' + score.t + ' · 正确率 ' + Math.round(score.r / score.t * 100) + '%') : null
        ),
        impOpen ? h('div', { className: 'gk-mask', onPointerDown: e => { if (e.target === e.currentTarget) setImpOpen(false) } },
          h('div', { className: 'gk-modal' },
            h('div', { className: 'gk-modal-head' }, h('h3', null, '导入题目'), h('button', { className: 'gk-dock-x', onClick: () => setImpOpen(false) }, '×')),
            h('div', { className: 'gk-modal-body' },
              h('div', { style: { fontSize: 12, color: 'var(--gk-sec)', lineHeight: 1.7, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                h('span', null, '批量导入：把 .md/.txt/.json 真题放到 '),
                h('code', { style: { fontFamily: 'var(--gk-mono)' } }, '~/.dsh/study-workbench/questions/'),
                h('button', { className: 'gk-btn', style: { height: 24, padding: '0 8px' }, onClick: () => { loadAll().then(() => { setImpOpen(false); alert('已扫描题目文件夹') }) } }, '扫描文件夹')),
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } }, h('span', { style: { fontSize: 12.5, color: 'var(--gk-sec)' } }, '模块'), h('select', { className: 'gk-input', value: impMod, onChange: e => setImpMod(e.target.value) }, MODULE_ORDER.concat(['其他']).map(m => h('option', { key: m, value: m }, m)))),
              h('textarea', { value: impText, onChange: e => setImpText(e.target.value), placeholder: '粘贴题干。用「## 标题」分段可一次导入多题；解析/答案写在同一段里即可。' })
            ),
            h('div', { className: 'gk-modal-foot' }, h('button', { className: 'gk-btn', onClick: () => setImpOpen(false) }, '取消'), h('button', { className: 'gk-btn primary', onClick: doImport }, '导入'))
          )
        ) : null
      )
    }

    // ============================ 错题本 ============================
    function buildWrongMd(list) { const lines = ['# 公考学习工作台 · 错题本', '']; list.forEach((w, i) => { lines.push('## ' + (i + 1) + '. ' + w.module + ' · ' + w.title); lines.push('- 答案：' + (w.answer || '—')); lines.push('- 错因：' + (w.cause || '未归因')); lines.push('- 状态：' + (w.mastered ? '已掌握' : '未掌握')); lines.push(''); lines.push(String(w.body || '').trim()); lines.push(''); lines.push('---'); lines.push('') }); return lines.join('\n') }
    function WrongTab({ ver, bump }) {
      const [state, setState] = useState(null); const [err, setErr] = useState(null); const [filter, setFilter] = useState('全部')
      const load = () => api('/state').then(setState).catch(e => setErr(String(e.message || e)))
      useEffect(() => { load() }, [ver])
      if (err) return h('div', { className: 'gk-err' }, '读取错题本失败：' + err)
      if (!state) return h('div', { className: 'gk-loading' }, '正在读取错题本…')
      const wrong = state.wrong || []
      const modules = ['全部']; wrong.forEach(w => { if (modules.indexOf(w.module) < 0) modules.push(w.module) })
      const list = wrong.filter(w => filter === '全部' || w.module === filter)
      const toggle = (w) => api('/wrong', { method: 'POST', body: JSON.stringify({ action: 'update', item: { id: w.id, mastered: !w.mastered } }) }).then(() => { load(); bump && bump() })
      const setCause = (w, c) => api('/wrong', { method: 'POST', body: JSON.stringify({ action: 'update', item: { id: w.id, cause: w.cause === c ? '' : c } }) }).then(() => { load(); bump && bump() })
      const del = (w) => api('/wrong', { method: 'POST', body: JSON.stringify({ action: 'remove', item: { id: w.id } }) }).then(() => { load(); bump && bump() })
      const exportMd = () => { const md = buildWrongMd(list); const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '学习错题本.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
      return h('div', { className: 'gk-wrong' },
        h('div', { className: 'gk-filters' }, modules.map(m => h('button', { key: m, className: 'gk-pill' + (filter === m ? ' is-on' : ''), onClick: () => setFilter(m) }, m)), h('span', { style: { flex: 1 } }), h('button', { className: 'gk-btn', onClick: exportMd, disabled: !list.length }, '导出 Markdown')),
        list.length ? h('div', { className: 'gk-wlist' }, list.map((w, i) => {
          const pq = parseQuestion(w.body || '')
          const t = dispTitle({ title: w.title || '' }, pq.stem)
          return h('div', { key: w.id || i, className: 'gk-wcard' + (w.mastered ? ' is-mastered' : '') },
            h('span', { className: 'gk-stamp' }, w.mastered ? '已掌握' : '错'),
            h('h4', null, (w.module ? w.module + ' · ' : '') + (t || '')),
            h('div', { className: 'gk-wmeta' }, (w.answer ? '正确答案 ' + w.answer + ' · ' : '') + (w.createdAt ? w.createdAt.slice(0, 10) : '')),
            pq.stem ? h('div', { className: 'gk-article', style: { margin: '4px 0 8px', fontSize: 13 } }, renderMd(pq.stem)) : null,
            Object.keys(pq.opts).length >= 2 ? h('div', { className: 'gk-options', style: { marginBottom: 8 } },
              ['A','B','C','D'].filter(L => pq.opts[L] != null).map(L => h('div', { key: L, className: 'gk-opt' + (w.answer && L === w.answer ? ' is-right' : ' is-dim') },
                h('span', { className: 'gk-opt-l' }, L), h('span', { className: 'gk-opt-t' }, optContent(pq.opts[L]))))
            ) : null,
            h('div', { className: 'gk-causes' },
              h('span', { className: 'gk-cause-label' }, '错因：'),
              CAUSE_TAGS.map(c => h('button', { key: c, className: 'gk-cause' + (w.cause === c ? ' is-on' : ''), onClick: () => setCause(w, c) }, c))
            ),
            h('div', { style: { display: 'flex', gap: 8, marginTop: 8 } }, h('button', { className: 'gk-btn', onClick: () => toggle(w) }, w.mastered ? '标记未掌握' : '标记已掌握'), h('button', { className: 'gk-btn', onClick: () => del(w) }, '删除'))
          )
        })) : h('div', { className: 'gk-empty' }, '错题本还是空的。\n去「刷题」做错的题会自动收进来；\n在「刷题」切到「错题重练」就能再练一遍。\n记错题时点上「错因」，AI 复盘才能对症。')
      )
    }

    // ============================ 规划（考情 + 备考节奏 + 任务 + 打卡） ============================
    const EXAM_OPTS = [['xinjiang', '新疆区考／联考'], ['guokao', '国考'], ['shengkao', '省考(通用)']]
    function PlanTab({ ver, bump, openAssistant }) {
      const [state, setState] = useState(null); const [exam, setExam] = useState(null); const [nt, setNt] = useState(''); const [err, setErr] = useState(null)
      const load = () => Promise.all([api('/state'), api('/exam')]).then(([s, d]) => { setState(s); setExam(d) }).catch(e => setErr(String(e.message || e)))
      useEffect(() => { load() }, [ver])
      if (err) return h('div', { className: 'gk-err' }, '读取规划失败：' + err)
      if (!state || !exam) return h('div', { className: 'gk-loading' }, '正在读取规划…')
      const st = state.settings || {}; const pr = st.examProfile || {}
      const checkins = st.checkins || []; const tasks = st.tasks || []
      const saveSet = (patch) => api('/settings', { method: 'POST', body: JSON.stringify({ settings: patch }) }).then(() => { load(); bump && bump() })
      const saveProfile = (patch) => api('/settings', { method: 'POST', body: JSON.stringify({ settings: { examProfile: { ...pr, ...patch } } }) }).then(() => load()).catch(() => {})
      const pickExam = (id) => api('/settings', { method: 'POST', body: JSON.stringify({ settings: { examId: id } }) }).then(() => load()).catch(() => {})
      const exams = exam.exams || {}; const sel = exam.selected || 'xinjiang'; const ex = exams[sel] || exams.xinjiang
      const set = new Set(checkins); const streak = calcStreak(checkins); const checkedToday = set.has(todayStr())
      const heat = []; const hd = new Date(todayStr() + 'T00:00:00'); hd.setDate(hd.getDate() - 27)
      for (let i = 0; i < 28; i++) { heat.push({ date: fmtDate(hd), on: set.has(fmtDate(hd)), today: fmtDate(hd) === todayStr() }); hd.setDate(hd.getDate() + 1) }
      const toggleCheckin = () => { let arr = checkins.slice(); if (checkedToday) arr = arr.filter(x => x !== todayStr()); else arr.push(todayStr()); saveSet({ checkins: arr }) }
      const examDate = st.examDate
      let daysLeft = null; if (examDate) daysLeft = Math.max(0, Math.round((new Date(examDate + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 86400000))
      const phases = []
      let curPhaseIdx = -1
      if (daysLeft !== null) {
        const b = Math.round(daysLeft * 0.4); const s = Math.round(daysLeft * 0.4); const sp = Math.max(0, daysLeft - b - s)
        phases.push(['基础', b, '搭框架：按模块过方法 + 每日小练，先把正确率做稳'], ['强化', s, '限时套题：按 25/35/35/12 切块，专攻薄弱题型'], ['冲刺', sp, '真题模考 + 错题回顾，稳住节奏与手感'])
        // 当前落在哪段：基础占前 b 天、强化中间 s 天、冲刺最后 sp 天
        if (daysLeft > s + sp) curPhaseIdx = 0
        else if (daysLeft > sp) curPhaseIdx = 1
        else curPhaseIdx = 2
      }
      // 摸底短板：正确率最低的模块
      const pr2 = st.examProfile || {}; const bl = pr2.baseline || {}
      const blMods = Object.keys(bl).filter(k => bl[k] !== '' && bl[k] != null).map(k => ({ m: k, v: Number(bl[k]) })).sort((a, b2) => a.v - b2.v)
      const weak = blMods[0]
      const addTask = () => { const t = nt.trim(); if (!t) return; const arr = tasks.concat([{ id: 't' + Date.now(), text: t, done: false }]); setNt(''); saveSet({ tasks: arr }) }
      const toggleTask = (id) => saveSet({ tasks: tasks.map(t => t.id === id ? { ...t, done: !t.done } : t) })
      const delTask = (id) => saveSet({ tasks: tasks.filter(t => t.id !== id) })
      return h('div', { className: 'gk-planpage' },
        // 左列：考试档案 + 科目信息
        h('div', { className: 'gk-sec' },
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 } },
            h('span', { className: 'gk-rail-label', style: { margin: 0 } }, '目标考试'),
            EXAM_OPTS.map(([id, label]) => h('button', { key: id, className: 'gk-pill' + (sel === id ? ' is-on' : ''), onClick: () => pickExam(id) }, label))
          ),
          h('h3', null, '我的报考档案'),
          h('div', { className: 'gk-field' }, h('label', null, '报考岗位/类别'), h('input', { className: 'gk-input', defaultValue: pr.post || '', placeholder: '如：县乡综合管理类 / 公安', onBlur: e => saveProfile({ post: e.target.value.trim() }) })),
          h('div', { className: 'gk-field' }, h('label', null, '加试科目'), h('input', { className: 'gk-input', defaultValue: pr.extra || '', placeholder: '如：公安专业科目 / 无', onBlur: e => saveProfile({ extra: e.target.value.trim() }) })),
          h('div', { className: 'gk-field' }, h('label', null, '每天可投入(小时)'), h('input', { className: 'gk-input', type: 'number', min: 0, step: 0.5, defaultValue: pr.dailyHours || '', placeholder: '如：3', onBlur: e => saveProfile({ dailyHours: e.target.value }) })),
          h('div', { className: 'gk-field' }, h('label', null, '行测目标分'), h('input', { className: 'gk-input', type: 'number', min: 0, max: 100, defaultValue: pr.targetScore || '', placeholder: '如：70', onBlur: e => saveProfile({ targetScore: e.target.value }) })),
          h('div', { className: 'gk-rail-label', style: { marginTop: 12 } }, '摸底：各模块当前正确率(%)'),
          MODULE_ORDER.map(m => h('div', { key: m, className: 'gk-baseline-row' },
            h('span', null, m),
            h('input', { className: 'gk-input', type: 'number', min: 0, max: 100, defaultValue: (pr.baseline && pr.baseline[m]) || '', placeholder: '—', onBlur: e => saveProfile({ baseline: { ...(pr.baseline || {}), [m]: e.target.value } }) })
          )),
          h('div', { className: 'gk-exam-hint' }, '填好档案与摸底后，点右上「让 AI 按我情况排计划」。'),
          h('div', { className: 'gk-rail-label', style: { marginTop: 14 } }, ex.name + ' · 科目'),
          h('div', { style: { fontSize: 12, color: 'var(--gk-sec)', lineHeight: 1.7 } },
            ex.subjects.map(s => s.subject + '（' + s.type + '·' + s.time + '分）').join('；'),
            ex.extra && ex.extra.length ? '；加试：' + ex.extra.map(x => x.name).join('、') : ''
          )
        ),
        // 右列：打卡 + 备考节奏
        h('div', { className: 'gk-sec' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
            h('h3', { style: { margin: 0, flex: 1 } }, '每日打卡'),
            openAssistant ? h('button', { className: 'gk-btn primary', onClick: () => openAssistant({ planRequest: true }) }, '🤖 让 AI 排计划') : null
          ),
          h('div', { className: 'gk-streak' }, h('b', null, String(streak)), h('span', null, '天连续打卡')),
          h('div', { className: 'gk-heat' }, heat.map((c, i) => h('i', { key: i, className: (c.on ? 'on' : '') + (c.today ? ' today' : ''), title: c.date }))),
          h('button', { className: 'gk-btn ' + (checkedToday ? '' : 'primary'), onClick: toggleCheckin }, checkedToday ? '✓ 今日已打卡（点击取消）' : '今日打卡'),
          h('h3', { style: { marginTop: 16 } }, '备考节奏'),
          daysLeft === null ? h('p', { style: { color: 'var(--gk-sec)', fontSize: 12.5, lineHeight: 1.8 } }, '在顶部设定考试日期，这里按剩余天数自动给出「基础 / 强化 / 冲刺」三段节奏。')
            : h('div', { className: 'gk-phase' },
              h('div', { style: { fontSize: 12, color: 'var(--gk-sec)', marginBottom: 6 } }, '距考试 ' + daysLeft + ' 天，当前处在「' + (phases[curPhaseIdx] ? phases[curPhaseIdx][0] : '') + '阶段」：'),
              phases.map(([name, days, tip], i) => h('div', { key: name, className: 'gk-phase-row' + (i === curPhaseIdx ? ' is-cur' : '') },
                h('span', { className: 'gk-pnum' }, days + 'd'),
                h('div', { className: 'gk-pbody' }, h('b', null, name + '阶段' + (i === curPhaseIdx ? '（当前）' : '')), h('p', null, tip))
              )),
              weak ? h('div', { className: 'gk-weak-tip' }, '📌 摸底最弱：' + weak.m + '（' + weak.v + '%），本阶段优先补这块 → ',
                h('button', { className: 'gk-btn', style: { height: 24, padding: '0 10px', fontSize: 12 }, onClick: () => openAssistant({ module: weak.m, planRequest: true }) }, '让 AI 针对它排练')) : null
            )
        ),
        // 整宽：今日任务
        h('div', { className: 'gk-sec gk-full' },
          h('h3', null, '今日任务'),
          h('div', { className: 'gk-tasks' },
            tasks.length ? tasks.map(t => h('div', { key: t.id, className: 'gk-task' + (t.done ? ' done' : '') },
              h('span', { className: 'gk-check', onClick: () => toggleTask(t.id) }, t.done ? '✓' : ''),
              h('span', { className: 'gk-ttext' }, t.text),
              h('button', { className: 'gk-del', onClick: () => delTask(t.id), title: '删除' }, '×')
            )) : h('div', { style: { color: 'var(--gk-sec)', fontSize: 12.5 } }, '还没有任务。加一条：比如「资料分析 2 篇 + 复盘错题」。')
          ),
          h('div', { className: 'gk-addtask' }, h('input', { className: 'gk-input', style: { flex: 1 }, value: nt, onChange: e => setNt(e.target.value), onKeyDown: e => { if (e.key === 'Enter') addTask() }, placeholder: '添加今日任务…' }), h('button', { className: 'gk-btn primary', onClick: addTask }, '添加'))
        ),
        // 模考记录
        h('div', { className: 'gk-sec gk-full' },
          h('h3', null, '模考记录'),
          (state.exams || []).length
            ? h('div', { className: 'gk-examlog' }, (state.exams || []).slice(0, 20).map(e => h('div', { key: e.id, className: 'gk-examlog-row' },
                h('div', { className: 'gk-xl-main' }, h('b', null, e.title || '模考'), h('span', null, (e.date || '') + (e.minutes ? ' · 用时 ' + e.minutes + ' 分' : ''))),
                h('div', { className: 'gk-xl-info' }, e.improve || '')
              )))
            : h('div', { style: { color: 'var(--gk-sec)', fontSize: 12.5 } }, '还没有模考记录。去「刷题」→「全真模考」考一次，成绩会记在这里。')
        )
      )
    }

    // ============================ 卡片 ============================
    function CardsTab({ ver, bump }) {
      const [cards, setCards] = useState(null); const [state, setState] = useState(null); const [flipped, setFlipped] = useState(false)
      const [cardNew, setCardNew] = useState(null) // {front,back,module} 正在新建
      const load = () => Promise.all([api('/cards'), api('/state')]).then(([c, s]) => { setCards(c.cards || []); setState(s) }).catch(() => { setCards([]); setState({ settings: {} }) })
      useEffect(() => { load() }, [ver])
      const addCard = () => { if (!cardNew || (!cardNew.front.trim() && !cardNew.back.trim())) return; api('/cards', { method: 'POST', body: JSON.stringify({ action: 'add', card: cardNew }) }).then(() => { setCardNew(null); load(); bump && bump() }).catch(e => alert('保存失败：' + e.message)) }
      const delCard = (c) => api('/cards', { method: 'POST', body: JSON.stringify({ action: 'remove', card: { id: c.id } }) }).then(() => { load(); bump && bump() }).catch(() => {})
      const newModal = cardNew ? h('div', { className: 'gk-mask', onPointerDown: e => { if (e.target === e.currentTarget) setCardNew(null) } },
        h('div', { className: 'gk-modal' },
          h('div', { className: 'gk-modal-head' }, h('h3', null, '新建卡片'), h('button', { className: 'gk-dock-x', onClick: () => setCardNew(null) }, '×')),
          h('div', { className: 'gk-modal-body' },
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } }, h('span', { style: { fontSize: 12.5, color: 'var(--gk-sec)' } }, '模块'), h('select', { className: 'gk-input', value: cardNew.module, onChange: e => setCardNew({ ...cardNew, module: e.target.value }) }, MODULE_ORDER.concat(['综合']).map(m => h('option', { key: m, value: m }, m)))),
            h('div', { className: 'gk-field' }, h('label', null, '正面（问题/概念）'), h('textarea', { className: 'gk-input', style: { minHeight: 60 }, value: cardNew.front, onChange: e => setCardNew({ ...cardNew, front: e.target.value }), placeholder: '如：基期量怎么算？' })),
            h('div', { className: 'gk-field' }, h('label', null, '背面（答案/要点）'), h('textarea', { className: 'gk-input', style: { minHeight: 80 }, value: cardNew.back, onChange: e => setCardNew({ ...cardNew, back: e.target.value }), placeholder: '如：基期 = 现期 ÷ (1+增长率)' }))
          ),
          h('div', { className: 'gk-modal-foot' }, h('button', { className: 'gk-btn', onClick: () => setCardNew(null) }, '取消'), h('button', { className: 'gk-btn primary', onClick: addCard }, '保存'))
        )
      ) : null
      if (!cards) return h('div', { className: 'gk-loading' }, '正在整理卡片…')
      if (!cards.length) return h('div', { className: 'gk-done' }, '还没有卡片。\n点右上「＋新建卡片」自己加，或确认 skill 的 references 完整后会自动解析公式卡。', h('div', { style: { marginTop: 14 } }, h('button', { className: 'gk-btn primary', onClick: () => setCardNew({ front: '', back: '', module: '综合' }) }, '＋ 新建卡片')), newModal)
      const st = state.settings || {}
      const cs = st.cardState || {}
      const today = todayStr()
      const dueList = cards.filter(c => { const x = cs[c.id]; return !x || !x.due || x.due <= today })
      const card = dueList[0]
      const rate = (kind) => {
        if (!card) return
        const prev = cs[card.id] || { interval: 0, reps: 0 }
        let interval = 0; let reps = prev.reps || 0
        if (kind === 'again') { interval = 0; reps = 0 }
        else if (kind === 'mid') { interval = prev.interval ? Math.max(1, Math.round(prev.interval * 1.6)) : 1; reps += 1 }
        else { interval = prev.interval ? Math.min(60, prev.interval * 2 + 1) : 1; reps += 1 }
        const due = new Date(today + 'T00:00:00'); due.setDate(due.getDate() + interval)
        const next = { ...cs, [card.id]: { interval, reps, due: fmtDate(due) } }
        setFlipped(false)
        api('/settings', { method: 'POST', body: JSON.stringify({ settings: { cardState: next } }) }).then(() => { setState(s => ({ ...(s || {}), settings: { ...((s && s.settings) || {}), cardState: next } })); bump && bump() })
      }
      const upcoming = dueList.slice(1, 8)
      return h('div', { className: 'gk-cards' },
        h('div', { className: 'gk-cmain' },
          h('div', { className: 'gk-cmeta' }, h('span', null, '待复习 '), h('b', null, String(dueList.length)), h('span', null, '张 · 共 ' + cards.length + ' 张'), h('span', { style: { flex: 1 } }),
            h('button', { className: 'gk-btn', style: { height: 24, padding: '0 10px', fontSize: 12 }, onClick: () => setCardNew({ front: '', back: '', module: '综合' }) }, '＋ 新建卡片')),
          !card
            ? h('div', { className: 'gk-done' }, '今天的卡片刷完了 🎉\n明天再来，或去「刷题 / 速查」继续。')
            : h(React.Fragment, null,
              h('div', { className: 'gk-flash', onClick: () => setFlipped(f => !f) },
                h('div', { className: 'gk-ftag' }, card.module),
                h('div', { className: 'gk-front' }, card.front),
                flipped ? h('div', { className: 'gk-back' }, card.back) : h('div', { className: 'gk-flip' }, '点击翻面看答案')
              ),
              flipped ? h('div', { className: 'gk-rate' }, h('button', { className: 'gk-btn', onClick: () => rate('again') }, '忘记'), h('button', { className: 'gk-btn', onClick: () => rate('mid') }, '一般'), h('button', { className: 'gk-btn primary', onClick: () => rate('good') }, '记住')) : null
            )
        ),
        h('aside', { className: 'gk-cside' },
          h('div', { className: 'gk-rail-label' }, '接下来'),
          upcoming.length ? upcoming.map((c, i) => h('div', { key: c.id, className: 'gk-cside-item' }, c.front)) : h('div', { className: 'gk-cside-item' }, '仅剩这张'),
          // 我建的卡片（可删）
          (function () { const mine = cards.filter(c => c.custom); return mine.length ? h(React.Fragment, null,
            h('div', { className: 'gk-rail-label', style: { marginTop: 14 } }, '我建的卡片 · ' + mine.length),
            mine.map(c => h('div', { key: c.id, className: 'gk-cside-item', style: { display: 'flex', gap: 6, alignItems: 'center' } },
              h('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, c.front || '(无正面)'),
              h('button', { className: 'gk-del', style: { minWidth: 24, minHeight: 24 }, onClick: () => delCard(c) }, '×')))
          ) : null })()
        ),
        newModal
      )
    }

    // ============================ 笔记 ============================
    const NOTE_KINDS = ['方法笔记', '时政积累', '成语素材', '学习日志']
    function NotesTab({ ver }) {
      const [notes, setNotes] = useState(null); const [err, setErr] = useState(null)
      const [kind, setKind] = useState('全部'); const [mod, setMod] = useState('全部'); const [q, setQ] = useState('')
      const [editing, setEditing] = useState(null) // {id?, kind, module, title, body}
      const load = () => api('/notes').then(d => setNotes(d.notes || [])).catch(e => setErr(String(e.message || e)))
      useEffect(() => { load() }, [ver])
      if (err) return h('div', { className: 'gk-err' }, '读取笔记失败：' + err)
      if (!notes) return h('div', { className: 'gk-loading' }, '正在读取笔记…')
      const kinds = ['全部'].concat(NOTE_KINDS)
      const mods = ['全部'].concat(MODULE_ORDER).concat(['综合'])
      const ql = q.trim().toLowerCase()
      const list = notes.filter(n => (kind === '全部' || n.kind === kind) && (mod === '全部' || n.module === mod) && (!ql || (n.title + ' ' + n.body).toLowerCase().indexOf(ql) >= 0))
      const openNew = () => setEditing({ kind: '方法笔记', module: '综合', title: '', body: '' })
      const openEdit = (n) => setEditing({ ...n })
      const save = () => {
        if (!editing) return
        const action = editing.id ? 'update' : 'add'
        api('/notes', { method: 'POST', body: JSON.stringify({ action, note: editing }) }).then(() => { setEditing(null); load() }).catch(e => alert('保存失败：' + e.message))
      }
      const del = (n) => api('/notes', { method: 'POST', body: JSON.stringify({ action: 'remove', note: { id: n.id } }) }).then(load).catch(() => {})
      return h('div', { className: 'gk-notes' },
        h('div', { className: 'gk-notes-bar' },
          h('button', { className: 'gk-btn primary', onClick: openNew }, '＋ 新建笔记'),
          h('div', { className: 'gk-search', style: { flex: 1, maxWidth: 260, marginBottom: 0 } }, h('span', null, '🔎'), h('input', { value: q, onChange: e => setQ(e.target.value), placeholder: '搜笔记…' }))
        ),
        h('div', { className: 'gk-notes-filters' },
          kinds.map(k => h('button', { key: k, className: 'gk-pill' + (kind === k ? ' is-on' : ''), onClick: () => setKind(k) }, k)),
          h('span', { style: { width: 12 } }),
          mods.map(m => h('button', { key: m, className: 'gk-chip' + (mod === m ? ' is-on' : ''), style: mod === m ? { borderColor: 'var(--gk-accent)', color: 'var(--gk-accent)' } : null, onClick: () => setMod(m) }, m))
        ),
        list.length ? h('div', { className: 'gk-notes-grid' }, list.map(n => h('div', { key: n.id, className: 'gk-note-card' },
          h('div', { className: 'gk-note-meta' }, h('span', { className: 'gk-note-kind' }, n.kind), h('span', null, n.module), h('span', { style: { flex: 1 } }), h('span', null, (n.updatedAt || n.createdAt || '').slice(0, 10))),
          h('h4', null, n.title || '(无标题)'),
          h('div', { className: 'gk-note-body' }, (n.body || '').slice(0, 260)),
          h('div', { style: { display: 'flex', gap: 8, marginTop: 8 } }, h('button', { className: 'gk-btn', onClick: () => openEdit(n) }, '编辑'), h('button', { className: 'gk-btn', onClick: () => del(n) }, '删除'))
        ))) : h('div', { className: 'gk-empty' }, '还没有笔记。\n用「新建笔记」记方法要点、时政、成语素材或每天的学习日志。\n笔记会一起喂给 AI，让它更懂你的进度。'),
        editing ? h('div', { className: 'gk-mask', onPointerDown: e => { if (e.target === e.currentTarget) setEditing(null) } },
          h('div', { className: 'gk-modal' },
            h('div', { className: 'gk-modal-head' }, h('h3', null, editing.id ? '编辑笔记' : '新建笔记'), h('button', { className: 'gk-dock-x', onClick: () => setEditing(null) }, '×')),
            h('div', { className: 'gk-modal-body' },
              h('div', { style: { display: 'flex', gap: 8 } },
                h('select', { className: 'gk-input', value: editing.kind, onChange: e => setEditing({ ...editing, kind: e.target.value }) }, NOTE_KINDS.map(k => h('option', { key: k, value: k }, k))),
                h('select', { className: 'gk-input', value: editing.module, onChange: e => setEditing({ ...editing, module: e.target.value }) }, MODULE_ORDER.concat(['综合']).map(m => h('option', { key: m, value: m }, m)))
              ),
              h('input', { className: 'gk-input', placeholder: '标题', value: editing.title, onChange: e => setEditing({ ...editing, title: e.target.value }) }),
              h('textarea', { style: { minHeight: 220 }, placeholder: '内容…（支持 Markdown）', value: editing.body, onChange: e => setEditing({ ...editing, body: e.target.value }) })
            ),
            h('div', { className: 'gk-modal-foot' }, h('button', { className: 'gk-btn', onClick: () => setEditing(null) }, '取消'), h('button', { className: 'gk-btn primary', onClick: save }, '保存'))
          )
        ) : null
      )
    }

    // ============================ 助手 ============================
    function AssistantDock({ context, onClose, width, onResize }) {
      const w = width || 340
      const dragRef = useRef(null)
      const startDrag = (e) => {
        e.preventDefault()
        const startX = e.clientX; const startW = w
        const onMove = (ev) => {
          const next = Math.max(280, Math.min(720, startW + (startX - ev.clientX)))
          onResize && onResize(next)
        }
        const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); document.body.style.userSelect = '' }
        document.body.style.userSelect = 'none'
        window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
      }
      const [msgs, setMsgs] = useState([]); const [input, setInput] = useState(''); const [busy, setBusy] = useState(false)
      const [pendingImgs, setPendingImgs] = useState([]) // 待发送的图片 dataURL
      const fileRef = useRef(null)
      // 读一张图 → dataURL；过大（>1600px 边）就用 canvas 缩一下再转 jpeg
      const fileToDataUrl = (file) => new Promise((resolve) => {
        const fr = new FileReader()
        fr.onload = () => {
          const src = String(fr.result || '')
          const img = new Image()
          img.onload = () => {
            try {
              const MAX = 1600
              const sc = Math.min(1, MAX / Math.max(img.width, img.height))
              if (sc < 1 || src.length > 900000) {
                const cv = document.createElement('canvas')
                cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc)
                cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
                resolve(cv.toDataURL('image/jpeg', 0.86)); return
              }
            } catch (e) { /* 退回原图 */ }
            resolve(src)
          }
          img.onerror = () => resolve(src)
          img.src = src
        }
        fr.onerror = () => resolve('')
        fr.readAsDataURL(file)
      })
      const onPickFiles = async (e) => {
        const files = Array.from((e.target && e.target.files) || []).filter(f => /^image\//.test(f.type))
        const out = []
        for (const f of files.slice(0, 4)) { const du = await fileToDataUrl(f); if (du) out.push(du) }
        if (out.length) setPendingImgs(p => p.concat(out).slice(0, 6))
        if (e.target) e.target.value = ''
      }
      const [chats, setChats] = useState([]); const [showHist, setShowHist] = useState(false)
      const [model, setModel] = useState(null); const [modelList, setModelList] = useState([])
      const [chosen, setChosen] = useState('') // 用户在下拉里选的 key（provider||model），''=默认
      const activeIdRef = useRef(null); const scRef = useRef(null)
      const loadModels = () => {
        // 先从 harness 模型目录拿全量（与顶部选择器同源），拿不到再退回 host 列表
        const fromCatalog = listCatalogModels ? listCatalogModels() : Promise.resolve([])
        Promise.all([fromCatalog.catch(() => []), api('/chat/models').catch(() => ({ current: null }))]).then(([cat, host]) => {
          let list = (cat && cat.length) ? cat : ((host && host.models) || [])
          // 去重（同 provider||model 只留一个）
          const seen = new Set(); list = list.filter(mk => { const k = mk.provider + '||' + mk.model; if (seen.has(k)) return false; seen.add(k); return true })
          setModelList(list)
          setModel(host && host.current ? host.current : null)
          // 若 host 记录了偏好，且还没在本地选过，则回填 chosen
          if (!chosen && host && host.preferred && host.preferred.provider && host.preferred.model) {
            setChosen(host.preferred.provider + '||' + host.preferred.model)
          }
        }).catch(() => {})
      }
      useEffect(() => { loadModels() }, [])
      const pickModel = (val) => {
        setChosen(val) // 立即反映到下拉，不等后端往返
        if (!val) { api('/chat/model', { method: 'POST', body: JSON.stringify({}) }).then(loadModels).catch(() => {}); return }
        const idx = val.indexOf('||')
        const provider = val.slice(0, idx); const m = val.slice(idx + 2)
        api('/chat/model', { method: 'POST', body: JSON.stringify({ provider, model: m }) }).then(loadModels).catch(() => {})
      }
      const refreshChats = () => api('/chat/history').then(d => setChats(d.chats || [])).catch(() => {})
      const loadSession = (c) => { activeIdRef.current = c.id; setMsgs(c.messages || []); setShowHist(false) }
      const startNew = () => { activeIdRef.current = 'c' + Date.now(); setMsgs([]); setShowHist(false) }
      const delChat = (id) => api('/chat/delete', { method: 'POST', body: JSON.stringify({ id }) }).then(() => { refreshChats(); if (activeIdRef.current === id) startNew() }).catch(() => {})
      useEffect(() => { api('/chat/history').then(d => { const cs = d.chats || []; setChats(cs); if (cs[0]) { activeIdRef.current = cs[0].id; setMsgs(cs[0].messages || []) } else { activeIdRef.current = 'c' + Date.now() } }).catch(() => { activeIdRef.current = 'c' + Date.now() }) }, [])
      useEffect(() => { if (scRef.current) scRef.current.scrollTop = scRef.current.scrollHeight }, [msgs, busy])
      const suggestions = (context && context.question) ? ['这题的速算步骤再讲细一点', '换一道同类题练练'] : ['资料分析怎么提速到 25 分钟', '数量关系怎么蒙', '帮我做套行测时间分配']
      const saveActive = (list) => { const id = activeIdRef.current || ('c' + Date.now()); activeIdRef.current = id; api('/chat/save', { method: 'POST', body: JSON.stringify({ id, messages: list }) }).then(() => refreshChats()).catch(() => {}) }
      // 助手回复统一清洗：剥掉给划词高亮用的 marks JSON（追问路径也要剥，否则会裸显示）
      const cleanReply = (text, useMarks) => {
        const em = extractMarksAndClean(text)
        if (useMarks && em.marks && em.marks.length && typeof context?.onAnnotate === 'function') context.onAnnotate(em.marks)
        return em.disp
      }
      const send = (text) => {
        const content = String(text == null ? input : text).trim()
        const imgs = pendingImgs.slice()
        if ((!content && !imgs.length) || busy) return
        const uMsg = { role: 'user', content: content || '（看图）' }
        if (imgs.length) uMsg.images = imgs
        const next = msgs.concat([uMsg]); setMsgs(next); setInput(''); setPendingImgs([]); setBusy(true); saveActive(next)
        // 关键：这里不能再把「上一道题的 context.question」带过去 —— 那是点「问助手」时的题。
        // 追问 / 自己发图问新题时如果还带着它，system 里的【用户当前题目】就会把模型拉回旧题。
        // 历史里已经有原题文字（msg0），只保留模块级别的提示即可。
        const ctxForSend = { module: (context && context.module) || '' }
        api('/chat', { method: 'POST', body: JSON.stringify({ messages: next, context: ctxForSend }) })
          .then(r => {
            const raw = r.error ? ('出错了：' + r.error) : (r.text || '（无回答）')
            const disp = r.error ? raw : cleanReply(raw, false)
            const w = next.concat([{ role: 'assistant', content: disp || '（无回答）' }]); setMsgs(w); saveActive(w)
          })
          .catch(e => { const w = next.concat([{ role: 'assistant', content: '出错了：' + e.message }]); setMsgs(w); saveActive(w) })
          .then(() => setBusy(false))
      }
      // 用户在工作台点「问助手」带了题目 → 自动新建对话并发出提问（不再让用户手动点发送）
      const autoAskedRef = useRef('')
      const msgsRef = useRef([])
      useEffect(() => { msgsRef.current = msgs }, [msgs])
      useEffect(() => {
        const qq = context && context.question
        if (!qq || autoAskedRef.current === qq) return
        autoAskedRef.current = qq
        const newId = 'c' + Date.now(); activeIdRef.current = newId; setMsgs([])
        const cleanQ = String(qq).replace(/\*\*/g, '').replace(/^\s*题干[：:]\s*/m, '').trim()
        const wantMarks = context && context.wantMarks
        // 用户气泡只显示干净的问题；标注要求通过 context 传给后端拼进 system（用户看不到）
        const content = '请讲解这道' + (context.module || '') + '题，先给正确答案，再按「题型识别→思路→过程→易错点」讲：\n' + cleanQ
        const next = [{ role: 'user', content }]
        setMsgs(next); setBusy(true)
        api('/chat/save', { method: 'POST', body: JSON.stringify({ id: newId, messages: next }) }).then(() => refreshChats()).catch(() => {})
        api('/chat', { method: 'POST', body: JSON.stringify({ messages: next, context: context || {} }) })
          .then(r => {
            let disp = r.error ? ('出错了：' + r.error) : (r.text || '')
            if (!r.error) disp = cleanReply(disp, !!wantMarks)
            if (!disp.trim() && !r.error) disp = 'AI 没有返回内容，可能是模型超时或空回复，请再点一次「问助手」重试。'
            const w = next.concat([{ role: 'assistant', content: disp }]); setMsgs(w); api('/chat/save', { method: 'POST', body: JSON.stringify({ id: newId, messages: w }) }).catch(() => {})
          })
          .catch(e => { const w = next.concat([{ role: 'assistant', content: '出错了：' + e.message }]); setMsgs(w) })
          .then(() => { setBusy(false); refreshChats() })
      }, [context && context.question])
      return h('aside', { className: 'gk-dock', style: { width: w } },
        h('div', { className: 'gk-dock-resize', onMouseDown: startDrag, title: '拖动调整宽度' }),
        h('div', { className: 'gk-dock-head' }, h('span', { className: 'gk-ava' }, '学'), h('b', null, '学习助手'),
          h('span', { style: { flex: 1 } }),
          h('select', { className: 'gk-model-sel', title: '选择助手使用的模型', value: chosen, onChange: e => pickModel(e.target.value) },
            h('option', { value: '' }, '默认模型' + (model && model.model ? '（' + model.model + '）' : '')),
            modelList.map(mk => h('option', { key: mk.provider + '||' + mk.model, value: mk.provider + '||' + mk.model }, mk.label))
          ),
          h('button', { className: 'gk-btn', onClick: () => setShowHist(v => !v), title: '历史对话', style: { height: 24, padding: '0 8px', fontSize: 11 } }, '历史'),
          h('button', { className: 'gk-btn', onClick: startNew, title: '新对话', style: { height: 24, padding: '0 8px', fontSize: 11, marginLeft: 6 } }, '新对话'),
          h('button', { className: 'gk-dock-x', onClick: onClose, title: '收起', style: { marginLeft: 8 } }, '×')),
        showHist ? h('div', { className: 'gk-hist' },
          h('div', { className: 'gk-hist-head' }, h('b', null, '历史对话'), h('span', { style: { flex: 1 } }), h('button', { className: 'gk-dock-x', onClick: () => setShowHist(false) }, '×')),
          h('div', { className: 'gk-hist-list' },
            chats.length ? chats.map(c => h('div', { key: c.id, className: 'gk-hist-item', onClick: () => loadSession(c) },
              h('div', { className: 't' }, h('b', null, c.title || '新对话'), h('span', null, ((c.updatedAt || '').replace('T', ' ').slice(0, 16)) + ' · ' + ((c.messages || []).length) + ' 条')),
              h('button', { className: 'gk-hist-del', onClick: e => { e.stopPropagation(); delChat(c.id) }, title: '删除' }, '×')
            )) : h('div', { className: 'gk-hist-empty' }, '还没有历史对话。')
          )
        ) : null,
        h('div', { className: 'gk-bubbles', ref: scRef },
          msgs.length === 0 ? h('div', { className: 'gk-intro' }, '把题目或疑问发我；我会结合你配置的本地资料给出「题型识别 → 思路 → 过程 → 易错点」。') : null,
          msgs.map((m, i) => m.role === 'user'
            ? h('div', { key: i, className: 'gk-bubble user' },
                (Array.isArray(m.images) && m.images.length) ? h('div', { className: 'gk-bubble-imgs' }, m.images.map((du, k) => h('img', { key: k, src: du, className: 'gk-chat-img', alt: '我发的图片', loading: 'lazy' }))) : null,
                userBubble(m.content))
            : h('div', { key: i, className: 'gk-bubble bot' }, h('div', { className: 'gk-article' }, renderMd(stripMarksJson(m.content))))),
          busy ? h('div', { className: 'gk-thinking' }, '正在思考…') : null
        ),
        msgs.length === 0 ? h('div', { className: 'gk-suggest' }, suggestions.map(s => h('button', { key: s, className: 'gk-chip', onClick: () => send(s) }, s))) : null,
        pendingImgs.length ? h('div', { className: 'gk-imgrow' }, pendingImgs.map((du, k) => h('div', { key: k, className: 'gk-imgchip' },
          h('img', { src: du, alt: '待发送图片' }),
          h('button', { className: 'gk-imgdel', title: '移除', onClick: () => setPendingImgs(p => p.filter((_, j) => j !== k)) }, '×')))) : null,
        h('div', { className: 'gk-composer' },
          h('input', { ref: fileRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onChange: onPickFiles }),
          h('button', { className: 'gk-btn', title: '上传图片（可多选）', onClick: () => fileRef.current && fileRef.current.click() }, '🖼'),
          h('textarea', { value: input, onChange: e => setInput(e.target.value), onKeyDown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }, rows: 2, placeholder: pendingImgs.length ? '给图片加点问题（可留空直接点发送）…' : '问点什么…（也可以点左边 🖼 上传图片）' }),
          h('button', { className: 'gk-btn primary', onClick: () => send(), disabled: busy }, '发送')
        )
      )
    }

    // ============================ 主视图 ============================
    const TABS = [['dash', '总览', '📊'], ['plan', '规划', '🎯'], ['refs', '速查', '📚'], ['practice', '刷题', '✍️'], ['wrong', '错题本', '📕'], ['notes', '笔记', '📝'], ['cards', '卡片', '🃏']]
    function Workbench() {
      const [tab, setTab] = useState('dash'); const [dockOpen, setDockOpen] = useState(false); const [actx, setActx] = useState({}); const [ver, setVer] = useState(0)
      const [dataSource, setDataSource] = useState(undefined) // fetch once; null means unconfigured or missing
      const [refsDirty, setRefsDirty] = useState(0)
      useEffect(() => { api('/refs').then(d => setDataSource(d.skillDir || null)).catch(() => setDataSource(null)) }, [refsDirty])
      const rescan = () => { api('/rescan', { method: 'POST', body: '{}' }).then(() => { setRefsDirty(v => v + 1); setVer(v => v + 1) }).catch(() => {}) }
      const [dockW, setDockW] = useState(340)
      const bump = () => setVer(v => v + 1)
      const go = (t) => setTab(t)
      const openAssistant = (c) => { setActx(c || {}); setDockOpen(true) }
      const content = tab === 'dash' ? h(Dashboard, { go, ver })
        : tab === 'plan' ? h(PlanTab, { ver, bump, openAssistant })
          : tab === 'notes' ? h(NotesTab, { ver })
            : tab === 'refs' ? h(RefTab, { openAssistant, dataSource: dataSource === undefined ? '' : dataSource, onRescan: rescan })
              : tab === 'practice' ? h(PracticeTab, { openAssistant, bump })
                : tab === 'wrong' ? h(WrongTab, { ver, bump })
                  : h(CardsTab, { ver, bump })
      return h('div', { className: 'gk-root' },
        h('style', null, CSS),
        h(Header, { ver }),
        dataSource === null ? h('div', { className: 'gk-empty2', style: { padding: '10px 20px', background: 'var(--gk-accent-soft)', color: 'var(--gk-ink)' } }, '尚未配置资料源：可在插件设置中填写本地资料目录（skillDir）或设置环境变量 STUDY_WORKBENCH_SKILL_DIR；你仍可导入自己的题目。') : null,
        h('div', { className: 'gk-tabs' },
          TABS.map(([id, label, ico]) => h('button', { key: id, className: 'gk-tab' + (tab === id ? ' is-on' : ''), onClick: () => setTab(id) }, ico + ' ' + label)),
          h('span', { className: 'gk-hspace' }),
          h('button', { className: 'gk-tab ghost', onClick: () => setDockOpen(v => !v) }, '🤖 助手')
        ),
        h('div', { className: 'gk-body' },
          h('main', { className: 'gk-main' }, h(Boundary, { key: tab }, content)),
          dockOpen ? h(AssistantDock, { context: actx, onClose: () => setDockOpen(false), width: dockW, onResize: setDockW }) : null
        )
      )
    }

    function WorkbenchIcon() {
      return h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' },
        h('path', { d: 'M4 5h16v5H4z' }), h('path', { d: 'M4 14h7v5H4z' }), h('path', { d: 'M15 14h5v5h-5z' }))
    }

    const KEY = 'study-workbench'
    return {
      inject: ['slots', 'remote', 'remote.session'],
      apply(ctx) {
        // 用 harness 自己的模型目录（与顶部模型选择器同源），供助手模型下拉使用
        listCatalogModels = async () => {
          try {
            const resp = await ctx.remote.session.modelCatalog()
            if (!resp || resp.ok === false) return []
            const groups = (resp.value && resp.value.groups) || []
            const out = []
            for (const g of groups) {
              const pid = g.id || g.provider || g.name
              for (const m of (g.models || [])) {
                const mid = m.id || m.model
                if (!pid || !mid) continue
                out.push({ provider: pid, model: mid, label: (g.name || pid) + ' / ' + (m.name || mid) })
              }
            }
            return out
          } catch (e) { return [] }
        }
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: KEY }, Workbench))
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register({ name: 'sidebar.panellist', id: KEY, order: 6, label: () => '公考学习工作台' }, WorkbenchIcon))
      },
    }
  },
})
