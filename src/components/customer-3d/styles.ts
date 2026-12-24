export const CUSTOMER3D_STYLE_ID = 'myio-customer3d-styles';

export const CUSTOMER3D_CSS = `
.myio-customer3d{--m3-bg:#f8fafc;--m3-card:#fff;--m3-fg:#0f172a;--m3-mut:#64748b;--m3-line:#e2e8f0;--m3-acc:#7c3aed;--m3-on:#fff;--m3-chip:#f1f5f9;
  display:flex;flex-direction:column;gap:10px;width:100%;height:100%;min-height:360px;box-sizing:border-box;color:var(--m3-fg);
  font-family:'Nunito',system-ui,-apple-system,'Segoe UI',sans-serif;font-size:13px;line-height:1.4}
.myio-customer3d[data-theme="dark"]{--m3-bg:#0b1220;--m3-card:#111a2b;--m3-fg:#e5edf8;--m3-mut:#94a3b8;--m3-line:#243049;--m3-acc:#a78bfa;--m3-on:#1e1033;--m3-chip:#1b2740}
.myio-customer3d *{box-sizing:border-box}
.myio-customer3d [hidden]{display:none!important}
.myio-customer3d button{font:inherit;color:inherit}
.myio-customer3d__toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px}
.myio-customer3d__group{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.myio-customer3d__label{color:var(--m3-mut);font-weight:700;font-size:12px;margin-right:2px}
.myio-customer3d__chip{border:1px solid var(--m3-line);background:var(--m3-card);border-radius:999px;padding:3px 11px;font-weight:700;cursor:pointer;color:var(--m3-mut)}
.myio-customer3d__chip[aria-pressed="true"]{background:var(--m3-acc);border-color:var(--m3-acc);color:var(--m3-on)}
.myio-customer3d__chip.is-plain{font-weight:600;color:var(--m3-fg);background:var(--m3-chip)}
.myio-customer3d__chip.is-static{cursor:default}
.myio-customer3d__seg{display:inline-flex;border:1px solid var(--m3-line);border-radius:8px;overflow:hidden}
.myio-customer3d__seg-btn{border:0;background:var(--m3-card);padding:4px 12px;font-weight:700;cursor:pointer;color:var(--m3-mut)}
.myio-customer3d__seg-btn[aria-pressed="true"]{background:var(--m3-acc);color:var(--m3-on)}
.myio-customer3d__legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin-left:auto;color:var(--m3-mut)}
.myio-customer3d__legend-item{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.myio-customer3d__legend-item b{color:var(--m3-fg)}
.myio-customer3d__dot{display:inline-block;flex:0 0 auto;width:10px;height:10px;border-radius:50%;border:1px solid rgba(15,23,42,.18)}
.myio-customer3d__body{display:flex;gap:10px;flex:1 1 auto;min-height:0}
.myio-customer3d__stage{position:relative;flex:1 1 auto;min-width:0;min-height:300px;border:1px solid var(--m3-line);border-radius:12px;overflow:hidden;
  background:radial-gradient(ellipse at 50% 30%,var(--m3-card),var(--m3-bg))}
.myio-customer3d__canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.myio-customer3d__labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.myio-customer3d__floor-label,.myio-customer3d__sel-label{position:absolute;left:0;top:0;white-space:nowrap;border-radius:6px;color:#fff;font-weight:700}
.myio-customer3d__floor-label{background:rgba(15,23,42,.72);font-size:11px;padding:1px 7px;margin:-9px 0 0 -4px}
.myio-customer3d__sel-label{background:#0f172a;font-size:12px;padding:3px 9px;margin:-13px 0 0 0;translate:-50% 0;box-shadow:0 4px 14px rgba(0,0,0,.3)}
.myio-customer3d__tooltip{position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;background:var(--m3-fg);color:var(--m3-card);
  font-size:12px;font-weight:600;padding:3px 8px;border-radius:6px;z-index:2}
.myio-customer3d__state{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;
  background:var(--m3-bg);z-index:3}
.myio-customer3d__state-title{font-size:15px;font-weight:700}
.myio-customer3d__state-detail{color:var(--m3-mut);max-width:440px}
.myio-customer3d__spinner{width:28px;height:28px;border-radius:50%;border:3px solid var(--m3-line);border-top-color:var(--m3-acc);animation:myio-customer3d-spin .9s linear infinite}
@keyframes myio-customer3d-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.myio-customer3d__spinner{animation:none}}
.myio-customer3d__btn{border:0;border-radius:8px;background:var(--m3-acc);color:var(--m3-on)!important;font-weight:700;padding:7px 16px;cursor:pointer}
.myio-customer3d__panel{flex:0 0 300px;width:300px;border:1px solid var(--m3-line);border-radius:12px;background:var(--m3-card);padding:14px;overflow:auto}
.myio-customer3d__panel-head{display:flex;align-items:center;gap:8px}
.myio-customer3d__panel-title{font-size:16px;font-weight:800;flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.myio-customer3d__panel-sub{color:var(--m3-mut);margin:2px 0 10px 18px}
.myio-customer3d__x{border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:var(--m3-mut)!important;padding:0 4px}
.myio-customer3d__facts{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0 0 12px}
.myio-customer3d__facts dt{color:var(--m3-mut)}
.myio-customer3d__facts dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.myio-customer3d__link{border:0;background:transparent;padding:0;font-weight:700;color:var(--m3-acc)!important;cursor:pointer;text-align:left;text-decoration:underline}
.myio-customer3d__section{font-weight:800;border-top:1px solid var(--m3-line);padding-top:10px;margin-bottom:6px}
.myio-customer3d__hint{color:var(--m3-mut)}
.myio-customer3d__devices{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.myio-customer3d__device{display:flex;align-items:center;gap:8px;width:100%;border:1px solid var(--m3-line);border-radius:8px;background:transparent;padding:6px 8px;text-align:left}
.myio-customer3d__device.is-click{cursor:pointer}
.myio-customer3d__device.is-click:hover{border-color:var(--m3-acc)}
.myio-customer3d__device-txt{display:flex;flex-direction:column;min-width:0}
.myio-customer3d__device-name{font-weight:700;overflow-wrap:anywhere}
.myio-customer3d__device-sub{color:var(--m3-mut);font-size:12px}
.myio-customer3d__offplan{border:1px solid var(--m3-line);border-radius:12px;background:var(--m3-card);padding:8px 14px}
.myio-customer3d__offplan summary{cursor:pointer;font-weight:800}
.myio-customer3d__offplan-list{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;max-height:120px;overflow:auto}
.myio-customer3d button:focus-visible{outline:2px solid var(--m3-acc);outline-offset:2px}
.myio-customer3d.is-narrow .myio-customer3d__body{flex-direction:column}
.myio-customer3d.is-narrow .myio-customer3d__panel{flex:0 0 auto;width:100%;max-height:240px}
.myio-customer3d.is-narrow .myio-customer3d__legend{margin-left:0}

.myio-customer3d-overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.55);padding:16px;
  font-family:'Nunito',system-ui,-apple-system,'Segoe UI',sans-serif}
.myio-customer3d-modal{display:flex;flex-direction:column;width:min(1800px,97vw);height:min(1100px,94vh);background:#f8fafc;color:#0f172a;border-radius:16px;
  box-shadow:0 30px 80px rgba(0,0,0,.4);overflow:hidden}
.myio-customer3d-modal[data-theme="dark"]{background:#0b1220;color:#e5edf8}
.myio-customer3d-modal__head{display:flex;align-items:center;gap:10px;padding:12px 18px;background:linear-gradient(135deg,#7c3aed,#5b21b6);color:#fff}
.myio-customer3d-modal__title{font-size:17px;font-weight:800;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.myio-customer3d-modal__close{border:0;background:rgba(255,255,255,.16);color:#fff;width:32px;height:32px;border-radius:8px;font-size:20px;line-height:1;cursor:pointer}
.myio-customer3d-modal__close:hover{background:rgba(255,255,255,.28)}
.myio-customer3d-modal__close:focus-visible{outline:2px solid #fff;outline-offset:2px}
.myio-customer3d-modal__body{flex:1 1 auto;min-height:0;padding:14px;display:flex}
`;
