/**
 * RFC-0245 — three.js is NOT bundled in the library (≈670 KB). It is loaded on
 * demand, only when a 3D view is created: injected namespace → window.THREE →
 * classic <script> from `threeUrl`.
 */
export const DEFAULT_THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.min.js';

const pending = new Map<string, Promise<any>>();

function looksLikeThree(t: any): boolean {
  return !!t && typeof t.WebGLRenderer === 'function' && typeof t.ExtrudeGeometry === 'function';
}

export function loadThree(injected?: unknown, url: string = DEFAULT_THREE_URL): Promise<any> {
  if (looksLikeThree(injected)) return Promise.resolve(injected);
  const w = window as any;
  if (looksLikeThree(w.THREE)) return Promise.resolve(w.THREE);
  const cached = pending.get(url);
  if (cached) return cached;
  const p = new Promise<any>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url;
    s.async = true;
    s.setAttribute('data-myio-three', '1');
    s.onload = () => {
      if (looksLikeThree(w.THREE)) resolve(w.THREE);
      else reject(new Error('three.js loaded but window.THREE is not available'));
    };
    s.onerror = () => {
      pending.delete(url);
      s.remove();
      reject(new Error('Failed to load three.js'));
    };
    document.head.appendChild(s);
  });
  pending.set(url, p);
  return p;
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
