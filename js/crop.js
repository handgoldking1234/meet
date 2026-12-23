/* 사진 자르기 화면 — window.cropImage(src, opts) → Promise<{ blob, dataUrl } | null>
   끌어서 옮기기, 두 손가락·휠·슬라이더로 확대, 90도 회전, 비율(1:1 · 4:5 · 원본) 선택. */
(function () {
  'use strict';
  const css = `
.crop{position:absolute;inset:0;z-index:40;background:#000;color:#fff;display:flex;flex-direction:column;animation:cropin .18s ease-out;touch-action:none;user-select:none;-webkit-user-select:none}
@keyframes cropin{from{opacity:0}}
.crop header{display:flex;align-items:center;gap:4px;padding:8px;min-height:56px}
.crop header b{flex:1;text-align:center;font-size:16px}
.crop .cb{min-width:44px;height:44px;border-radius:22px;display:grid;place-items:center;color:#fff;font-weight:700;font-size:15px;padding:0 12px;background:none;border:0;cursor:pointer}
.crop .cb.done{background:#DB1A6E}
.crop .cb:focus-visible{outline:3px solid #fff;outline-offset:2px}
.crop .stage{position:relative;flex:1;overflow:hidden;cursor:grab;min-height:0}
.crop .stage:active{cursor:grabbing}
.crop .stage img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;will-change:transform;pointer-events:none}
.crop .frame{position:absolute;z-index:1;left:50%;top:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 9999px rgba(0,0,0,.6);border:2px solid #fff;border-radius:4px;pointer-events:none}
.crop .frame i{position:absolute;background:rgba(255,255,255,.35)}
.crop .frame i:nth-child(1){left:33.33%;top:0;bottom:0;width:1px}.crop .frame i:nth-child(2){left:66.66%;top:0;bottom:0;width:1px}
.crop .frame i:nth-child(3){top:33.33%;left:0;right:0;height:1px}.crop .frame i:nth-child(4){top:66.66%;left:0;right:0;height:1px}
.crop .tools{padding:12px 16px max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px}
.crop .zoom{display:flex;align-items:center;gap:10px}
.crop .zoom input{flex:1;accent-color:#DB1A6E;height:28px}
.crop .zoom span{font-size:12px;opacity:.7;width:28px;text-align:center}
.crop .row2{display:flex;gap:8px;align-items:center}
.crop .rt{flex:1;display:flex;gap:6px}
.crop .rt button,.crop .rot{height:40px;border-radius:20px;border:1px solid rgba(255,255,255,.3);background:none;color:#fff;font-size:14px;padding:0 14px;cursor:pointer}
.crop .rt button.on{background:#fff;color:#000;border-color:#fff;font-weight:700}
.crop .hint{font-size:12px;opacity:.6;text-align:center;margin:0}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  const RATIOS = [['1:1', 1], ['4:5', 4 / 5], ['원본', 0]];

  window.cropImage = function (src, opts = {}) {
    return new Promise((resolve) => {
      const host = opts.host || document.getElementById('app') || document.body;
      const img = new Image();
      if (/^https?:/.test(src)) img.crossOrigin = 'anonymous';
      img.onerror = () => { resolve(null); };
      img.onload = () => open();
      img.src = src;
      let el, stage, frame, slider, S;
      function open() {
        S = { ratio: opts.ratio ?? 1, r: 0, s: 1, min: 1, tx: 0, ty: 0, fw: 0, fh: 0 };
        el = document.createElement('div'); el.className = 'crop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '사진 자르기');
        el.innerHTML = `<header><button class="cb" data-c="cancel" aria-label="${opts.total > 1 ? '이 사진 건너뛰기' : '취소'}">${opts.total > 1 ? '건너뛰기' : '취소'}</button>
          <b>사진 자르기${opts.total > 1 ? ` (${opts.index + 1}/${opts.total})` : ''}</b><button class="cb done" data-c="done">완료</button></header>
          <div class="stage"><div class="frame"><i></i><i></i><i></i><i></i></div></div>
          <div class="tools"><div class="zoom"><span aria-hidden="true">－</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="확대"><span aria-hidden="true">＋</span></div>
          <div class="row2"><div class="rt" role="group" aria-label="비율">${RATIOS.map(([l, v]) => `<button data-ratio="${v}" class="${v === S.ratio ? 'on' : ''}">${l}</button>`).join('')}</div>
          <button class="rot" data-c="rot" aria-label="90도 돌리기">↻ 돌리기</button></div>
          <p class="hint">끌어서 위치를 옮기고, 두 손가락이나 아래 막대로 확대해요</p></div>`;
        host.append(el);
        stage = el.querySelector('.stage'); frame = el.querySelector('.frame'); slider = el.querySelector('input');
        stage.append(img);
        img.style.width = img.naturalWidth + 'px'; img.style.height = img.naturalHeight + 'px';
        layout(true);
        bind();
        el.querySelector('[data-c=done]').focus();
      }
      const rotated = () => S.r % 180 !== 0;
      const ew = () => rotated() ? img.naturalHeight : img.naturalWidth;
      const eh = () => rotated() ? img.naturalWidth : img.naturalHeight;
      function layout(reset) {
        const W = stage.clientWidth, H = stage.clientHeight, pad = 20;
        const ratio = S.ratio || ew() / eh();
        let fw = W - pad * 2, fh = fw / ratio;
        if (fh > H - pad * 2) { fh = H - pad * 2; fw = fh * ratio; }
        S.fw = fw; S.fh = fh;
        frame.style.width = fw + 'px'; frame.style.height = fh + 'px';
        const prevRel = S.min ? S.s / S.min : 1;
        S.min = Math.max(fw / ew(), fh / eh());
        S.s = reset ? S.min : S.min * Math.max(1, prevRel);
        if (reset) { S.tx = 0; S.ty = 0; }
        apply();
      }
      function clamp() {
        S.s = Math.min(Math.max(S.s, S.min), S.min * 4);
        const mx = Math.max(0, (ew() * S.s - S.fw) / 2), my = Math.max(0, (eh() * S.s - S.fh) / 2);
        S.tx = Math.min(mx, Math.max(-mx, S.tx)); S.ty = Math.min(my, Math.max(-my, S.ty));
      }
      function apply() {
        clamp();
        img.style.transform = `translate(calc(-50% + ${S.tx}px), calc(-50% + ${S.ty}px)) rotate(${S.r}deg) scale(${S.s})`;
        slider.value = String(S.s / S.min);
      }
      function zoomTo(ns) { const k = Math.min(Math.max(ns, S.min), S.min * 4) / S.s; S.tx *= k; S.ty *= k; S.s *= k; apply(); }
      function bind() {
        const pts = new Map(); let last = null, pinch = null;
        stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = { x: e.clientX, y: e.clientY }; pinch = null; });
        stage.addEventListener('pointermove', (e) => {
          if (!pts.has(e.pointerId)) return;
          pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pts.size >= 2) {
            const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (pinch) zoomTo(S.s * d / pinch); pinch = d; return;
          }
          if (last) { S.tx += e.clientX - last.x; S.ty += e.clientY - last.y; last = { x: e.clientX, y: e.clientY }; apply(); }
        });
        const up = (e) => { pts.delete(e.pointerId); pinch = null; const rest = [...pts.values()][0]; last = rest ? { ...rest } : null; };
        stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
        stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomTo(S.s * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
        slider.addEventListener('input', () => zoomTo(S.min * +slider.value));
        el.addEventListener('keydown', (e) => {
          const k = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
          if (k && e.target === slider) return;
          if (k) { e.preventDefault(); S.tx += k[0]; S.ty += k[1]; apply(); }
          if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
          if (e.key === '+' || e.key === '=') zoomTo(S.s * 1.1);
          if (e.key === '-') zoomTo(S.s / 1.1);
        });
        el.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          if (b.dataset.ratio !== undefined) { S.ratio = +b.dataset.ratio; el.querySelectorAll('[data-ratio]').forEach((x) => x.classList.toggle('on', x === b)); return layout(true); }
          if (b.dataset.c === 'rot') { S.r = (S.r + 90) % 360; return layout(true); }
          if (b.dataset.c === 'cancel') return finish(false);
          if (b.dataset.c === 'done') return finish(true);
        });
        window.addEventListener('resize', onResize);
      }
      const onResize = () => layout(false);
      function finish(ok) {
        window.removeEventListener('resize', onResize);
        if (!ok) { el.remove(); return resolve(null); }
        const OW = Math.round(Math.max(720, Math.min(1080, S.fw / S.s))); // 최소 720px, 최대 1080px
        const OH = Math.round(OW * S.fh / S.fw);
        const c = document.createElement('canvas'); c.width = OW; c.height = OH;
        const x = c.getContext('2d'); const k = OW / S.fw;
        x.fillStyle = '#fff'; x.fillRect(0, 0, OW, OH);
        x.translate(OW / 2 + S.tx * k, OH / 2 + S.ty * k); x.rotate(S.r * Math.PI / 180); x.scale(S.s * k, S.s * k);
        x.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        let dataUrl;
        try { dataUrl = c.toDataURL('image/jpeg', 0.85); } catch (err) { el.remove(); return resolve(null); }
        // 용량이 작은 webp로 저장. webp로 못 만드는 브라우저(일부 사파리)는 jpeg로.
        c.toBlob((blob) => {
          if (blob && blob.type === 'image/webp') { el.remove(); return resolve({ blob, dataUrl }); }
          c.toBlob((jb) => { el.remove(); resolve({ blob: jb, dataUrl }); }, 'image/jpeg', 0.85);
        }, 'image/webp', 0.82);
      }
    });
  };
})();
