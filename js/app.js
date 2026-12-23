/* 나어때? — 단체미팅 쌍방 매칭 앱 (meet.iux.kr)
   데이터: Supabase iux-cloud (meet_ 로 시작하는 표·함수). 규칙은 서버 함수에서 지킨다. */
(function () {
'use strict';
const SB_URL = 'https://flrdiplgoeyuvffwxvhq.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZscmRpcGxnb2V5dXZmZnd4dmhxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3NTgzNTgsImV4cCI6MjEwODMzNDM1OH0.yNLMwIgvr-f-TwU3fAHuSEC5QjvPp9K3I2T1jkC5UQk'; // 공개(anon) 키: 코드에 넣어도 되는 키
const BUCKET = 'meet-photos';
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, extra = '') => `<i data-lucide="${n}" ${extra}></i>`;
const icons = () => { try { window.lucide && lucide.createIcons(); } catch (e) {} };
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} } };

if (!window.supabase) { document.body.innerHTML = '<p style="padding:40px;text-align:center">앱을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.</p>'; return; }
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });

const COLORS = ['#DB1A6E', '#3D5AFE', '#00897B', '#6D4C41', '#5E35B1', '#F4511E', '#1E88E5', '#8E24AA'];
const PLACES = ['홍대입구역', '강남역', '성수역', '건대입구역', '신촌역', '판교역', '잠실역', '서면역'];
const AGE_PRESET = [['20대 초반', 20, 24], ['20대 중반', 24, 28], ['20대 후반', 27, 30], ['30대 초반', 30, 34], ['30대', 30, 39], ['나이 무관', 19, 99]];
const REASONS = ['약속 시간 안 지킴', '무례한 말·행동', '불쾌한 연락·스킨십', '노쇼', '사진·나이·성별이 달라요'];
const MAXN = 8, MAXPH = 6;
const YEAR = new Date().getFullYear();
const ageTxt = (a, b) => b >= 99 ? (a <= 19 ? '나이 무관' : `${a}세 이상`) : `${a}~${b}세`;
const colorOf = (id) => COLORS[[...String(id || '')].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length];
const roomName = (r) => `${r.place} ${r.m}:${r.w}`;
const tColor = (t) => t < 36.5 ? '#5b7bd6' : t < 40 ? '#e0609a' : t < 50 ? '#DB1A6E' : '#b0003a';
const tempB = (t) => { t = Number(t ?? 36.5); return `<span class="tmp" style="color:${tColor(t)}">${ic('thermometer', 'style="width:13px;height:13px"')}${t.toFixed(1)}°</span>`; };
const badges = (o) => `${o.verified ? `<span class="vb" title="PASS 본인인증">${ic('shield-check')}인증</span>` : ''}${o.face ? `<span class="vb face" title="얼굴 인증">${ic('scan-face')}얼굴</span>` : ''}`;
const ago = (t) => { const s = (Date.now() - new Date(t).getTime()) / 1000; return s < 60 ? '방금 전' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : `${Math.floor(s / 86400)}일 전`; };
const deviceId = (() => { let d = ls.get('meet_device', null); if (!d) { d = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); ls.set('meet_device', d); } return d; })();
const errMsg = (e) => { const m = (e && (e.message || e.error_description)) || String(e || ''); return /fetch|network/i.test(m) ? '인터넷 연결을 확인해 주세요' : m.replace(/^.*?ERROR:\s*/, ''); };

const S = {
  user: null, me: null, tab: 'home', filter: '전체', place: ls.get('meet_place', '전체 지역'),
  rooms: [], page: null, sheet: null, rankG: 'all', rankP: 'week', badge: { my: 0, chat: 0 }, admin: false, chan: null, poll: null, booted: false
};

function toast(t) { const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; $('#app').append(el); setTimeout(() => el.remove(), 2200); }
async function rpc(name, args) { const { data, error } = await sb.rpc(name, args || {}); if (error) throw error; return data; }
async function guard(fn) { try { return await fn(); } catch (e) { toast(errMsg(e)); console.warn(e); return undefined; } }

/* ---------- 사진 (비공개 저장소 → 서명 주소) ---------- */
const PH = {};
function avIn(o, initial) {
  const path = o && o.photo;
  const ch = esc(((initial ?? o?.nick ?? o?.name) || '?')[0]);
  if (!path) return ch;
  if (PH[path]) return `<img src="${PH[path]}" alt="" class="avimg">`;
  return `<span data-ph="${esc(path)}" style="display:contents">${ch}</span>`;
}
async function hydratePhotos(root = document) {
  const els = [...root.querySelectorAll('[data-ph]')];
  const need = [...new Set(els.map((e) => e.dataset.ph).filter((p) => PH[p] === undefined))];
  if (need.length) {
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(need, 3600).catch(() => ({ data: null }));
    (data || []).forEach((d) => { PH[d.path] = d.signedUrl || null; });
    need.forEach((p) => { if (PH[p] === undefined) PH[p] = null; });
  }
  els.forEach((e) => { const u = PH[e.dataset.ph]; if (u) e.outerHTML = `<img src="${u}" alt="" class="avimg">`; });
}
const picker = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true });
document.body.append(picker);
picker.addEventListener('change', async () => {
  const files = [...picker.files].filter((f) => f.type.startsWith('image/'));
  picker.value = '';
  if (!files.length || !S.user) return;
  const cur = S.onboard ? S.onboard.photos : (S.me?.photos || []);
  const room = MAXPH - cur.length;
  if (room <= 0) return toast(`사진은 ${MAXPH}장까지 올릴 수 있어요`);
  const added = [], pick = files.slice(0, room);
  for (let i = 0; i < pick.length; i++) {
    const url = URL.createObjectURL(pick[i]);
    const cut = await window.cropImage(url, { index: i, total: pick.length, ratio: 1 });
    URL.revokeObjectURL(url);
    if (!cut || !cut.blob) continue;
    const path = await uploadBlob(cut.blob); if (path) added.push(path);
  }
  if (!added.length) return;
  if (S.onboard) { S.onboard.photos.push(...added); drawPage(); return; }
  await savePhotos([...cur, ...added]);
  toast(`사진 ${added.length}장을 추가했어요`);
  if (S.after) { const a = S.after; S.after = null; closeSheet(); a(); }
});
async function uploadBlob(blob) {
  const webp = blob.type === 'image/webp';
  const path = `${S.user.id}/${Date.now()}${Math.random().toString(36).slice(2, 6)}.${webp ? 'webp' : 'jpg'}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: webp ? 'image/webp' : 'image/jpeg', upsert: false, cacheControl: '31536000' });
  if (error) { toast(errMsg(error)); return null; }
  PH[path] = URL.createObjectURL(blob); return path;
}
async function savePhotos(list) {
  const { data, error } = await sb.from('meet_profiles').update({ photos: list }).eq('id', S.user.id).select().single();
  if (error) { toast(errMsg(error)); return false; }
  S.me = data; render(); return true;
}

/* ---------- 로그인·프로필 ---------- */
async function login() {
  ss.set('meet_after_login', location.search || '');
  const { error } = await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: location.origin + location.pathname } });
  if (error) toast(errMsg(error));
}
async function relogin() {
  ss.set('meet_reauth', S.reauthWhy || 'device');
  const { error } = await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'login' } } });
  if (error) toast(errMsg(error));
}
async function loadMe() {
  if (!S.user) { S.me = null; return; }
  const { data } = await sb.from('meet_profiles').select('*').eq('id', S.user.id).maybeSingle();
  S.me = data || null;
}
function needLogin() { openSheet({ name: 'login' }); }
/* 참여 전 확인: 로그인 → 프로필 → 사진 → 기기 확인 */
function ready(next) {
  if (!S.user) { S.after = next; return needLogin(); }
  if (!S.me) { S.after = next; return startOnboard(); }
  if (!S.me.photos?.length) { S.after = next; return openSheet({ name: 'needphoto' }); }
  if (S.me.reauth_required) return openSheet({ name: 'blocked' });
  if (S.reauthWhy) return openReauth(S.reauthWhy);
  next();
}

/* ---------- 탭 화면 ---------- */
function renderTabs() {
  const T = [['home', 'house', '홈'], ['rank', 'trophy', '랭킹'], ['my', 'heart', '내 미팅'], ['chat', 'message-circle', '채팅'], ['me', 'user', '나의 정보']];
  $('#tabs').innerHTML = T.map(([k, i, l]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-tab="${k}">${ic(i)}${l}${S.badge[k] ? `<span class="dot">${S.badge[k]}</span>` : ''}</button>`).join('');
}
function roomRow(r) {
  const full = r.nm >= r.m && r.nw >= r.w;
  const mine = r.my_status === 'accepted' ? '참여 중' : r.my_status === 'pending' ? '신청함' : '';
  return `<button class="row" data-room="${r.id}">
    <span class="thumb" style="background:${colorOf(r.id)}">${r.m}:${r.w}<small>${esc(r.place.replace(/역$/, ''))}</small></span>
    <span style="flex:1">
      <p class="rt">${esc(roomName(r))}</p>
      <span class="meta">${esc(r.title || '한 줄 소개 없음')} · ${ago(r.created_at)}</span><br>
      ${r.half ? `<span class="badge pk">${r.half === 'F' ? '여자팀 완성 · 남자' : '남자팀 완성 · 여자'} ${r.half === 'F' ? r.m - r.nm : r.w - r.nw}명 구해요</span>`
      : `<span class="badge ${r.nm >= r.m ? '' : 'pk'}">남 ${r.nm}/${r.m}</span><span class="badge ${r.nw >= r.w ? '' : 'pk'}">여 ${r.nw}/${r.w}</span>`}
      <span class="badge">${ageTxt(r.a1, r.a2)}</span>${full ? '<span class="badge">마감</span>' : ''}${mine ? `<span class="badge pk">${mine}</span>` : ''}
    </span></button>`;
}
async function loadRooms() { const d = await guard(() => rpc('meet_list_rooms')); if (d) S.rooms = d; }
/* 알림 숫자: 내 미팅(신청·선택·평가 할 일) / 채팅(안 읽은 대화) */
const readKey = (id) => 'meet_read_' + id;
const isUnread = (c) => c.last_id && c.last_sender !== S.user.id && c.last_id > ls.get(readKey(c.id), 0);
async function loadInbox() {
  if (!S.user || !S.me) { S.badge = { my: 0, chat: 0 }; return renderTabs(), icons(); }
  try {
    const [ib, chats] = await Promise.all([rpc('meet_inbox'), rpc('meet_my_chats')]);
    S.chats = chats || [];
    const before = S.badge.my + S.badge.chat;
    S.badge = { my: (ib.requests || 0) + (ib.to_pick || 0) + (ib.to_rate || 0), chat: S.chats.filter(isUnread).length };
    if (S.inboxReady && S.badge.my + S.badge.chat > before) toast(S.badge.chat ? '새 메시지가 왔어요' : '내 미팅에 새 소식이 있어요');
    S.inboxReady = true;
    renderTabs(); icons();
  } catch (e) { console.warn(e); }
}
function render() {
  if (S.page) return; renderView();
}
async function renderView() {
  const v = $('#view'), tab = S.tab;
  if (tab === 'home') {
    const F = ['전체', '반쪽 방', '1:1', '2:2', '3:3', '4:4 이상', '인원 다름'];
    const list = S.rooms.filter((r) => (S.place === '전체 지역' || r.place === S.place) && (
      S.filter === '전체' || (S.filter === '반쪽 방' ? !!r.half : S.filter === '4:4 이상' ? r.m >= 4 && r.w >= 4 : S.filter === '인원 다름' ? r.m !== r.w : S.filter === `${r.m}:${r.w}`)));
    v.innerHTML = `<header class="top"><h1><span class="brand">나어때?</span><button data-act="placesheet" class="chip" style="display:flex;align-items:center;gap:2px;margin-left:8px;height:34px;font-weight:700">${ic('map-pin', 'style="width:15px;height:15px"')}${esc(S.place)}${ic('chevron-down', 'style="width:15px;height:15px"')}</button><span style="flex:1"></span></h1>
      <button class="ib" data-act="code" aria-label="코드로 입장">${ic('hash')}</button>
      <button class="ib" data-act="refresh" aria-label="새로고침">${ic('rotate-cw')}</button></header>
      <div class="chips">${F.map((f) => `<button class="chip ${S.filter === f ? 'on' : ''}" data-filter="${esc(f)}">${esc(f)}</button>`).join('')}</div>
      <main class="main">${list.length ? list.map(roomRow).join('') : `<div class="empty">${ic('map-pin')}<br>${esc(S.place)}에 열린 공개방이 아직 없어요.<br>첫 방을 만들어 보세요!</div>`}
      <p class="sample">공개방만 보여요. 친구끼리 만든 비공개방은 위 # 버튼에 방 코드를 넣어 들어가요.</p><div style="height:90px"></div></main>
      <button class="fab" data-act="create">${ic('plus')}방 만들기</button>`;
  } else if (!S.user && tab !== 'rank') {
    const t = { my: '내 미팅', chat: '채팅', me: '나의 정보' }[tab];
    v.innerHTML = `<header class="top"><h1>${t}</h1></header><main class="main"><div class="empty">${ic('lock')}<br><b style="color:var(--ink);font-size:17px">로그인하면 볼 수 있어요</b><br>${tab === 'chat' ? '매칭된 사람과의 대화는 본인만 볼 수 있어요.' : tab === 'my' ? '참여한 미팅이 여기에 모여요.' : '프로필 사진과 사랑의 온도를 관리해요.'}</div>
      <div style="padding:0 18px"><button class="cta kakao" data-act="login">${ic('message-circle')}카카오로 시작하기</button></div></main>`;
  } else if (tab === 'rank') {
    v.innerHTML = `<header class="top"><h1>하트 랭킹</h1><button class="ib" data-act="rules" aria-label="랭킹·온도 규칙">${ic('info')}</button></header>
      <div class="chips">${[['all', '전체'], ['F', '여자'], ['M', '남자']].map(([k, l]) => `<button class="chip ${S.rankG === k ? 'on' : ''}" data-rg="${k}">${l}</button>`).join('')}<span style="width:8px"></span>${[['week', '이번 주'], ['all', '누적']].map(([k, l]) => `<button class="chip ${S.rankP === k ? 'on' : ''}" data-rp="${k}">${l}</button>`).join('')}</div>
      <main class="main" id="rankbody"><div class="empty">불러오는 중…</div></main>`;
    if (!S.user) { $('#rankbody').innerHTML = `<div class="empty">${ic('trophy')}<br>로그인하면 랭킹을 볼 수 있어요.</div><div style="padding:0 18px"><button class="cta kakao" data-act="login">${ic('message-circle')}카카오로 시작하기</button></div>`; }
    else {
      const list = (await guard(() => rpc('meet_ranking', { p_gender: S.rankG, p_period: S.rankP }))) || [];
      if (S.tab !== 'rank' || S.page) return;
      S.rankList = list;
      const top = list.slice(0, 3), order = [top[1], top[0], top[2]].filter(Boolean);
      const mine = list.findIndex((x) => x.id === S.user.id);
      $('#rankbody').innerHTML = !list.length ? `<div class="empty">${ic('heart')}<br>아직 하트를 받은 사람이 없어요.<br>미팅이 끝나고 평가가 반영되면 랭킹이 생겨요.</div>` :
        `<div class="pod">${order.map((x) => { const rank = list.indexOf(x) + 1, sz = rank === 1 ? 72 : 56; return `<div><button data-prof="${x.id}" style="padding:0;display:flex;flex-direction:column;align-items:center;gap:4px" aria-label="${esc(x.nick)} 프로필"><span class="av" style="background:${colorOf(x.id)};width:${sz}px;height:${sz}px;font-size:${sz / 2.8}px">${avIn(x)}</span><b>${esc(x.nick)}</b><span style="color:var(--pk);font-weight:700;display:flex;align-items:center;gap:2px">${ic('heart', 'style="width:14px;height:14px;fill:var(--pk)"')}${x.hearts}</span></button><span class="st" style="height:${rank === 1 ? 70 : rank === 2 ? 50 : 36}px">${rank}</span></div>`; }).join('')}</div>
        ${mine >= 0 ? `<button class="rk" data-prof="${S.user.id}" style="width:100%;text-align:left;background:var(--pks)"><span class="no" style="color:var(--pk)">${mine + 1}</span><span class="av" style="background:var(--pk)">${avIn(list[mine])}</span><span style="flex:1"><b>${esc(list[mine].nick)} (나)</b><br>${tempB(list[mine].temp)}</span><b style="color:var(--pk)">${ic('heart', 'style="width:15px;height:15px;fill:var(--pk)"')} ${list[mine].hearts}</b></button>` : ''}
        ${list.slice(3).map((x, j) => `<button class="rk" data-prof="${x.id}" style="width:100%;text-align:left"><span class="no">${j + 4}</span><span class="av" style="background:${colorOf(x.id)}">${avIn(x)}</span><span style="flex:1"><b>${esc(x.nick)}</b>${badges(x)} <span class="meta" style="font-size:12px">${x.gender === 'F' ? '여' : '남'} · ${x.age}세</span><br>${tempB(x.temp)}</span><b>${ic('heart', 'style="width:15px;height:15px"')} ${x.hearts}</b></button>`).join('')}
        <p class="sample">하트는 같은 방에서 실제로 만난 사람에게만, 한 미팅에 한 번 보낼 수 있어요.</p><div style="height:24px"></div>`;
    }
  } else if (tab === 'my') {
    v.innerHTML = `<header class="top"><h1>내 미팅</h1></header><main class="main" id="mybody"><div class="empty">불러오는 중…</div></main>`;
    const list = (await guard(() => rpc('meet_my_rooms'))) || [];
    if (S.tab !== 'my' || S.page) return;
    const st = { waiting: '모이는 중', picking: '선택 중', revealed: '결과 공개', closed: '끝남' };
    $('#mybody').innerHTML = list.length ? list.map((h) => `
      <button class="row" data-myroom="${h.id}" style="align-items:center"><span class="av" style="background:${h.matched ? 'var(--pk)' : colorOf(h.id)}">${ic(h.matched ? 'heart' : 'users')}</span>
      <span style="flex:1"><p class="rt">${esc(roomName(h))}${h.is_host ? ' <span class="badge">방장</span>' : ''}</p><span class="meta">${h.my_status === 'pending' ? '참여 신청 대기 중' : st[h.status]} · ${ago(h.created_at)}${h.matched ? ' · 매칭됨' : ''}</span>${h.requests ? `<br><span class="badge pk">참여 신청 ${h.requests}건 확인하기</span>` : ''}${h.to_pick ? '<br><span class="badge pk">지금 선택할 차례예요</span>' : ''}${h.to_rate ? '<br><span class="badge pk">평가를 남겨 주세요</span>' : ''}</span>${ic('chevron-right')}</button>`).join('')
      : `<div class="empty">${ic('heart')}<br>아직 참여한 미팅이 없어요.<br>홈에서 방을 골라 신청해 보세요.</div>`;
  } else if (tab === 'chat') {
    v.innerHTML = `<header class="top"><h1>채팅</h1></header><main class="main" id="chatbody"><div class="empty">불러오는 중…</div></main>`;
    const list = (await guard(() => rpc('meet_my_chats'))) || [];
    if (S.tab !== 'chat' || S.page) return;
    S.chats = list;
    $('#chatbody').innerHTML = list.length ? list.map((c) => `
      <button class="row" data-chat="${c.id}" style="align-items:center"><span class="av" style="background:${colorOf(c.partner)}">${avIn(c)}</span>
      <span style="flex:1"><p class="rt" style="font-weight:700">${esc(c.nick)}${badges(c)}</p><span class="meta">${esc(c.last_body || `${roomName(c)}에서 매칭됐어요`)}</span></span><span class="meta" style="font-size:12px;text-align:right">${ago(c.last_at)}${isUnread(c) ? '<br><span style="display:inline-grid;place-items:center;min-width:18px;height:18px;border-radius:9px;background:var(--pk);color:#fff;font-size:11px;font-weight:700;margin-top:4px" aria-label="안 읽은 메시지">N</span>' : ''}</span></button>`).join('')
      : `<div class="empty">${ic('message-circle')}<br>서로 고르면 여기서 1:1 대화가 열려요.</div>`;
  } else {
    const me = S.me;
    if (!me) { v.innerHTML = `<header class="top"><h1>나의 정보</h1></header><main class="main"><div class="empty">프로필을 만들면 미팅에 참여할 수 있어요.</div><div style="padding:0 18px"><button class="cta" data-act="onboard">프로필 만들기</button></div></main>`; }
    else {
      const ph = me.photos || [];
      const logs = (await sb.from('meet_temp_log').select('*').order('created_at', { ascending: false }).limit(3)).data || [];
      if (S.tab !== 'me' || S.page) return;
      v.innerHTML = `<header class="top"><h1>나의 정보</h1></header><main class="main" style="padding:8px 18px 24px;display:flex;flex-direction:column;gap:18px">
      <div class="prof">
        <button class="pav" ${ph.length ? 'data-view="0"' : 'data-act="addphoto"'} aria-label="${ph.length ? '프로필 사진 크게 보기' : '프로필 사진 추가'}">${ph.length ? avIn({ photo: ph[0], nick: me.nick }) : `<span>${esc(me.nick[0])}</span>`}${ph.length > 1 ? `<em>${ph.length}</em>` : ''}</button>
        <button class="cam" data-act="addphoto" aria-label="사진 추가">${ic('camera')}</button>
        <b style="font-size:22px;margin-top:6px">${esc(me.nick)}${badges(me)}</b>
        <span class="meta">${me.gender === 'F' ? '여자' : '남자'} · ${YEAR - me.birth_year}세${me.intro ? ' · ' + esc(me.intro) : ''}</span></div>
      <div class="vcard">
        <button class="${me.verified ? 'ok' : ''}" data-act="passinfo"><b style="display:flex;align-items:center;gap:4px;color:${me.verified ? '#0a8a5f' : 'var(--ink)'}">${ic('shield-check', 'style="width:18px;height:18px"')}본인 인증</b><span class="meta" style="font-size:12px">${me.verified ? '완료' : 'PASS 연동 준비 중 · 지금은 가입 정보 잠금'}</span></button>
        <button class="${me.face ? 'ok' : ''}" data-act="faceinfo"><b style="display:flex;align-items:center;gap:4px;color:${me.face ? '#3d5afe' : 'var(--ink)'}">${ic('scan-face', 'style="width:18px;height:18px"')}얼굴 인증</b><span class="meta" style="font-size:12px">${me.face ? '완료' : '준비 중'}</span></button></div>
      <div class="tcard"><div style="display:flex;justify-content:space-between;align-items:baseline"><b>사랑의 온도 ${ic('thermometer', 'style="width:16px;height:16px"')}</b><span style="font-size:26px;font-weight:900;color:${tColor(me.temp)}">${Number(me.temp).toFixed(1)}°</span></div>
        <div class="tbar"><i style="width:${Math.min(100, Math.max(4, (me.temp - 30) / 0.4))}%;background:${tColor(me.temp)}"></i></div>
        <div style="display:flex;justify-content:space-between" class="meta"><span>첫 온도 36.5°</span><span style="display:flex;align-items:center;gap:3px;color:var(--pk);font-weight:700">${ic('heart', 'style="width:14px;height:14px;fill:var(--pk)"')}받은 하트 ${me.hearts}</span></div>
        ${logs.map((l) => `<div style="border-top:1px solid var(--line);padding-top:8px;font-size:13px"><b style="color:${l.delta >= 0 ? 'var(--pk)' : '#4153c4'}">${l.delta >= 0 ? '+' : ''}${Number(l.delta).toFixed(1)}°</b>${l.hearts ? ` · 하트 ${l.hearts}` : ''} <span class="meta">${ago(l.created_at)}</span>${(l.notes || []).map((n) => `<br><span class="meta">· ${esc(n)}</span>`).join('')}</div>`).join('')}
        <button class="chip" data-act="rules" style="align-self:flex-start">${ic('scale', 'style="width:14px;height:14px;vertical-align:-2px"')} 공정한 온도 규칙 보기</button></div>
      <div><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>프로필 사진 ${ph.length}/${MAXPH} <span style="color:var(--pk);font-size:12px">· 1장 필수</span></b><span class="cap">첫 장이 대표 사진이에요</span></div>
        <div class="pgrid">${ph.map((p, i) => `<button data-view="${i}" aria-label="사진 ${i + 1} 크게 보기">${avIn({ photo: p })}${i === 0 ? '<i class="rep">대표</i>' : ''}</button>`).join('')}${ph.length < MAXPH ? `<button class="add" data-act="addphoto" aria-label="사진 추가">${ic('plus')}<span>사진 추가</span></button>` : ''}</div></div>
      <div class="lbl">사진 공개 범위<div class="seg two"><button data-scope="match" class="${me.photo_scope === 'match' ? 'on' : ''}">매칭된 상대만</button><button data-scope="room" class="${me.photo_scope === 'room' ? 'on' : ''}">같은 방 사람 모두</button></div>
        <span class="cap">${me.photo_scope === 'match' ? '선택할 때는 닉네임·소개·온도만 보이고, 서로 고른 뒤에 사진이 열려요.' : '같은 방 참가자와, 내가 신청한 방의 방장에게 사진이 보여요.'}</span></div>
      <button class="cta ghost" data-act="editme">${ic('pencil')}닉네임·소개 바꾸기</button>
      <div class="note">${ic('shield-check')}<span>이름·이메일·전화번호는 상대에게 보이지 않아요. 성별과 출생연도는 처음 정한 뒤 바꿀 수 없어요.</span></div>
      <div style="display:flex;gap:14px;justify-content:center;font-size:13px;flex-wrap:wrap"><a href="terms.html" target="_blank" rel="noopener" style="color:var(--sub)">이용약관</a><a href="privacy.html" target="_blank" rel="noopener" style="color:var(--sub)">개인정보 처리방침</a>${S.admin ? '<a href="admin.html" style="color:var(--pk);font-weight:700">운영자 화면</a>' : ''}</div>
      <button class="cta ghost" data-act="logout" style="color:var(--sub)">${ic('log-out')}로그아웃</button></main>`;
    }
  }
  renderTabs(); icons(); hydratePhotos(v);
}

/* ---------- 풀페이지 ---------- */
function openPage(p) { S.page = p; drawPage(); }
function closePage() { stopRoom(); S.page = null; S.onboard = null; document.querySelector('.page')?.remove(); renderView(); loadInbox(); }
const stepper = (key, val, min, max) => `<div class="step"><button class="ib" data-step="${key}:-1" aria-label="줄이기" ${val <= min ? 'disabled' : ''}>${ic('minus')}</button><b>${val}</b><button class="ib" data-step="${key}:1" aria-label="늘리기" ${val >= max ? 'disabled' : ''}>${ic('plus')}</button></div>`;
const createOk = (p) => p.place.trim() && /^\d{4}$/.test(p.pw) && p.a1 >= 19 && p.a2 >= p.a1 && !p.busy;
const previewTxt = (p) => { const n = `<b>${esc((p.place.trim() || '장소') + ' ' + p.m + ':' + p.w)}</b> · ${ageTxt(p.a1, p.a2)}`; return p.open ? `목록에 ${n}로 보여요. 모르는 사람은 신청 후 내가 수락하면 들어오고, 친구는 방 코드+비번으로 바로 들어와요.` : `목록에는 안 보여요. ${n} 방 코드와 비번을 친구들에게 보내세요.`; };
function drawPage() {
  const old = document.querySelector('.page');
  if (!S.page) { old?.remove(); return; }
  const keep = old && old.dataset.name === S.page.name;
  const p = S.page; const el = document.createElement('section'); el.className = 'page'; el.dataset.name = p.name;
  if (keep) el.style.animation = 'none';
  const sc = old?.querySelector('.pbody')?.scrollTop || 0;
  const head = (t, act = 'close', icon = 'chevron-left') => `<header class="top" style="padding-left:6px"><button class="ib" data-act="${act}" aria-label="뒤로">${ic(icon)}</button><h1 style="font-size:18px">${t}</h1></header>`;
  el.innerHTML = pageHTML(p, head);
  old?.remove();
  $('#app').append(el); icons(); hydratePhotos(el);
  if (keep) { const pb = el.querySelector('.pbody'); if (pb) pb.scrollTop = sc; }
  const ms = el.querySelector('#msgs'); if (ms) ms.scrollTop = ms.scrollHeight;
}
function pageHTML(p, head) {
  if (p.name === 'onboard') {
    const o = S.onboard, ok = onboardOk(o);
    return `${head('프로필 만들기', 'close', 'x')}<div class="pbody">
      <p class="meta" style="margin:0">미팅에서 쓸 정보예요. <b style="color:var(--ink)">성별과 출생연도는 한 번 정하면 바꿀 수 없어요.</b> (PASS 본인인증이 붙으면 자동으로 확인돼요)</p>
      <label class="lbl">닉네임<input class="inp" id="ob-nick" maxlength="8" placeholder="최대 8자" value="${esc(o.nick)}"></label>
      <div class="lbl">성별<div class="seg two"><button data-obg="F" class="${o.gender === 'F' ? 'on' : ''}">여자</button><button data-obg="M" class="${o.gender === 'M' ? 'on' : ''}">남자</button></div></div>
      <label class="lbl">출생연도<input class="inp" id="ob-year" type="number" inputmode="numeric" placeholder="예: 1998" value="${esc(o.year)}"></label>
      <label class="lbl">한 줄 소개 (선택)<input class="inp" id="ob-intro" maxlength="40" placeholder="예) 주말엔 한강 러닝해요" value="${esc(o.intro)}"></label>
      <div><b style="font-size:14px">얼굴이 보이는 사진 <span style="color:var(--pk)">1장 이상 필수</span></b>
        <div class="pgrid" style="margin-top:8px">${o.photos.map((ph, i) => `<button data-obdel="${i}" aria-label="사진 ${i + 1} 빼기">${avIn({ photo: ph })}<i class="rep" style="background:#000a">${ic('x', 'style="width:12px;height:12px"')}</i></button>`).join('')}${o.photos.length < MAXPH ? `<button class="add" data-act="addphoto">${ic('plus')}<span>사진 추가</span></button>` : ''}</div></div>
      <label style="display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.5;cursor:pointer"><input type="checkbox" id="ob-agree" ${o.agree ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--pk);flex:none;margin-top:1px"><span>만 19세 이상이며 <a href="terms.html" target="_blank" rel="noopener" style="color:var(--pk);font-weight:700">이용약관</a>과 <a href="privacy.html" target="_blank" rel="noopener" style="color:var(--pk);font-weight:700">개인정보 처리방침</a>에 동의해요 (필수)</span></label>
      <p class="err" id="ob-err" style="margin:0">${esc(o.err || '')}</p></div>
      <div class="foot"><button class="cta" data-act="obsave" ${ok ? '' : 'disabled'}>${o.busy ? '저장 중…' : '시작하기'}</button></div>`;
  }
  if (p.name === 'create') {
    return `${head('방 만들기', 'close', 'x')}<div class="pbody">
      <div class="lbl">누가 들어올 수 있나요?<div class="seg two"><button data-open="1" class="${p.open ? 'on' : ''}">누구나 (공개방)</button><button data-open="0" class="${p.open ? '' : 'on'}">초대한 사람만</button></div></div>
      <label class="lbl">어디서 만나요?<input class="inp" id="f-place" maxlength="20" placeholder="역 이름이나 장소 (예: 홍대입구역)" value="${esc(p.place)}"></label>
      <div class="chips" style="padding:0;margin-top:-10px;flex-wrap:wrap">${PLACES.map((a) => `<button class="chip ${p.place === a ? 'on' : ''}" data-pl="${a}">${a}</button>`).join('')}</div>
      <div class="lbl">몇 대 몇?<span class="cap">남녀 각각 1~${MAXN}명. 1:1도, 3:2처럼 다르게도 돼요.</span>
        <div class="two"><div><span class="cap">남자</span>${stepper('m', p.m, 1, MAXN)}</div><div><span class="cap">여자</span>${stepper('w', p.w, 1, MAXN)}</div></div>
        <button class="tog" data-act="same"><span>남녀 인원 같게 맞추기</span><span class="sw ${p.same ? 'on' : ''}"></span></button></div>
      ${p.open ? `<div class="lbl">우리 팀은 이미 다 모였나요?<span class="cap">반쪽 방으로 올리면 목록에 "${S.me.gender === 'F' ? '여자' : '남자'}팀 완성 · 상대 구해요"로 보여요.</span>
        <div class="seg two"><button data-half="" class="${!p.half ? 'on' : ''}">아니요</button><button data-half="1" class="${p.half ? 'on' : ''}">${S.me.gender === 'F' ? '여자' : '남자'}팀 완성</button></div></div>` : ''}
      <div class="lbl">나이 (직접 입력)
        <div class="two"><label><span class="cap">최소</span><input class="inp" id="f-a1" type="number" inputmode="numeric" min="19" max="99" value="${p.a1}"></label><label><span class="cap">최대</span><input class="inp" id="f-a2" type="number" inputmode="numeric" min="19" max="99" value="${p.a2}"></label></div>
        <div class="chips" style="padding:0;flex-wrap:wrap">${AGE_PRESET.map(([l, a, b]) => `<button class="chip ${p.a1 === a && p.a2 === b ? 'on' : ''}" data-age="${a}-${b}">${l}</button>`).join('')}</div>
        <p class="err" id="ageerr" style="margin:0">${p.a2 < p.a1 ? '최대 나이가 최소 나이보다 작아요' : p.a1 < 19 ? '만 19세 이상만 만들 수 있어요' : ''}</p></div>
      <label class="lbl">한 줄 소개 (선택)<input class="inp" id="f-title" maxlength="30" placeholder="예) 금요일 술 한잔해요" value="${esc(p.title)}"></label>
      <label class="lbl">${p.open ? '친구 초대 비밀번호' : '방 비밀번호'} (숫자 4자리)<input class="inp" id="f-pw" inputmode="numeric" maxlength="4" placeholder="0000" value="${esc(p.pw)}" style="letter-spacing:8px;font-size:20px"></label>
      <div class="note">${ic(p.open ? 'map-pin' : 'lock')}<span id="preview">${previewTxt(p)}</span></div></div>
      <div class="foot"><button class="cta" data-act="docreate" ${createOk(p) ? '' : 'disabled'}>${p.busy ? '만드는 중…' : '방 만들기'}</button></div>`;
  }
  if (p.name === 'room') return roomHTML(p, head);
  if (p.name === 'rate') {
    const done = Object.values(p.r).filter((x) => x.v && (x.v !== 'bad' || x.why.length)).length;
    return `${head('오늘 만난 사람 평가')}<div class="pbody">
      <div class="note">${ic('scale')}<span><b style="color:var(--ink)">매너만 평가해요.</b> 마음에 들었는지는 하트로 따로 보내요. 평가는 익명이고, 모두 평가하거나 48시간이 지나면 한꺼번에 반영돼요. <button data-act="rules" style="color:var(--pk);font-weight:700;padding:0;font-size:13px">규칙 보기</button></span></div>
      ${p.others.map((o, i) => { const x = p.r[o.id]; return `<div class="rate"><div style="display:flex;align-items:center;gap:10px"><span class="av" style="background:${colorOf(o.id)}">${avIn(o)}</span><span style="flex:1"><b>${esc(o.nick)}</b>${badges(o)}<br>${tempB(o.temp)}</span>
          ${o.gender !== S.me.gender ? `<button class="hb ${x.heart ? 'on' : ''}" data-heart="${i}" aria-label="하트 보내기" aria-pressed="${!!x.heart}">${ic('heart')}</button>` : ''}</div>
        <div class="seg"><button data-rv="${i}:good" class="${x.v === 'good' ? 'on' : ''}">좋았어요</button><button data-rv="${i}:ok" class="${x.v === 'ok' ? 'on' : ''}">보통</button><button data-rv="${i}:bad" class="bad ${x.v === 'bad' ? 'on' : ''}">아쉬웠어요</button></div>
        ${x.v === 'bad' ? `<div><span class="cap">무엇이 아쉬웠나요? (필수 · 이유 없는 나쁜 평가는 받지 않아요)</span><div class="chips" style="padding:6px 0 0;flex-wrap:wrap">${REASONS.map((w) => `<button class="chip ${x.why.includes(w) ? 'on' : ''}" data-why="${i}:${w}">${w}</button>`).join('')}</div></div>` : ''}</div>`; }).join('')}</div>
      <div class="foot"><button class="cta" data-act="sendrate" ${done && !p.busy ? '' : 'disabled'}>평가 보내기 (${done}/${p.others.length})</button></div>`;
  }
  if (p.name === 'chat') {
    return `<header class="top" style="padding-left:6px"><button class="ib" data-act="close" aria-label="뒤로">${ic('chevron-left')}</button><h1 style="font-size:18px">${esc(p.c.nick)}</h1><button class="ib" data-prof="${p.c.partner}" aria-label="상대 프로필·신고">${ic('user-round')}</button></header><div class="msgs" id="msgs"><span class="sys">${esc(roomName(p.c))}에서 매칭됐어요 · 서로 존중하는 대화를 해 주세요</span>${(p.msgs || []).map((m) => `<div class="b ${m.sender === S.user.id ? 'me' : ''}">${esc(m.body)}</div>`).join('')}</div>
      <form class="foot" id="chatform" style="align-items:center"><input class="inp" id="chatin" placeholder="메시지 보내기" autocomplete="off" maxlength="500" style="border-radius:22px;height:44px"><button class="ib" aria-label="보내기" style="background:var(--pk);color:#fff;flex:none">${ic('send')}</button></form>`;
  }
  if (p.name === 'prof') {
    const x = p.x; if (!x) return `${head('')}<div class="pbody"><div class="empty">불러오는 중…</div></div>`;
    const ph = x.photos || [];
    return `${head('')}<div class="pbody">
      <div style="height:260px;border-radius:20px;background:${colorOf(x.id)};position:relative;display:grid;place-items:center;color:#fff;overflow:hidden">
        ${ph.length ? `<span style="position:absolute;inset:0">${avIn({ photo: ph[0], nick: x.nick })}</span>` : `<span style="font-size:96px;font-weight:900;opacity:.9">${esc(x.nick[0])}</span>
        <span style="position:absolute;left:12px;bottom:12px;display:flex;align-items:center;gap:6px;background:#0008;padding:6px 10px;border-radius:10px;font-size:12px">${ic('lock', 'style="width:14px;height:14px"')}사진은 같은 방에서 만나거나 매칭되면 열려요</span>`}</div>
      <div><p style="margin:0;font-size:24px;font-weight:900">${esc(x.nick)}${badges(x)}</p><span class="meta">${x.gender === 'F' ? '여자' : '남자'} · ${x.age}세</span>${x.intro ? `<p style="margin:8px 0 0">${esc(x.intro)}</p>` : ''}</div>
      <div class="two">
        <div class="tcard"><span class="cap">사랑의 온도</span><b style="font-size:24px;color:${tColor(x.temp)}">${Number(x.temp).toFixed(1)}°</b><div class="tbar"><i style="width:${Math.min(100, Math.max(4, (x.temp - 30) / 0.4))}%;background:${tColor(x.temp)}"></i></div></div>
        <div class="tcard"><span class="cap">받은 하트</span><b style="font-size:24px;color:var(--pk);display:flex;align-items:center;gap:4px">${ic('heart', 'style="width:20px;height:20px;fill:var(--pk)"')}${x.hearts}</b><span class="cap">미팅 ${x.meets}번 참여</span></div></div>
      <div class="note">${ic('message-circle-off')}<span>프로필에서는 바로 말을 걸 수 없어요. 같은 방에서 만나 서로 고르면 대화가 열려요.</span></div></div>
      ${x.id !== S.user.id ? `<div class="foot"><button class="cta ghost" data-act="report" style="flex:1">${ic('flag')}신고</button><button class="cta" data-act="close" style="flex:2">${ic('house')}방 보러 가기</button></div>` : ''}`;
  }
  return '';
}

/* ---------- 방 화면 (실시간) ---------- */
function roomHTML(p, head) {
  const v = p.v; if (!v) return `${head('')}<div class="pbody"><div class="empty">불러오는 중…</div></div>`;
  const r = v.room, me = v.me, acc = me?.status === 'accepted';
  const bar = (l, n, t) => `<div><div style="display:flex;justify-content:space-between;font-size:14px;font-weight:700;margin-bottom:6px"><span>${l}</span><span style="color:${n >= t ? 'var(--sub)' : 'var(--pk)'}">${n}/${t}명${n >= t ? ' · 마감' : ''}</span></div><div class="bar"><i style="width:${n / t * 100}%"></i></div></div>`;
  // 1) 아직 참가자가 아님 → 방 소개
  if (!acc) {
    const myG = S.me?.gender, myFull = myG && (myG === 'M' ? r.nm >= r.m : r.nw >= r.w);
    const ageOk = !S.me || (YEAR - S.me.birth_year >= r.a1 && YEAR - S.me.birth_year <= r.a2);
    const pending = me?.status === 'pending', rejected = me?.status === 'rejected';
    const blocked = r.status !== 'waiting' ? '이미 시작했거나 끝난 방이에요' : myFull ? `${myG === 'M' ? '남자' : '여자'} 자리는 마감됐어요` : !ageOk ? `${ageTxt(r.a1, r.a2)}만 참여할 수 있어요` : rejected ? '이번에는 함께하지 못하게 됐어요' : '';
    return `${head('')}<div class="pbody">
      <div class="thumb" style="width:100%;height:170px;border-radius:14px;font-size:56px;background:${colorOf(r.id)}">${r.m}:${r.w}</div>
      <div><p style="margin:0;font-size:24px;font-weight:900;line-height:1.3">${esc(roomName(r))}</p><span class="meta">${esc(r.title || '한 줄 소개 없음')} · ${ago(r.created_at)}</span></div>
      <div style="display:flex;gap:16px;font-size:15px;flex-wrap:wrap"><span style="display:flex;gap:6px;align-items:center">${ic('map-pin', 'style="width:18px;height:18px"')}${esc(r.place)}</span><span style="display:flex;gap:6px;align-items:center">${ic('cake', 'style="width:18px;height:18px"')}${ageTxt(r.a1, r.a2)}</span></div>
      ${r.half ? `<div class="note" style="background:var(--pks)">${ic('users')}<span style="color:var(--ink)"><b>${r.half === 'F' ? '여자' : '남자'}팀은 이미 다 모였어요.</b> ${r.half === 'F' ? '남자' : '여자'}만 신청할 수 있어요.</span></div>` : ''}
      ${bar('남자', r.nm, r.m)}${bar('여자', r.nw, r.w)}
      ${pending ? `<div class="note" style="align-items:center"><span class="beat" style="flex:none">${ic('user-check')}</span><span style="color:var(--ink)"><b>방장이 신청을 확인하고 있어요.</b><br><span class="meta">수락되면 이 화면이 대기실로 바뀌어요.</span></span></div>` : ''}
      <div class="note">${ic(r.is_open ? 'user-check' : 'eye-off')}<span>${r.is_open ? '모르는 사람은 참여 신청 → 방장 수락으로, 방장의 친구는 초대 비밀번호로 바로 들어와요. ' : ''}들어가면 이성 중 한 명을 몰래 골라요(패스도 가능). 서로 고른 경우에만 결과가 공개돼요.</span></div></div>
      <div class="foot">${pending ? `<button class="cta ghost" data-act="cancelapply" style="flex:1">신청 취소</button>` : blocked ? `<button class="cta" disabled>${esc(blocked)}</button>` :
        `${r.is_open ? `<button class="cta ghost" data-act="invitepw" style="flex:1">${ic('key-round')}초대 비번</button><button class="cta" data-act="apply" style="flex:1.6">참여 신청하기</button>` : `<button class="cta" data-act="invitepw">비밀번호 입력하고 참여하기</button>`}`}</div>`;
  }
  const members = v.members, my = S.user.id;
  const men = members.filter((x) => x.gender === 'M'), women = members.filter((x) => x.gender === 'F');
  const person = (x) => `<div style="display:flex;align-items:center;gap:10px;padding:8px 0"><span class="av" style="background:${colorOf(x.id)}">${avIn(x)}</span><span><b style="font-size:14px">${esc(x.nick)}</b>${badges(x)}<br><span class="meta" style="font-size:12px">${x.id === my ? '나' : x.age + '세'}${x.host ? ' · 방장' : ''}</span><br>${tempB(x.temp)}</span></div>`;
  const slot = (arr, n) => Array.from({ length: n }, (_, i) => arr[i] ? person(arr[i]) : `<div style="display:flex;align-items:center;gap:10px;padding:8px 0"><span class="av wait">${ic('user')}</span><span class="meta">기다리는 중</span></div>`).join('');
  const total = members.length, need = r.m + r.w;
  // 2) 대기실
  if (r.status === 'waiting') {
    const ready = men.length >= r.m && women.length >= r.w;
    const pw = ls.get('meet_pw_' + r.id, '');
    const reqs = (v.requests || []).map((q) => {
      const fits = (q.gender === 'M' ? r.m - men.length : r.w - women.length) >= 1;
      return `<div style="display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;background:var(--soft)"><button data-prof="${q.id}" class="av" style="background:${colorOf(q.id)};padding:0" aria-label="${esc(q.nick)} 프로필">${avIn(q)}</button>
        <span style="flex:1"><b style="font-size:14px">${esc(q.nick)}</b>${badges(q)} <span class="meta" style="font-size:12px">${q.gender === 'F' ? '여' : '남'} · ${q.age}세</span><br><span class="meta" style="font-size:12px">${esc(q.intro || '소개 없음')}</span> ${tempB(q.temp)}</span>
        <button class="ib" data-rej="${q.id}" aria-label="거절" style="background:var(--bg)">${ic('x')}</button><button class="ib" data-acc="${q.id}" aria-label="수락" ${fits ? '' : 'disabled'} style="background:${fits ? 'var(--pk)' : 'var(--line)'};color:#fff">${ic('check')}</button></div>`;
    }).join('');
    return `${head(esc(roomName(r)), 'leave')}<div class="pbody">
      <div style="display:flex;align-items:center;gap:12px;padding:14px;border-radius:14px;background:var(--ink);color:var(--bg)">
        <span style="flex:1"><span style="font-size:12px;opacity:.75">${r.is_open ? '공개방 · 친구는 코드+비번으로 바로 입장' : '비공개방 · 코드+비번으로 입장'}${pw ? ' · 비번 ' + esc(pw) : ''}</span><br><b style="font-size:28px;letter-spacing:6px">${esc(r.code)}</b></span>
        <button class="cta" data-act="copy" style="width:auto;padding:0 16px;height:44px;border-radius:22px;font-size:15px">${ic('send')}초대하기</button></div>
      ${r.is_host && r.is_open ? `<div style="display:flex;flex-direction:column;gap:8px"><b style="font-size:15px;display:flex;align-items:center;gap:6px">${ic('inbox', 'style="width:18px;height:18px"')}참여 신청 ${(v.requests || []).length}건</b>${reqs || '<p class="meta" style="margin:0">아직 신청이 없어요. 새 신청이 오면 바로 여기 나타나요.</p>'}</div>` : ''}
      <div><div style="display:flex;justify-content:space-between;font-size:14px;font-weight:700;margin-bottom:8px"><span>${ready ? '모두 모였어요!' : '사람들이 들어오고 있어요'}</span><span style="color:var(--pk)">${total}/${need}명</span></div><div class="bar"><i style="width:${total / need * 100}%"></i></div></div>
      <div class="two"><div><b style="font-size:14px">여자 ${women.length}/${r.w}</b>${slot(women, r.w)}</div><div><b style="font-size:14px">남자 ${men.length}/${r.m}</b>${slot(men, r.m)}</div></div></div>
      <div class="foot">${r.is_host ? `<button class="cta" data-act="start" ${ready ? '' : 'disabled'}>${ready ? '선택 시작하기' : '남녀 자리가 다 차면 시작할 수 있어요'}</button>` : `<button class="cta ghost" disabled>방장이 시작하면 선택 화면으로 바뀌어요</button>`}</div>`;
  }
  // 3) 선택
  if (r.status === 'picking') {
    if (v.my_pick) {
      return `${head(esc(roomName(r)), 'leave')}<div class="pbody" style="justify-content:center;align-items:center;text-align:center;gap:22px">
        <div class="beat">${ic('heart')}</div><p style="margin:0;font-size:22px;font-weight:900">다른 사람들이 고르는 중…</p>
        <div style="width:100%;max-width:280px"><div class="bar"><i style="width:${v.picked / total * 100}%"></i></div><p class="meta">${v.picked}/${total}명 선택 완료 · 모두 고르면 동시에 공개돼요</p></div>
        <p class="meta" style="margin:0">${r.round > 1 ? `${r.round}라운드 · ` : ''}내 선택은 끝까지 아무에게도 보이지 않아요</p></div>`;
    }
    const opp = S.me.gender === 'F' ? men : women, one = opp.length === 1;
    return `${head(r.round > 1 ? `${r.round}라운드` : '', 'leave')}<div class="pbody">
      <div><p style="margin:0;font-size:24px;font-weight:900;line-height:1.3">${one ? `${esc(opp[0].nick)}님과<br>더 이야기해 볼래요?` : `마음에 드는 ${S.me.gender === 'F' ? '남자' : '여자'} 1명을<br>골라주세요`}</p><span class="meta" style="display:flex;gap:6px;align-items:center;margin-top:6px">${ic('lock', 'style="width:15px;height:15px"')}내 선택은 아무에게도 보이지 않아요 · ${v.picked}/${total}명 완료</span></div>
      ${opp.map((o) => `<button class="pick ${p.sel === o.id ? 'on' : ''}" data-sel="${o.id}"><span class="av" style="background:${colorOf(o.id)};width:52px;height:52px;font-size:20px">${avIn(o)}</span><span style="flex:1"><b>${one ? '네, 좋아요' : esc(o.nick)}</b>${badges(o)}<br><span class="meta">${one ? esc(o.nick) + ' · ' : ''}${o.age}세${o.intro ? ' · ' + esc(o.intro) : ''}</span><br>${tempB(o.temp)}</span><span class="ck">${ic('check')}</span></button>`).join('')}
      <button class="pick ${p.sel === 'pass' ? 'on' : ''}" data-sel="pass"><span class="av" style="background:var(--soft);color:var(--sub);width:52px;height:52px">${ic('x')}</span><span style="flex:1"><b>${one ? '다음에요' : '이번엔 패스'}</b><br><span class="meta">아무도 고르지 않아요</span></span><span class="ck">${ic('check')}</span></button></div>
      <div class="foot"><button class="cta" data-act="submitpick" ${p.sel && !p.busy ? '' : 'disabled'}>${ic('heart')}선택 완료</button></div>`;
  }
  // 4) 결과
  const mine = (v.matches || []).find((m) => m.a === my || m.b === my);
  const partner = mine && members.find((x) => x.id === (mine.a === my ? mine.b : mine.a));
  return `${head('매칭 결과', 'leave', 'x')}<div class="pbody">
    ${mine ? `<div style="background:var(--pk);color:#fff;border-radius:18px;padding:26px 18px;text-align:center;display:flex;flex-direction:column;gap:14px;align-items:center">
      <b>서로를 선택했어요!</b><div class="hearts"><span class="av lg" style="background:#fff;color:var(--pk)">${avIn({ photo: S.me.photos[0], nick: S.me.nick })}</span><span style="color:#fff">${ic('heart', 'style="width:34px;height:34px;fill:#fff"')}</span><span class="av lg" style="background:${colorOf(partner?.id)}">${avIn(partner || {})}</span></div>
      <b style="font-size:22px">${esc(S.me.nick)} & ${esc(partner?.nick || '')}</b></div>`
    : `<div style="background:var(--soft);border-radius:18px;padding:24px 18px"><b style="font-size:20px">${v.my_pick && !v.my_pick.target ? '이번 라운드는 패스했어요' : '이번엔 엇갈렸어요'}</b><p class="meta" style="margin:6px 0 0">내가 누구를 골랐는지는 아무도 몰라요.${r.is_host ? ' 2라운드를 열 수 있어요.' : ' 방장이 2라운드를 열면 다시 고를 수 있어요.'}</p></div>`}
    <div><b>${r.round > 1 ? `${r.round}라운드 ` : ''}이 방의 커플 ${v.matches.length}쌍</b>${v.matches.map((c) => { const A = members.find((x) => x.id === c.a) || { id: c.a, nick: c.a_nick }, B = members.find((x) => x.id === c.b) || { id: c.b, nick: c.b_nick }; return `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)"><span class="av" style="background:${colorOf(A.id)}">${avIn(A)}</span><span class="av" style="background:${colorOf(B.id)};margin-left:-18px;border:2px solid var(--bg)">${avIn(B)}</span><span style="flex:1;font-weight:500">${esc(A.nick)} & ${esc(B.nick)}</span><span style="color:var(--pk)">${ic('heart')}</span></div>`; }).join('') || '<p class="meta">이번 라운드엔 커플이 없어요.</p>'}</div>
    ${v.rated ? `<div class="note">${ic('check')}<span>평가를 보냈어요. 모두 평가하거나 48시간이 지나면 한꺼번에 반영돼요.</span></div>` : `<button class="row" data-act="rate" style="border:1px solid var(--line);border-radius:14px;align-items:center"><span class="av" style="background:var(--pks);color:var(--pk)">${ic('thermometer')}</span><span style="flex:1"><b>오늘 만난 사람 평가하기</b><br><span class="meta">매너 온도와 하트를 남겨 주세요 · 익명</span></span>${ic('chevron-right')}</button>`}</div>
    <div class="foot">${r.is_host && r.status === 'revealed' ? `<button class="cta ghost" data-act="start" style="flex:1">${ic('rotate-ccw')}2라운드</button>` : ''}${mine ? `<button class="cta" data-act="openchat" data-match="${mine.id}" style="flex:1.4">${ic('message-circle')}대화 시작</button>` : `<button class="cta ${r.is_host ? '' : 'ghost'}" data-act="leave" style="flex:1.4">홈으로</button>`}</div>`;
}
async function openRoom(id) {
  stopRoom();
  const lr = S.rooms.find((r) => r.id === id);
  openPage({ name: 'room', id, v: null, sel: null, code: lr?.code || ls.get('meet_code_' + id, null) });
  await refreshRoom();
  if (!S.page || S.page.id !== id) return;
  S.chan = sb.channel('meet-room-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meet_members', filter: `room_id=eq.${id}` }, () => refreshRoom())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meet_rooms', filter: `id=eq.${id}` }, () => refreshRoom())
    .subscribe();
  S.poll = setInterval(() => { if (S.page?.name === 'room' && S.page.v?.room?.status === 'picking') refreshRoom(); }, 3000);
}
function stopRoom() { if (S.chan) { sb.removeChannel(S.chan); S.chan = null; } clearInterval(S.poll); S.poll = null; }
async function refreshRoom() {
  const p = S.page; if (!p || p.name !== 'room') return;
  try {
    const v = await rpc('meet_room_view', { p_room: p.id });
    if (S.page !== p) return;
    const prev = p.v?.room?.status;
    p.v = v; if (prev && prev !== v.room.status) { p.sel = null; p.busy = false; if (v.room.status === 'revealed') toast('결과가 공개됐어요!'); if (v.room.status === 'picking') toast(v.room.round > 1 ? `${v.room.round}라운드 선택을 시작해요` : '선택을 시작해요'); }
    drawPage();
  } catch (e) { toast(errMsg(e)); closePage(); }
}

/* ---------- 채팅 (실시간) ---------- */
async function openChat(matchId) {
  stopRoom();
  let c = (S.chats || []).find((x) => x.id === matchId);
  if (!c) { S.chats = (await guard(() => rpc('meet_my_chats'))) || []; c = S.chats.find((x) => x.id === matchId); }
  if (!c) return toast('대화를 찾을 수 없어요');
  const { data } = await sb.from('meet_messages').select('*').eq('match_id', matchId).order('id').limit(300);
  openPage({ name: 'chat', c, msgs: data || [] });
  const markRead = () => { const p = S.page; if (p?.name === 'chat' && p.msgs.length) { ls.set(readKey(matchId), p.msgs[p.msgs.length - 1].id); } };
  markRead(); loadInbox();
  S.chan = sb.channel('meet-chat-' + matchId)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'meet_messages', filter: `match_id=eq.${matchId}` }, (pl) => {
      const p = S.page; if (!p || p.name !== 'chat' || p.c.id !== matchId) return;
      if (!p.msgs.some((m) => m.id === pl.new.id)) { p.msgs.push(pl.new); ls.set(readKey(matchId), pl.new.id); drawPage(); $('#chatin')?.focus(); }
    }).subscribe();
}

/* ---------- 바텀시트 ---------- */
function openSheet(s) { S.sheet = s; drawSheet(); }
function closeSheet() { S.sheet = null; document.querySelectorAll('.dim,.sheet').forEach((e) => e.remove()); }
function drawSheet() {
  if (!S.sheet) { closeSheet(); return; }
  const s = S.sheet;
  let dim = document.querySelector('.dim'), el = document.querySelector('.sheet');
  const fresh = !el;
  if (fresh) { dim = document.createElement('div'); dim.className = 'dim'; dim.dataset.act = 'closesheet'; el = document.createElement('div'); el.className = 'sheet'; el.setAttribute('role', 'dialog'); }
  el.innerHTML = sheetHTML(s);
  if (fresh) $('#app').append(dim, el);
  icons();
  if (fresh) el.querySelector('input')?.focus({ preventScroll: true });
}
function sheetHTML(s) {
  if (s.name === 'login') return `<div class="grab"></div><span class="brand" style="font-size:30px">나어때?</span><h2>3초 만에 시작해요</h2>
    <p class="meta" style="margin:-8px 0 0">방 구경은 로그인 없이 할 수 있어요. 참여·방 만들기·채팅·랭킹은 로그인 후에 할 수 있어요.</p>
    <button class="cta kakao" data-act="dologin">${ic('message-circle')}카카오로 시작하기</button>
    <span class="cap" style="text-align:center">카카오에서 받은 이름·이메일은 상대에게 보이지 않아요.</span>`;
  if (s.name === 'needphoto') return `<div class="grab"></div><h2>얼굴이 보이는 사진 1장이 꼭 필요해요</h2>
    <p class="meta" style="margin:-8px 0 0">미팅은 실제로 만나는 자리라, 서로 알아볼 수 있는 사진이 있어야 해요. 사진은 공개 범위 설정에 따라 보여요.</p>
    <button class="cta" data-act="addphoto">${ic('image-plus')}사진 추가하기</button>`;
  if (s.name === 'blocked') return `<div class="grab"></div><h2>지금은 참여할 수 없어요</h2>
    <p class="meta" style="margin:-8px 0 0">"사진·나이·성별이 달라요" 신고가 여러 건 접수됐어요. 본인 확인이 끝날 때까지 미팅 참여가 멈춰요. 고객센터로 문의해 주세요.</p>
    <button class="cta ghost" data-act="closesheet">확인</button>`;
  if (s.name === 'apply') return `<div class="grab"></div><h2>참여 신청</h2>
    <p class="meta" style="margin:-8px 0 0">${esc(roomName(s.room))} · ${ageTxt(s.room.a1, s.room.a2)}<br>방장은 닉네임·나이·온도·소개를 보고 수락해요.${S.me.photo_scope === 'room' ? ' 사진도 보여요.' : ''}</p>
    <label class="lbl">방장에게 한 줄 소개<input class="inp" id="ap-intro" maxlength="40" placeholder="예) 친구 둘이랑 같이 갈게요" value="${esc(s.intro || S.me.intro || '')}"></label>
    <span class="cap">친구와 함께 가려면 방장이 수락한 뒤 방 코드를 친구에게 보내 친구도 신청하게 해 주세요.</span>
    <button class="cta" data-act="doapply" ${s.busy ? 'disabled' : ''}>참여 신청</button>`;
  if (s.name === 'pw' || s.name === 'code') {
    const step = s.name === 'code' && s.code.length < 4 ? 'code' : 'pw';
    const val = step === 'code' ? s.code : s.pw;
    return `<div class="grab"></div><h2>${step === 'code' ? '방 코드 4자리' : '비밀번호 4자리'}</h2>
      <p class="meta" style="margin:-8px 0 0">${step === 'code' ? '방장에게 받은 코드를 입력하세요' : esc(s.title || '방장에게 받은 비번을 입력하세요')}</p>
      <div class="pin">${[0, 1, 2, 3].map((i) => `<span class="${i === val.length ? 'f' : ''}">${val[i] ? (step === 'pw' ? '●' : esc(val[i])) : ''}</span>`).join('')}</div><p class="err">${esc(s.err || '')}</p>
      ${step === 'code' ? `<input class="inp" id="codein" maxlength="4" placeholder="예) K7Q2" style="text-transform:uppercase;text-align:center;font-size:20px;letter-spacing:6px" value="${esc(s.code)}" autocomplete="off">`
      : `<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => k === '' ? '<span></span>' : `<button data-key="${k}" aria-label="${k === '⌫' ? '지우기' : k}">${k === '⌫' ? ic('delete') : k}</button>`).join('')}</div>`}`;
  }
  if (s.name === 'editme') return `<div class="grab"></div><h2>닉네임·소개 바꾸기</h2>
    <label class="lbl">닉네임<input class="inp" id="ed-nick" maxlength="8" value="${esc(S.me.nick)}"></label>
    <label class="lbl">한 줄 소개<input class="inp" id="ed-intro" maxlength="40" value="${esc(S.me.intro)}"></label>
    <span class="cap">성별(${S.me.gender === 'F' ? '여자' : '남자'})과 출생연도(${S.me.birth_year})는 바꿀 수 없어요.</span>
    <button class="cta" data-act="saveme">저장하기</button>`;
  if (s.name === 'rules') return `<div class="grab"></div><h2>공정한 온도 규칙</h2>
    <ol class="rules" style="margin:0;padding-left:20px">
      <li><b>매너와 호감을 따로 받아요.</b> 온도는 약속·예의 같은 매너만, 끌림은 하트로 따로 남겨요.</li>
      <li><b>나쁜 평가는 이유가 꼭 있어야 해요.</b> 지각·무례·불쾌한 연락·노쇼·사진과 다름 중에서 골라야 해요.</li>
      <li><b>엇갈린 선택은 절반만 반영돼요.</b> 나를 골랐는데 내가 고르지 않은 사람이 준 평가는 50%만 반영돼요.</li>
      <li><b>혼자만 준 나쁜 평가는 보류돼요.</b> 같은 이유로 2명 이상이 평가해야 반영돼요.</li>
      <li><b>한 번에 최대 ±0.6°까지만 움직여요.</b></li>
      <li><b>익명이고 늦게 반영돼요.</b> 모두 평가하거나 48시간이 지나면 한꺼번에 반영돼서, 누가 줬는지 알 수 없어요.</li>
      <li><b>평가하는 사람도 평가돼요.</b> 늘 남들과 반대로 나쁘게 주는 사람의 평가는 절반만 반영돼요.</li>
      <li><b>사진·나이·성별이 다르다는 신고</b>가 2명 이상이면 참여가 멈추고 본인 확인을 받아야 해요.</li>
      <li><b>새 기기나 오랜만의 로그인</b>은 카카오 재로그인과 가입 정보 확인을 다시 받아요.</li>
      <li><b>하트는 직접 만난 사람에게만</b>, 한 미팅에 한 번만 보낼 수 있어요.</li></ol>
    <button class="cta" data-act="closesheet">확인</button>`;
  if (s.name === 'place') return `<div class="grab"></div><h2>어디 방을 볼까요?</h2><div class="placelist">${['전체 지역', ...PLACES, ...[...new Set(S.rooms.map((r) => r.place))].filter((x) => !PLACES.includes(x))].map((pl) => `<button data-place="${esc(pl)}" class="${S.place === pl ? 'on' : ''}">${ic(pl === '전체 지역' ? 'globe' : 'map-pin', 'style="width:20px;height:20px"')}${esc(pl)}<span style="flex:1"></span><span class="meta">${pl === '전체 지역' ? S.rooms.length : S.rooms.filter((r) => r.place === pl).length}개</span></button>`).join('')}</div>`;
  if (s.name === 'info') return `<div class="grab"></div><h2>${esc(s.title)}</h2><p class="meta" style="margin:-8px 0 0;line-height:1.6">${s.body}</p><button class="cta ghost" data-act="closesheet">확인</button>`;
  return '';
}

/* ---------- 재확인 (당근식) ---------- */
const REASON_TITLE = { device: '새로운 로그인 환경이 감지되어\n본인 확인이 필요해요', idle: '오랜만에 오셨네요\n본인 확인을 다시 해 주세요' };
function openReauth(why) {
  S.reauthWhy = why;
  const fresh = ss.get('meet_reauth');
  let el = document.querySelector('.ra'); if (!el) { el = document.createElement('section'); el.className = 'ra'; el.setAttribute('role', 'dialog'); $('#app').append(el); }
  const step = fresh ? 'form' : 'login';
  el.innerHTML = `<header class="top" style="padding-left:6px"><span style="width:44px"></span></header><div class="rb">
    <h1>${REASON_TITLE[why] || REASON_TITLE.device}</h1>
    ${step === 'login' ? `<p class="meta" style="margin:-8px 0 0">계정이 다른 사람에게 넘어가지 않게, 카카오로 한 번 더 로그인해 주세요.</p>
      <button class="go" data-ra="relogin" style="background:#FEE500;color:#191600">카카오로 다시 로그인</button>
      <button class="help" data-ra="logout">다른 계정으로 로그인할게요</button>`
    : `<div class="fl"><span>성별</span><div class="seg two"><button data-rag="F" class="${S.raG === 'F' ? 'on' : ''}">여자</button><button data-rag="M" class="${S.raG === 'M' ? 'on' : ''}">남자</button></div></div>
      <label>출생연도<input class="in" id="ra-year" inputmode="numeric" maxlength="4" placeholder="가입할 때 입력한 출생연도" value="${esc(S.raY || '')}"></label>
      <p class="er" id="ra-er">${esc(S.raErr || '')}</p>
      <button class="go" data-ra="confirm" ${S.raG && /^\d{4}$/.test(S.raY || '') ? '' : 'disabled'}>확인</button>
      <button class="help" data-ra="help">본인 확인에 어려움이 있나요?</button>`}</div>`;
  icons();
}
function closeReauth() { document.querySelector('.ra')?.remove(); S.reauthWhy = null; ss.set('meet_reauth', null); S.raErr = ''; S.raG = ''; S.raY = ''; }

/* ---------- 이벤트 ---------- */
function startOnboard() { S.onboard = { nick: (S.user?.user_metadata?.name || S.user?.user_metadata?.nickname || '').slice(0, 8), gender: '', year: '', intro: '', photos: [], err: '', agree: false }; openPage({ name: 'onboard' }); }
const onboardOk = (o) => o.nick.trim() && o.gender && /^\d{4}$/.test(o.year) && YEAR - +o.year >= 19 && YEAR - +o.year <= 90 && o.photos.length > 0 && o.agree && !o.busy;
function refreshCreate() {
  const p = S.page, b = document.querySelector('[data-act=docreate]'); if (b) b.disabled = !createOk(p);
  const e = $('#ageerr'); if (e) e.textContent = p.a2 < p.a1 ? '최대 나이가 최소 나이보다 작아요' : p.a1 < 19 ? '만 19세 이상만 만들 수 있어요' : '';
  const pv = $('#preview'); if (pv) pv.innerHTML = previewTxt(p);
}
function updatePin() {
  const s = S.sheet, spans = document.querySelectorAll('.sheet .pin span');
  spans.forEach((sp, i) => { sp.textContent = s.pw[i] ? '●' : ''; sp.classList.toggle('f', i === s.pw.length); });
  const er = document.querySelector('.sheet .err'); if (er) er.textContent = s.err || '';
}
async function keyIn(k) {
  const s = S.sheet; if (!s || s.busy) return;
  if (k === '⌫') { s.pw = s.pw.slice(0, -1); s.err = ''; return updatePin(); }
  if (s.pw.length >= 4) return; s.pw += k; s.err = ''; updatePin();
  if (s.pw.length === 4) {
    s.busy = true;
    try {
      const id = await rpc('meet_join_invite', { p_code: s.code, p_pw: s.pw });
      ls.set('meet_pw_' + id, s.pw);
      closeSheet(); toast('입장했어요!'); openRoom(id);
    } catch (e) { s.busy = false; s.pw = ''; s.err = errMsg(e); updatePin(); }
  }
}
async function onAct(a, t, p) {
  if (a === 'close') return closePage();
  if (a === 'leave') { const r = p?.v?.room; if (r && r.status === 'waiting' && p.v.me?.status === 'accepted') { if (r.is_host) { if (!confirmLeave(t)) return; } await guard(() => rpc('meet_leave', { p_room: r.id })); } loadRooms(); return closePage(); }
  if (a === 'closesheet') return closeSheet();
  if (a === 'login' || a === 'dologin') return login();
  if (a === 'logout') { await sb.auth.signOut(); S.user = null; S.me = null; closeReauth(); S.tab = 'home'; toast('로그아웃했어요'); return renderView(); }
  if (a === 'refresh') { await loadRooms(); return renderView(); }
  if (a === 'placesheet') return openSheet({ name: 'place' });
  if (a === 'rules') return openSheet({ name: 'rules' });
  if (a === 'passinfo') return openSheet({ name: 'info', title: '본인 인증 (PASS)', body: 'PASS 본인인증은 사업자 계약 후 붙일 예정이에요. 지금은 가입할 때 입력한 성별·출생연도를 잠가 두고, 방 입장 때 나이 범위와 성별 자리를 이 정보로 확인해요. 인증이 붙으면 프로필에 초록 "인증" 배지가 생겨요.' });
  if (a === 'faceinfo') return openSheet({ name: 'info', title: '얼굴 인증', body: '셀카와 프로필 사진을 비교하는 얼굴 인증은 준비 중이에요. 그전까지는 만난 사람들의 "사진·나이·성별이 달라요" 신고로 걸러내요.' });
  if (a === 'onboard') return startOnboard();
  if (a === 'create') return ready(() => openPage({ name: 'create', open: true, half: '', place: S.place === '전체 지역' ? '' : S.place, m: 2, w: 2, same: true, a1: 24, a2: 29, title: '', pw: '' }));
  if (a === 'same') { p.same = !p.same; if (p.same) p.w = p.m; return drawPage(); }
  if (a === 'code') return ready(() => openSheet({ name: 'code', code: '', pw: '' }));
  if (a === 'addphoto') { if (!S.user) return needLogin(); return picker.click(); }
  if (a === 'editme') return openSheet({ name: 'editme' });
  if (a === 'saveme') {
    const nick = $('#ed-nick').value.trim(), intro = $('#ed-intro').value.trim();
    if (!nick) return toast('닉네임을 넣어 주세요');
    const { data, error } = await sb.from('meet_profiles').update({ nick, intro }).eq('id', S.user.id).select().single();
    if (error) return toast(errMsg(error)); S.me = data; closeSheet(); toast('저장했어요'); return renderView();
  }
  if (a === 'obsave') {
    const o = S.onboard; if (!onboardOk(o)) return; o.busy = true; drawPage();
    const { data, error } = await sb.from('meet_profiles').insert({ id: S.user.id, nick: o.nick.trim(), gender: o.gender, birth_year: +o.year, intro: o.intro.trim(), photos: o.photos }).select().single();
    if (error) { o.busy = false; o.err = errMsg(error); return drawPage(); }
    S.me = data; S.onboard = null; S.page = null; document.querySelector('.page')?.remove(); loadInbox();
    await rpc('meet_check_device', { p_device: deviceId }).catch(() => {});
    toast('프로필을 만들었어요'); renderView();
    if (S.after) { const f = S.after; S.after = null; f(); }
    return;
  }
  if (a === 'docreate') {
    if (!createOk(p)) return; p.busy = true; drawPage();
    try {
      const res = await rpc('meet_create_room', { p_open: p.open, p_half: p.open && p.half ? S.me.gender : null, p_title: p.title.trim(), p_place: p.place.trim(), p_m: p.m, p_w: p.w, p_a1: p.a1, p_a2: p.a2, p_pw: p.pw });
      ls.set('meet_pw_' + res.id, p.pw); ls.set('meet_place', S.place);
      toast(`방을 만들었어요 · 코드 ${res.code}`); loadRooms(); openRoom(res.id);
    } catch (e) { p.busy = false; toast(errMsg(e)); drawPage(); }
    return;
  }
  if (a === 'apply') return ready(() => openSheet({ name: 'apply', room: p.v.room }));
  if (a === 'doapply') {
    const s = S.sheet; s.busy = true; drawSheet();
    try { await rpc('meet_apply', { p_room: s.room.id, p_intro: $('#ap-intro').value }); closeSheet(); toast('참여 신청을 보냈어요'); refreshRoom(); loadRooms(); }
    catch (e) { s.busy = false; drawSheet(); toast(errMsg(e)); }
    return;
  }
  if (a === 'cancelapply') { await guard(() => rpc('meet_cancel', { p_room: p.id })); toast('신청을 취소했어요'); loadRooms(); return refreshRoom(); }
  if (a === 'invitepw') return ready(() => openSheet({ name: 'pw', code: p.v.room.code || p.code, pw: '', title: roomName(p.v.room) + ' · 방장에게 받은 비밀번호' }));
  if (a === 'copy') {
    const r = p.v.room, pw = ls.get('meet_pw_' + r.id, '');
    const link = `${location.origin}${location.pathname}?c=${r.code}`;
    const txt = `[나어때?] ${roomName(r)} (${ageTxt(r.a1, r.a2)})\n방 코드 ${r.code}${pw ? ' / 비번 ' + pw : ''}\n${link}`;
    try { await navigator.clipboard.writeText(txt); toast('초대 문구를 복사했어요. 단톡방에 붙여 넣어 주세요'); } catch (e) { toast(`코드 ${r.code}${pw ? ' · 비번 ' + pw : ''}`); }
    return;
  }
  if (a === 'start') { await guard(async () => { await rpc('meet_start', { p_room: p.id }); await refreshRoom(); }); return; }
  if (a === 'submitpick') {
    if (!p.sel || p.busy) return; p.busy = true; drawPage();
    try { await rpc('meet_pick', { p_room: p.id, p_target: p.sel === 'pass' ? null : p.sel }); await refreshRoom(); }
    catch (e) { p.busy = false; toast(errMsg(e)); drawPage(); }
    return;
  }
  if (a === 'rate') {
    const others = p.v.members.filter((x) => x.id !== S.user.id);
    return openPage({ name: 'rate', back: p.id, others, r: Object.fromEntries(others.map((o) => [o.id, { v: '', why: [], heart: false }])) });
  }
  if (a === 'sendrate') {
    p.busy = true; drawPage();
    const items = p.others.map((o) => ({ target: o.id, value: p.r[o.id].v, reasons: p.r[o.id].why, heart: p.r[o.id].heart })).filter((x) => x.value && (x.value !== 'bad' || x.reasons.length));
    try { await rpc('meet_rate', { p_room: p.back, p_items: items }); toast('평가를 보냈어요. 익명으로 한꺼번에 반영돼요'); await loadMe(); openRoom(p.back); }
    catch (e) { p.busy = false; toast(errMsg(e)); drawPage(); }
    return;
  }
  if (a === 'openchat') return openChat(t.dataset.match);
  if (a === 'report') {
    const reason = '프로필에서 신고';
    await guard(() => rpc('meet_report', { p_target: p.x.id, p_reason: reason }));
    return toast('신고가 접수됐어요. 운영팀이 확인해요');
  }
}
function confirmLeave(t) {
  if (t.dataset.sure) return true;
  t.dataset.sure = '1'; toast('방장이 나가면 방이 닫혀요. 한 번 더 누르면 나가요'); setTimeout(() => { delete t.dataset.sure; }, 3000);
  return false;
}
document.addEventListener('click', async (e) => {
  const ra = e.target.closest('[data-ra],[data-rag]');
  if (ra && !ra.disabled) {
    if (ra.dataset.rag) { S.raG = ra.dataset.rag; return openReauth(S.reauthWhy); }
    const a = ra.dataset.ra;
    if (a === 'relogin') return relogin();
    if (a === 'logout') { await sb.auth.signOut(); closeReauth(); S.user = null; S.me = null; renderView(); return login(); }
    if (a === 'help') return toast('고객센터: 앱 하단 "나의 정보"에서 문의해 주세요');
    if (a === 'confirm') {
      try { await rpc('meet_confirm_device', { p_device: deviceId, p_birth_year: +S.raY, p_gender: S.raG }); closeReauth(); toast('본인 확인이 끝났어요'); renderView(); }
      catch (err) { S.raErr = errMsg(err); if (/다시 로그인/.test(S.raErr)) ss.set('meet_reauth', null); openReauth(S.reauthWhy); }
    }
    return;
  }
  const t = e.target.closest('[data-tab],[data-filter],[data-room],[data-myroom],[data-act],[data-step],[data-pl],[data-age],[data-key],[data-sel],[data-chat],[data-place],[data-open],[data-half],[data-acc],[data-rej],[data-view],[data-scope],[data-rg],[data-rp],[data-rv],[data-why],[data-heart],[data-prof],[data-obg],[data-obdel]');
  if (!t || t.disabled) return;
  const d = t.dataset, p = S.page;
  if (d.tab) { S.tab = d.tab; return closePage(); }
  if (d.filter) { S.filter = d.filter; return renderView(); }
  if (d.place) { S.place = d.place; ls.set('meet_place', d.place); closeSheet(); return renderView(); }
  if (d.room) { if (!S.user) return needLogin(); return openRoom(d.room); }
  if (d.myroom) return openRoom(d.myroom);
  if (d.chat) return openChat(d.chat);
  if (d.step) { const [k, dv] = d.step.split(':'); p[k] = Math.min(MAXN, Math.max(1, p[k] + +dv)); if (p.same) { p.m = p.w = p[k]; } return drawPage(); }
  if (d.pl) { p.place = d.pl; return drawPage(); }
  if (d.age) { const [a1, a2] = d.age.split('-').map(Number); p.a1 = a1; p.a2 = a2; return drawPage(); }
  if (d.open !== undefined) { p.open = d.open === '1'; if (!p.open) p.half = ''; return drawPage(); }
  if (d.half !== undefined) { p.half = d.half; return drawPage(); }
  if (d.sel !== undefined) { p.sel = d.sel; return drawPage(); }
  if (d.key !== undefined) return keyIn(d.key);
  if (d.acc || d.rej) { const uid = d.acc || d.rej; await guard(async () => { await rpc('meet_decide', { p_room: p.id, p_user: uid, p_accept: !!d.acc }); toast(d.acc ? '수락했어요' : '거절했어요. 상대에게는 정중하게 안내돼요'); await refreshRoom(); }); return; }
  if (d.view !== undefined) return openViewer(+d.view);
  if (d.scope) { const { data, error } = await sb.from('meet_profiles').update({ photo_scope: d.scope }).eq('id', S.user.id).select().single(); if (error) return toast(errMsg(error)); S.me = data; return renderView(); }
  if (d.rg) { S.rankG = d.rg; return renderView(); }
  if (d.rp) { S.rankP = d.rp; return renderView(); }
  if (d.rv) { const [i, v] = d.rv.split(':'); const x = p.r[p.others[+i].id]; x.v = v; if (v !== 'bad') x.why = []; return drawPage(); }
  if (d.why) { const k = d.why.indexOf(':'), i = +d.why.slice(0, k), w = d.why.slice(k + 1); const x = p.r[p.others[i].id]; x.why = x.why.includes(w) ? x.why.filter((y) => y !== w) : [...x.why, w]; return drawPage(); }
  if (d.heart) { const x = p.r[p.others[+d.heart].id]; x.heart = !x.heart; return drawPage(); }
  if (d.prof) { if (!S.user) return needLogin(); if (d.prof === S.user.id && !p) { S.tab = 'me'; return renderView(); } openPage({ name: 'prof', x: null, back: p }); const x = await guard(() => rpc('meet_profile_card', { p_user: d.prof })); if (S.page?.name === 'prof') { S.page.x = x; drawPage(); } return; }
  if (d.obg) { S.onboard.gender = d.obg; return drawPage(); }
  if (d.obdel !== undefined) { const ph = S.onboard.photos.splice(+d.obdel, 1)[0]; sb.storage.from(BUCKET).remove([ph]); return drawPage(); }
  if (d.act) return onAct(d.act, t, p);
});
document.addEventListener('input', (e) => {
  const p = S.page, id = e.target.id, v = e.target.value;
  if (id === 'ob-nick') S.onboard.nick = v; if (id === 'ob-intro') S.onboard.intro = v; if (id === 'ob-agree') S.onboard.agree = e.target.checked;
  if (id === 'ob-year') { S.onboard.year = v.replace(/\D/g, '').slice(0, 4); }
  if (id.startsWith('ob-')) { const b = document.querySelector('[data-act=obsave]'); if (b) b.disabled = !onboardOk(S.onboard); const er = $('#ob-err'); const y = +S.onboard.year; if (er) er.textContent = /^\d{4}$/.test(S.onboard.year) && YEAR - y < 19 ? '만 19세 이상만 이용할 수 있어요' : ''; return; }
  if (id === 'f-place') { p.place = v; refreshCreate(); document.querySelectorAll('[data-pl]').forEach((b) => b.classList.toggle('on', b.dataset.pl === v)); }
  if (id === 'f-title') { p.title = v; refreshCreate(); }
  if (id === 'f-a1' || id === 'f-a2') { p[id === 'f-a1' ? 'a1' : 'a2'] = +v || 0; refreshCreate(); document.querySelectorAll('[data-age]').forEach((b) => b.classList.toggle('on', b.dataset.age === `${p.a1}-${p.a2}`)); }
  if (id === 'f-pw') { e.target.value = v.replace(/\D/g, '').slice(0, 4); p.pw = e.target.value; refreshCreate(); }
  if (id === 'ra-year') { e.target.value = v.replace(/\D/g, '').slice(0, 4); S.raY = e.target.value; const b = document.querySelector('[data-ra=confirm]'); if (b) b.disabled = !(S.raG && /^\d{4}$/.test(S.raY)); }
  if (id === 'codein') {
    const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); e.target.value = c; S.sheet.code = c;
    if (c.length === 4) codeEntered(c);
  }
});
async function codeEntered(c) {
  const s = S.sheet;
  try {
    const r = await rpc('meet_room_by_code', { p_code: c });
    if (r.member || r.is_open) { closeSheet(); if (r.is_open && !r.member) ls.set('meet_code_' + r.id, c); return openRoom(r.id); }
    s.err = ''; s.title = `${r.place} ${r.m}:${r.w} · ${ageTxt(r.a1, r.a2)}`; drawSheet();
  } catch (e) { s.err = errMsg(e); s.code = ''; drawSheet(); }
}
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'chatform') return; e.preventDefault();
  const inp = $('#chatin'), t = inp.value.trim(); if (!t) return;
  inp.value = '';
  const p = S.page;
  const { data, error } = await sb.from('meet_messages').insert({ match_id: p.c.id, body: t }).select().single();
  if (error) { toast(errMsg(error)); inp.value = t; return; }
  if (!p.msgs.some((m) => m.id === data.id)) { p.msgs.push(data); drawPage(); }
  $('#chatin')?.focus();
});
document.addEventListener('keydown', (e) => {
  const v = document.querySelector('.viewer');
  if (v) { if (e.key === 'ArrowLeft') v.go(v.cur() - 1); else if (e.key === 'ArrowRight') v.go(v.cur() + 1); else if (e.key === 'Escape') { v.remove(); } return; }
  if (e.key === 'Escape' && S.sheet) closeSheet();
});

/* ---------- 사진 크게 보기 (카카오톡처럼) ---------- */
function openViewer(i) {
  const list = S.me?.photos || []; if (!list.length) return;
  document.querySelector('.viewer')?.remove();
  const v = document.createElement('div'); v.className = 'viewer'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', '프로필 사진');
  v.innerHTML = `<header><button class="ib" data-vact="close" aria-label="닫기">${ic('x')}</button><b style="flex:1;text-align:center" id="vcount"></b><span style="width:44px"></span></header>
    <div style="position:relative;flex:1;display:flex;min-height:0"><div class="track" id="track">${list.map((ph) => `<figure>${avIn({ photo: ph })}</figure>`).join('')}</div>
    <button class="vnav" data-vact="prev" aria-label="이전 사진" style="left:8px">${ic('chevron-left')}</button><button class="vnav" data-vact="next" aria-label="다음 사진" style="right:8px">${ic('chevron-right')}</button></div>
    <div class="dots" id="vdots">${list.map(() => '<i></i>').join('')}</div>
    <div class="vfoot"><button data-vact="crop">${ic('crop')}자르기</button><button data-vact="rep" id="vrep">${ic('star')}<span>대표로</span></button><button data-vact="del">${ic('trash-2')}삭제</button></div>`;
  $('#app').append(v); icons(); hydratePhotos(v);
  const tr = v.querySelector('#track');
  const cur = () => Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth));
  const sync = () => { const c = cur(); v.querySelector('#vcount').textContent = `${c + 1} / ${list.length}`; v.querySelectorAll('#vdots i').forEach((d, j) => d.classList.toggle('on', j === c)); const rb = v.querySelector('#vrep'); rb.disabled = c === 0; rb.lastChild.textContent = c === 0 ? '지금 대표' : '대표로'; };
  tr.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
  v.go = (j) => tr.scrollTo({ left: Math.max(0, Math.min(list.length - 1, j)) * tr.clientWidth, behavior: 'smooth' });
  v.cur = cur;
  requestAnimationFrame(() => { tr.scrollLeft = i * tr.clientWidth; sync(); });
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-vact]'); if (!b || b.disabled) return;
  const v = document.querySelector('.viewer'); if (!v) return;
  const a = b.dataset.vact, c = v.cur(), list = [...(S.me?.photos || [])];
  if (a === 'close') { v.remove(); return renderView(); }
  if (a === 'prev') return v.go(c - 1);
  if (a === 'next') return v.go(c + 1);
  if (a === 'crop') {
    const old = list[c]; if (!PH[old]) await hydratePhotos(v);
    const cut = await window.cropImage(PH[old], { ratio: 1 });
    if (!cut || !cut.blob) return;
    const path = await uploadBlob(cut.blob); if (!path) return;
    list[c] = path;
    if (await savePhotos(list)) { sb.storage.from(BUCKET).remove([old]); toast('사진을 잘랐어요'); openViewer(c); }
    return;
  }
  if (a === 'rep') { const [x] = list.splice(c, 1); list.unshift(x); if (await savePhotos(list)) { toast('대표 사진으로 바꿨어요'); openViewer(0); } return; }
  if (a === 'del') {
    if (list.length <= 1) return toast('사진은 1장 이상 있어야 해요');
    const [x] = list.splice(c, 1);
    if (await savePhotos(list)) { sb.storage.from(BUCKET).remove([x]); toast('사진을 삭제했어요'); openViewer(Math.min(c, list.length - 1)); }
  }
});

/* ---------- 시작 ---------- */
async function onSession(session) {
  S.user = session?.user || null;
  await loadMe();
  S.reauthWhy = null;
  if (S.user && S.me) {
    const st = await rpc('meet_check_device', { p_device: deviceId }).catch(() => 'ok');
    if (st === 'device' || st === 'idle') openReauth(st);
    else if (st === 'report') openSheet({ name: 'blocked' });
    rpc('meet_settle_due').catch(() => {});
    loadInbox(); rpc('is_admin').then((a) => { S.admin = !!a; if (S.admin && S.tab === 'me' && !S.page) renderView(); }).catch(() => {});
  } else if (S.user && !S.me && !S.page) startOnboard();
  if (!S.page) renderView();
  const c = new URLSearchParams(location.search).get('c') || (ss.get('meet_after_login') || '').replace(/^.*[?&]c=([A-Za-z0-9]{4}).*$/, '$1');
  ss.set('meet_after_login', null);
  if (/^[A-Za-z0-9]{4}$/.test(c || '') && !S.bootCode) {
    S.bootCode = true; history.replaceState(null, '', location.pathname);
    if (!S.user) { toast('로그인하면 초대받은 방으로 바로 들어가요'); ss.set('meet_after_login', '?c=' + c); return; }
    if (S.me) { openSheet({ name: 'code', code: c.toUpperCase(), pw: '' }); codeEntered(c.toUpperCase()); }
  }
}
(async () => {
  renderTabs();
  loadRooms().then(() => { if (!S.page && S.tab === 'home') renderView(); });
  const { data } = await sb.auth.getSession();
  await onSession(data.session);
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'SIGNED_IN' && session?.user?.id !== S.user?.id) onSession(session);
    if (ev === 'SIGNED_OUT') { S.user = null; S.me = null; renderView(); }
  });
  // 새 매칭 알림 (채팅 탭 빨간 점)
  setInterval(async () => { if (document.hidden) return; loadInbox(); loadRooms().then(() => { if (!S.page && S.tab === 'home') renderView(); }); }, 30000);
})();
})();
