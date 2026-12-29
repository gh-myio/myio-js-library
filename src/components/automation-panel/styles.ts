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
.myio-auto .myio-auto__search{box-sizing:border-box;width:200px;max-width:100%;height:28px;margin:0;padding:4px 10px;border:1px solid var(--auto-border);border-radius:8px;background:var(--auto-card);color:var(--auto-text);font:inherit;font-size:12px;outline:none}
.myio-auto .myio-auto__search::placeholder{color:var(--auto-muted);opacity:.8}
.myio-auto .myio-auto__search:focus{border-color:var(--auto-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--auto-accent) 20%,transparent)}
.myio-auto__stat{font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:var(--auto-off-bg);color:var(--auto-muted);white-space:nowrap}
.myio-auto__stat b{color:var(--auto-text);font-weight:800}
.myio-auto__stat--filter{font-family:inherit;border:1px solid transparent;cursor:pointer;user-select:none}
.myio-auto__stat--filter:focus-visible{outline:2px solid var(--auto-accent);outline-offset:2px}
.myio-auto__stat--filter.is-off{background:transparent;border:1px dashed currentColor;opacity:.55}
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
.myio-auto__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:16px 30px;padding:0 12px}
.myio-auto__state{padding:40px 16px;text-align:center;color:var(--auto-muted);font-size:14px}
.myio-auto__state strong{display:block;color:var(--auto-text);font-size:15px;margin-bottom:6px}
.myio-auto__card{position:relative;background:var(--auto-card);border:2px solid var(--auto-border);border-radius:14px;padding:12px 48px 8px;display:flex;flex-direction:column;gap:6px;overflow:visible}
.myio-auto__card--conn-online{border-color:#2563eb}
.myio-auto__card--conn-weak{border-color:#f59e0b;animation:myio-auto-weak 2.6s ease-in-out infinite}
.myio-auto__card--conn-offline{border-color:#dc2626;animation:myio-auto-offline 1s ease-in-out infinite}
.myio-auto__card--conn-waiting,.myio-auto__card--conn-unknown{border-color:#9ca3af;border-style:dashed}
@keyframes myio-auto-offline{0%,100%{border-color:#dc2626;box-shadow:0 0 0 3px rgba(220,38,38,.28)}50%{border-color:rgba(220,38,38,.25);box-shadow:0 0 0 0 rgba(220,38,38,0)}}
@keyframes myio-auto-weak{0%,100%{border-color:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.22)}50%{border-color:rgba(245,158,11,.3);box-shadow:0 0 0 0 rgba(245,158,11,0)}}
@media (prefers-reduced-motion:reduce){.myio-auto__card--conn-weak,.myio-auto__card--conn-offline{animation:none}}
.myio-auto__card-top{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px;width:100%}
.myio-auto__icon{width:88px;height:62px;margin:6px auto 0;display:flex;align-items:center;justify-content:center;background:transparent;flex:none;overflow:visible}
.myio-auto__icon img{width:84px;height:84px;max-width:none;flex:none;object-fit:contain;display:block;filter:drop-shadow(0 8px 10px rgba(15,23,42,.22));transition:transform .2s ease;pointer-events:none}
.myio-auto__card:hover .myio-auto__icon img{transform:translateY(-3px) scale(1.04)}
.myio-auto__annots{position:absolute;top:8px;bottom:8px;z-index:2;display:flex;flex-direction:column;align-content:flex-start;gap:6px}
.myio-auto__annots--left{right:calc(100% - 10px);flex-wrap:wrap-reverse}
.myio-auto__annots--right{left:calc(100% - 10px);flex-wrap:wrap;justify-content:center}
.myio-auto__annot{position:relative;width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:11px;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.15);transition:transform .2s ease,box-shadow .2s ease}
.myio-auto__annot:hover{transform:scale(1.15);box-shadow:0 2px 8px rgba(0,0,0,.25)}
.myio-auto__annot b{position:absolute;top:-4px;right:-4px;min-width:14px;height:14px;padding:0 3px;box-sizing:border-box;background:#1a1a2e;color:#fff;border-radius:7px;font-size:9px;font-weight:700;line-height:14px;text-align:center}
.myio-auto__annot svg{display:block}
.myio-auto__annot--alarm{background:#dc2626;color:#fff}
.myio-auto__annot--incident{background:#7c3aed;color:#fff}
.myio-auto__annot--wo{background:#fff7ed;color:#ea580c;border:1px solid rgba(234,88,12,.4);box-sizing:border-box}
.myio-auto__annot--wo b{background:#ea580c}
.myio-auto__annot--ticket{background:#ecfeff;color:#0891b2;border:1px solid rgba(8,145,178,.4);box-sizing:border-box}
.myio-auto__annot--ticket b{background:#0891b2}
.myio-auto__mode{position:absolute;top:6px;right:8px;width:20px;height:20px;border-radius:50%;font-size:11px;font-weight:700;line-height:20px;text-align:center;background:var(--auto-warn-bg);color:var(--auto-warn)}
.myio-auto__mode--auto{background:var(--auto-on-bg);color:var(--auto-on)}
.myio-auto__since{margin-top:8px;padding-top:4px;border-top:1px solid rgba(100,116,139,.14);font-size:9.5px;font-weight:500;line-height:1.2;color:var(--auto-muted);opacity:.75;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:17px;margin-left:-38px;margin-right:-38px}
.myio-auto__card--conn-offline .myio-auto__since{color:var(--auto-bad)}
.myio-auto__card--conn-weak .myio-auto__since{color:var(--auto-warn)}
.myio-auto__live{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:#16a34a;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}
.myio-auto__live i{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 0 rgba(34,197,94,.6);animation:myio-auto-live 1.8s ease-out infinite}
@keyframes myio-auto-live{0%{box-shadow:0 0 0 0 rgba(34,197,94,.6)}100%{box-shadow:0 0 0 7px rgba(34,197,94,0)}}
@media (prefers-reduced-motion:reduce){.myio-auto__live i{animation:none}}
.myio-auto__name{font-size:15px;font-weight:800;line-height:1.2;overflow-wrap:anywhere;text-align:center}
.myio-auto__device{font-size:10px;font-weight:400;color:var(--auto-muted);opacity:.7;letter-spacing:.01em;overflow-wrap:anywhere;text-align:center}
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
.myio-auto__row{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:32px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px 0 8px;border:1px solid var(--auto-border);border-radius:8px;background:var(--auto-card);z-index:1}
.myio-auto__power{font-size:10px;font-weight:800;letter-spacing:.3px;color:var(--auto-off)}
.myio-auto__card--on .myio-auto__power{color:var(--auto-on)}
.myio-auto__actions{z-index:1;position:absolute;left:10px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;border:1px solid var(--auto-border);border-radius:8px;background:var(--auto-card);overflow:hidden}
.myio-auto__action{width:30px;height:28px;display:flex;align-items:center;justify-content:center;border:none;background:transparent;cursor:pointer;padding:0}
.myio-auto__action+.myio-auto__action{border-top:1px solid var(--auto-border)}
.myio-auto__action:hover{background:var(--auto-off-bg)}
.myio-auto__action:focus-visible{outline:2px solid var(--auto-accent);outline-offset:-2px}
.myio-auto__action img{width:16px;height:16px;display:block}
.myio-auto__action--sched{font-size:14px;line-height:1}
.myio-auto__action:disabled{cursor:not-allowed;opacity:.45}
.myio-auto .myio-auto__switch{min-width:36px;max-width:36px;box-sizing:border-box}
.myio-auto--dark .myio-auto__action img{filter:invert(1) brightness(1.6)}
.myio-auto__switch{position:relative;width:36px;height:20px;transform:rotate(-90deg);border-radius:999px;border:none;background:#c5cad6;cursor:pointer;flex:none;padding:0;transition:background .15s}
.myio-auto--dark .myio-auto__switch{background:#3a435a}
.myio-auto__switch::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .15s}
.myio-auto__switch[aria-checked="true"]{background:var(--auto-on)}
.myio-auto__switch[aria-checked="true"]::after{transform:translateX(16px)}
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
