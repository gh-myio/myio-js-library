/** RFC-0246 — estilos do painel de automação (prefixo `myio-auto`). Responsivo por container, sem @media de viewport. */
const STYLE_ID = 'myio-automation-panel-styles';

const CSS = `
.myio-auto{--auto-accent:#7C3AED;--auto-bg:#f6f7fb;--auto-card:#ffffff;--auto-border:#e3e6ee;--auto-text:#1d2330;--auto-muted:#6b7385;--auto-on:#12925a;--auto-on-bg:#e3f6ec;--auto-off:#6b7385;--auto-off-bg:#eef0f4;--auto-warn:#b45309;--auto-warn-bg:#fdf1dc;--auto-bad:#c0392b;--auto-bad-bg:#fbe6e3;
  font-family:'Nunito','Segoe UI',Roboto,Arial,sans-serif;color:var(--auto-text);background:var(--auto-bg);height:100%;min-height:240px;box-sizing:border-box;display:flex;flex-direction:column;border-radius:12px;overflow:hidden;container-type:inline-size}
.myio-auto *{box-sizing:border-box}
.myio-auto--dark{--auto-bg:#141824;--auto-card:#1d2333;--auto-border:#2d3549;--auto-text:#eef1f7;--auto-muted:#9aa3b8;--auto-on:#4ade80;--auto-on-bg:#16382a;--auto-off:#9aa3b8;--auto-off-bg:#272e40;--auto-warn:#fbbf24;--auto-warn-bg:#3b2f14;--auto-bad:#f87171;--auto-bad-bg:#40201f}
.myio-auto__head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:8px 18px;background:var(--auto-card);border-bottom:1px solid var(--auto-border)}
.myio-auto .myio-auto__title{font-size:13px !important;line-height:1.3 !important;font-weight:700 !important;margin:0 !important;padding:0;display:flex;align-items:center;gap:6px;color:var(--auto-muted);letter-spacing:.01em}
.myio-auto__title-bar{display:none}
.myio-auto__stats{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}
.myio-auto__stat{font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:var(--auto-off-bg);color:var(--auto-muted);white-space:nowrap}
.myio-auto__stat b{color:var(--auto-text);font-weight:800}
.myio-auto__stat--on{background:var(--auto-on-bg);color:var(--auto-on)}
.myio-auto__stat--on b{color:var(--auto-on)}
.myio-auto__stat--online{background:#e0edff;color:#1d4ed8}
.myio-auto__stat--online b{color:#1d4ed8}
.myio-auto--dark .myio-auto__stat--online{background:#1e2f52;color:#93c5fd}
.myio-auto--dark .myio-auto__stat--online b{color:#93c5fd}
.myio-auto__stat--weak{background:var(--auto-warn-bg);color:var(--auto-warn)}
.myio-auto__stat--weak b{color:var(--auto-warn)}
.myio-auto__stat-sep{width:1px;align-self:stretch;background:var(--auto-border);margin:2px 2px}
.myio-auto__stat--bad{background:var(--auto-bad-bg);color:var(--auto-bad)}
.myio-auto__stat--bad b{color:var(--auto-bad)}
.myio-auto__refresh{border:1px solid var(--auto-border);background:var(--auto-card);color:var(--auto-text);border-radius:8px;padding:6px 12px;font:inherit;font-size:12px;font-weight:700;cursor:pointer}
.myio-auto__refresh:hover{border-color:var(--auto-accent);color:var(--auto-accent)}
.myio-auto__refresh:disabled{opacity:.5;cursor:default}
.myio-auto__note{font-size:12px;color:var(--auto-muted);padding:8px 18px 0}
.myio-auto__note--readonly{color:var(--auto-warn)}
.myio-auto__body{flex:1;overflow:auto;padding:16px 18px 20px}
.myio-auto__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
.myio-auto__state{padding:40px 16px;text-align:center;color:var(--auto-muted);font-size:14px}
.myio-auto__state strong{display:block;color:var(--auto-text);font-size:15px;margin-bottom:6px}
.myio-auto__card{background:var(--auto-card);border:1px solid var(--auto-border);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;transition:border-color .15s,box-shadow .15s}
.myio-auto__card--on{border-color:var(--auto-on)}
.myio-auto__card--offline{opacity:.78}
.myio-auto__card-top{display:flex;align-items:flex-start;gap:10px}
.myio-auto__icon{width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;background:transparent;flex:none}
.myio-auto__icon img{width:26px;height:26px;object-fit:contain;display:block}
.myio-auto__live{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:#16a34a;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}
.myio-auto__live i{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 0 rgba(34,197,94,.6);animation:myio-auto-live 1.8s ease-out infinite}
@keyframes myio-auto-live{0%{box-shadow:0 0 0 0 rgba(34,197,94,.6)}100%{box-shadow:0 0 0 7px rgba(34,197,94,0)}}
@media (prefers-reduced-motion:reduce){.myio-auto__live i{animation:none}}
.myio-auto__name{font-size:15px;font-weight:800;line-height:1.2;overflow-wrap:anywhere}
.myio-auto__device{font-size:10px;font-weight:400;color:var(--auto-muted);opacity:.7;letter-spacing:.01em;overflow-wrap:anywhere;margin-top:2px}
.myio-auto__chips{display:flex;gap:6px;flex-wrap:wrap}
.myio-auto__chip{font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;background:var(--auto-off-bg);color:var(--auto-muted);display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.myio-auto__chip i{width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block}
.myio-auto__chip--online{background:#e0edff;color:#1d4ed8}
.myio-auto--dark .myio-auto__chip--online{background:#1e2f52;color:#93c5fd}
.myio-auto__help{width:22px;height:22px;border-radius:50%;border:1px solid var(--auto-border);background:var(--auto-card);color:var(--auto-muted);font:inherit;font-size:12px;font-weight:800;line-height:1;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center}
.myio-auto__help:hover{border-color:var(--auto-accent);color:var(--auto-accent)}
.myio-auto-help{font-family:'Nunito','Segoe UI',Roboto,Arial,sans-serif;font-size:13px;line-height:1.5}
.myio-auto-help h4{margin:14px 0 6px;font-size:13px;font-weight:800}
.myio-auto-help h4:first-child{margin-top:0}
.myio-auto-help ul{margin:0;padding-left:18px}
.myio-auto-help li{margin:3px 0}
.myio-auto-help .tag{display:inline-block;font-size:11px;font-weight:700;padding:1px 8px;border-radius:999px;margin-right:4px}
.myio-auto__chip--offline{background:var(--auto-bad-bg);color:var(--auto-bad)}
.myio-auto__chip--waiting,.myio-auto__chip--weak,.myio-auto__chip--manual{background:var(--auto-warn-bg);color:var(--auto-warn)}
.myio-auto__row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:4px}
.myio-auto__power{font-size:14px;font-weight:800;color:var(--auto-off)}
.myio-auto__card--on .myio-auto__power{color:var(--auto-on)}
.myio-auto__card--actions{position:relative;padding-left:52px}
.myio-auto__actions{position:absolute;left:10px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;border:1px solid var(--auto-border);border-radius:8px;background:var(--auto-card);overflow:hidden}
.myio-auto__action{width:30px;height:28px;display:flex;align-items:center;justify-content:center;border:none;background:transparent;cursor:pointer;padding:0}
.myio-auto__action+.myio-auto__action{border-top:1px solid var(--auto-border)}
.myio-auto__action:hover{background:var(--auto-off-bg)}
.myio-auto__action:focus-visible{outline:2px solid var(--auto-accent);outline-offset:-2px}
.myio-auto__action img{width:16px;height:16px;display:block}
.myio-auto__action--sched{font-size:14px;line-height:1}
.myio-auto__action:disabled{cursor:not-allowed;opacity:.45}
.myio-auto .myio-auto__switch{min-width:52px;max-width:52px;box-sizing:border-box}
.myio-auto--dark .myio-auto__action img{filter:invert(1) brightness(1.6)}
.myio-auto__switch{position:relative;width:52px;height:30px;border-radius:999px;border:none;background:#c5cad6;cursor:pointer;flex:none;padding:0;transition:background .15s}
.myio-auto--dark .myio-auto__switch{background:#3a435a}
.myio-auto__switch::after{content:'';position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .15s}
.myio-auto__switch[aria-checked="true"]{background:var(--auto-on)}
.myio-auto__switch[aria-checked="true"]::after{transform:translateX(22px)}
.myio-auto__switch:disabled{cursor:not-allowed;opacity:.5}
.myio-auto__switch:focus-visible{outline:2px solid var(--auto-accent);outline-offset:2px}
.myio-auto__msg{font-size:11px;line-height:1.35;border-radius:8px;padding:6px 8px}
.myio-auto__msg--pending{background:var(--auto-off-bg);color:var(--auto-muted)}
.myio-auto__msg--warn{background:var(--auto-warn-bg);color:var(--auto-warn)}
.myio-auto__msg--error{background:var(--auto-bad-bg);color:var(--auto-bad)}
.myio-auto__foot{font-size:11px;color:var(--auto-muted);padding:8px 18px;border-top:1px solid var(--auto-border);background:var(--auto-card)}
@container (max-width:520px){.myio-auto__stats{margin-left:0;width:100%}.myio-auto__grid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}}
`;

export function injectAutomationPanelStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}
