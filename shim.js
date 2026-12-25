/* 요호 & 힝끼꼬꼬 — standalone layer.
   Gives the app email login (Supabase), per-user saving, and the browser's own mic,
   by providing the small window.claude.use(...) API the app expects. */
(function () {
  const CFG = window.VAMOS_CONFIG || {};
  const MODE_KEY = 'yoho-auth-mode';
  const APP_KEYS = ['yoho-hing-v1', 'yoho-study-v2', 'vamos-espanol-v1', 'yoho-english-v1'];
  const ok = window.supabase && CFG.supabaseUrl && CFG.supabaseAnonKey && !/YOUR/i.test(CFG.supabaseUrl + CFG.supabaseAnonKey);
  const sb = ok ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } }) : null;

  let user = null, resolveAuth, decided = false;
  const authP = new Promise(r => (resolveAuth = r));
  const decide = u => { if (decided) return; decided = true; user = u; resolveAuth(u); try { window.dispatchEvent(new Event('yoho-auth')); } catch (e) {} };

  /* ---------- tiny document store on the `progress` table ---------- */
  let cache = null, writing = false, again = false;
  async function load() {
    const { data, error } = await sb.from('progress').select('data').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    let d = (data && data.data) || {};
    if (d && !('home' in d) && !('progress' in d) && Object.keys(d).length) d = { progress: d }; // older single-app rows
    cache = d;
    return d;
  }
  async function write() {
    if (writing) { again = true; return; }
    writing = true;
    try { await sb.from('progress').upsert({ user_id: user.id, data: cache, updated_at: new Date().toISOString() }); } catch (e) {}
    writing = false;
    if (again) { again = false; write(); }
  }
  const snap = v => ({ exists: !!v, data: () => v, metadata: { fromCache: false } });
  /* ---------- shared family (several accounts see the same characters) ---------- */
  let famCode = null, famChecked = false;
  async function famLoad() {
    if (famChecked) return famCode;
    try { const { data } = await sb.from('family_members').select('code').eq('user_id', user.id).limit(1); famCode = data && data[0] ? data[0].code : null; } catch (e) { famCode = null; }
    famChecked = true; return famCode;
  }
  async function famRead() { const { data, error } = await sb.from('family').select('data').eq('code', famCode).maybeSingle(); if (error) throw error; return (data && data.data) || {}; }
  let famBusy = Promise.resolve();
  function famSet(name, obj) { famBusy = famBusy.then(async () => { const d = await famRead(); d[name] = obj; await sb.from('family').update({ data: d, updated_at: new Date().toISOString() }).eq('code', famCode); }).catch(() => {}); return famBusy; }
  const shared = name => name === 'study' && famCode;
  const dbApi = {
    doc(path) {
      const name = String(path).split('/').pop();
      const read = async () => { await famLoad(); if (shared(name)) return (await famRead())[name]; return (await load())[name]; };
      return {
        async get() { return snap(await read()); },
        async set(obj) { await famLoad(); if (shared(name)) return famSet(name, obj); if (!cache) { try { await load(); } catch (e) { cache = {}; } } cache[name] = obj; await write(); },
        onSnapshot(cb, err) {
          (async () => { try { cb(snap(await read())); } catch (e) { err && err(e); } })();
          const again = async () => { if (document.visibilityState !== 'visible') return; try { const v = await read(); if (v) cb(snap(v)); } catch (e) {} };
          document.addEventListener('visibilitychange', again);
          const t = setInterval(() => { if (famCode) again(); }, 5000);
          return () => { document.removeEventListener('visibilitychange', again); clearInterval(t); };
        }
      };
    }
  };
  // bring my own characters (the ones with any progress, or ones I made) into the family I join
  async function bringMine(code) {
    let mine = {}; try { mine = (await load()).study || {}; } catch (e) { return; }
    const { data } = await sb.from('family').select('data').eq('code', code).maybeSingle(); if (!data) return;
    const fam = data.data || {}; const fs = fam.study = fam.study || {}; fs.p = fs.p || {}; fs.friends = fs.friends || [];
    const used = s => s && (Object.keys(s.done || {}).length || Object.keys(s.sec || {}).length || (s.stones || []).length || Object.keys(s.tests || {}).length);
    const gone = new Set(mine.gone || []);
    for (const f of (mine.friends || [])) {
      if (gone.has(f.id)) continue;
      const keys = Object.keys(mine.p || {}).filter(k => k === f.id || k.startsWith(f.id + '~'));
      const isDefault = f.id === 'yoho' || f.id === 'hing';
      if (isDefault && !keys.some(k => used(mine.p[k]))) continue; // untouched starter character
      let id = f.id; if (fs.friends.some(x => x.id === id)) id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      fs.friends.push(Object.assign({}, f, { id, mt: Date.now() }));
      for (const k of keys) fs.p[id + k.slice(f.id.length)] = Object.assign({}, mine.p[k], { updated: Date.now() });
    }
    fs.updated = Date.now();
    await sb.from('family').update({ data: fam, updated_at: new Date().toISOString() }).eq('code', code);
  }
  const famApi = {
    get code() { return famCode; },
    async create() {
      const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 6; i++) code += abc[Math.floor(Math.random() * abc.length)];
      let mine = {}; try { mine = await load(); } catch (e) {}
      const { error } = await sb.from('family').insert({ code, data: { study: mine.study || null } }); if (error) throw error;
      const r = await sb.from('family_members').insert({ code, user_id: user.id }); if (r.error) throw r.error;
      famCode = code; return code;
    },
    async join(code) {
      code = String(code || '').trim().toUpperCase(); if (!code) throw new Error('code');
      const r = await sb.from('family_members').insert({ code, user_id: user.id }); if (r.error) throw r.error;
      try { await bringMine(code); } catch (e) {}
      famCode = code; try { localStorage.removeItem('yoho-hing-v1'); } catch (e) {} location.reload();
    },
    async switchTo(code) {
      code = String(code || '').trim().toUpperCase(); if (!code) throw new Error('code');
      const r = await sb.from('family_members').insert({ code, user_id: user.id }); if (r.error) throw r.error;
      if (famCode && famCode !== code) await sb.from('family_members').delete().eq('code', famCode).eq('user_id', user.id);
      famCode = code; try { localStorage.removeItem('yoho-hing-v1'); } catch (e) {} location.reload();
    },
    async leave() {
      if (!famCode) return; await sb.from('family_members').delete().eq('code', famCode).eq('user_id', user.id);
      famCode = null; try { localStorage.removeItem('yoho-hing-v1'); } catch (e) {} location.reload();
    }
  };

  /* ---------- browser speech recognition ---------- */
  function webDict() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    let rec = null; const P = [], F = [], St = [];
    const emit = (a, x) => a.forEach(f => { try { f(x); } catch (e) {} });
    return {
      start(o) {
        return new Promise((res, rej) => {
          try {
            rec = new SR();
            rec.lang = (o && o.language) || (document.body && document.body.dataset.bcp) || 'en-US';
            const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
            rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 5; window.yohoAlts = [];
            let full = '', sent = false;
            const low = x => x.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
            const collapse = parts => { let acc = ''; for (const t0 of parts) { const t = String(t0 || '').trim(); if (!t) continue; const A = low(acc), T = low(t); if (!A) acc = t; else if (T.startsWith(A)) acc = t; else if (A.endsWith(T) || A.includes(T)) { } else acc = acc + ' ' + t; } const w = acc.split(/\s+/); if (w.length % 2 === 0 && w.length > 1) { const h = w.length / 2; if (low(w.slice(0, h).join(' ')) === low(w.slice(h).join(' '))) acc = w.slice(0, h).join(' '); } return acc; };
            rec.onresult = e => { const parts = []; const alts = []; for (let i = 0; i < e.results.length; i++) { const x = e.results[i]; parts.push(x[0].transcript); if (x.isFinal) for (let k = 1; k < x.length; k++) alts.push(x[k].transcript); } full = collapse(parts); window.yohoAlts = alts.length ? [collapse(alts)] .concat(alts) : []; if (full) emit(P, { text: full }); };
            const fin = () => { if (!sent) { sent = true; if (full) emit(F, { text: full }); } };
            rec.onerror = ev => { fin(); emit(St, { state: 'idle', reason: ev.error }); rej({ code: /not-allowed|service-not-allowed|audio-capture/.test(ev.error) ? 'not_granted' : ev.error }); };
            rec.onend = () => { fin(); emit(St, { state: 'idle', reason: 'stopped' }); };
            rec.onstart = () => { emit(St, { state: 'listening' }); res(); };
            rec.start();
          } catch (e) { rej(e); }
        });
      },
      stop() { try { rec && rec.stop(); } catch (e) {} return Promise.resolve(); },
      onPartial(f) { P.push(f); }, onFinal(f) { F.push(f); }, onState(f) { St.push(f); }
    };
  }

  window.claude = {
    use(n) {
      if (n === 'db') return authP.then(u => (u ? dbApi : null));
      if (n === 'user') return authP.then(u => (u ? { id: async () => u.id } : null));
      if (n === 'dictation') return Promise.resolve(webDict());
      return Promise.resolve(null); // tts → device voices; AI chat isn't available outside Claude
    }
  };

  /* ---------- login screen ---------- */
  const css = `
#yLogin{position:fixed;inset:0;z-index:100;overflow-y:auto;background:linear-gradient(#7fbff5,#cfe6ff 55%,#9bd47a 55%,#6fb84f)}
#yLogin .bx{max-width:420px;margin:calc(40px + env(safe-area-inset-top)) auto 40px;padding:26px 22px;background:rgba(255,255,255,.94);border-radius:28px;box-shadow:0 12px 40px rgba(20,60,120,.25);text-align:center;color:#1f2340;font:16px/1.5 "Noto Sans KR",system-ui,sans-serif}
#yLogin h2{font:600 30px/1.1 Jua,Fredoka,sans-serif;margin:4px 0 6px}
#yLogin p{margin:4px 0 14px;color:#6a6f8f;font-size:15px}
#yLogin input{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:17px;padding:13px 16px;border:2px solid #e2e4f0;border-radius:16px;margin-bottom:10px;text-align:center;background:#fff;color:#1f2340}
#yLogin input:focus{outline:none;border-color:#38b2f0}
#yLogin .b{display:block;width:100%;border:0;border-radius:18px;min-height:52px;font:600 19px Jua,Fredoka,sans-serif;cursor:pointer;margin-top:8px}
#yLogin .b1{background:#38b2f0;color:#fff;box-shadow:0 4px 0 #1c8bcb}
#yLogin .b2{background:#fff;color:#1f2340;border:2px solid #e2e4f0}
#yLogin .ln{border:0;background:none;color:#6a6f8f;text-decoration:underline;min-height:40px;font:inherit;font-size:14px;cursor:pointer;margin:2px 6px}
#yLogin .msg{min-height:22px;margin:10px 0 0;font-size:14px}
#yLogin .or{border-top:2px solid #eef0f7;margin:18px 0 6px}
#yLogin .hide{display:none}
#yAcct{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:60;background:rgba(255,255,255,.88);color:#1f2340;border-radius:99px;padding:6px 14px;font:700 13px "Noto Sans KR",sans-serif;box-shadow:0 4px 14px rgba(30,80,150,.18);display:none;gap:10px;align-items:center}
#yAcct button{border:0;background:none;color:#2a5fa6;font:inherit;text-decoration:underline;cursor:pointer;min-height:32px;padding:0}`;
  const html = `
<div class="bx">
  <svg viewBox="0 0 240 110" width="210" height="96" aria-hidden="true">
    <g transform="translate(18,6)"><circle cx="44" cy="58" r="36" fill="#fff" stroke="#e8e8f0" stroke-width="3"/><circle cx="20" cy="36" r="13" fill="#fff"/><circle cx="44" cy="26" r="14" fill="#fff"/><circle cx="68" cy="36" r="13" fill="#fff"/><ellipse cx="44" cy="60" rx="22" ry="20" fill="#fde7dc"/><circle cx="36" cy="58" r="4" fill="#2a2140"/><circle cx="52" cy="58" r="4" fill="#2a2140"/><path d="M39 68q5 4 10 0" stroke="#7a4a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="30" cy="66" rx="5" ry="3" fill="#ffb3c1"/><ellipse cx="58" cy="66" rx="5" ry="3" fill="#ffb3c1"/></g>
    <g transform="translate(132,6)"><path d="M44 18q-4-12 4-14q-1 6 3 8z" fill="#f5b400"/><circle cx="44" cy="58" r="38" fill="#ffd94a"/><ellipse cx="44" cy="74" rx="20" ry="16" fill="#fff0a8"/><circle cx="35" cy="54" r="4.2" fill="#2a2140"/><circle cx="53" cy="54" r="4.2" fill="#2a2140"/><path d="M39 61h10l-5 6z" fill="#ff8a3d"/><ellipse cx="26" cy="64" rx="5" ry="3" fill="#ffab8a"/><ellipse cx="62" cy="64" rx="5" ry="3" fill="#ffab8a"/></g>
  </svg>
  <h2>요호 &amp; 힝끼꼬꼬</h2>
  <p>로그인하면 폰, 아이패드, 컴퓨터 어디서든 진도가 이어져요.</p>
  <form id="yF1"><div id="yS1">
    <input id="yEm" type="email" autocomplete="email" inputmode="email" placeholder="이메일 주소">
    <input id="yPw" type="password" autocomplete="current-password" placeholder="비밀번호 (6자 이상)">
    <button class="b b1" id="yIn" type="submit">로그인</button>
    <button class="b b2" id="yUp" type="button">처음이에요 · 회원가입</button>
    <button class="ln" id="yForgot" type="button">비밀번호를 잊었어요</button>
  </div></form>
  <form id="yF2"><div id="yS2" class="hide">
    <p>새 비밀번호를 정해 주세요.</p>
    <input id="yNew" type="password" autocomplete="new-password" placeholder="새 비밀번호 (6자 이상)">
    <button class="b b1" type="submit">비밀번호 저장</button>
  </div></form>
  <div class="msg" id="yMsg" aria-live="polite"></div>
  <div class="or"></div>
  <button class="b b2" id="yGuest" type="button">로그인 없이 써 보기</button>
  <p style="font-size:13px;margin-top:8px">로그인하지 않으면 이 기기에만 진도가 저장돼요.</p>
</div>`;

  let recovering = false;
  const $ = id => document.getElementById(id);
  const say = (m, bad) => { const el = $('yMsg'); if (el) { el.textContent = m; el.style.color = bad ? '#e0475b' : '#6a6f8f'; } };
  const email = () => ($('yEm').value || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const okEmail = e => /^\S+@\S+\.\S+$/.test(e);
  const redirect = () => location.origin + location.pathname;
  const errMsg = e => { const m = (e && e.message) || '';
    if (/invalid login/i.test(m)) return '이메일이나 비밀번호가 맞지 않아요.';
    if (/not confirmed/i.test(m)) return '메일함에서 가입 확인 링크를 먼저 눌러 주세요.';
    const sec = (m.match(/after (\d+) seconds?/i) || [])[1];
    if (sec) return `보안 때문에 ${sec}초 뒤에 다시 할 수 있어요.`;
    if (/email.*rate limit|over_email_send_rate_limit/i.test(m + ' ' + (e && e.code))) return '지금은 메일을 더 보낼 수 없어요. 무료 메일은 한 시간에 몇 통만 보낼 수 있어요. 이미 가입했다면 비밀번호로 그냥 로그인하세요. 아니면 1시간쯤 뒤에 다시 해 주세요.';
    if (/rate limit|too many/i.test(m)) return '짧은 시간에 너무 여러 번 시도했어요. 몇 분 뒤에 다시 해 주세요.';
    if (/password/i.test(m) && /6|short|weak/i.test(m)) return '비밀번호는 6자 이상이어야 해요.';
    return '문제가 생겼어요: ' + m; };

  function showLogin() { const el = $('yLogin'); if (el) el.classList.remove('hide'), (el.style.display = 'block'); }
  function hideLogin() { const el = $('yLogin'); if (el) el.style.display = 'none'; }
  function wipeLocal() { APP_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} }); }

  function mount() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const box = document.createElement('div'); box.id = 'yLogin'; box.style.display = 'none'; box.innerHTML = html; document.body.appendChild(box);

    $('yF1').addEventListener('submit', async e => {
      e.preventDefault(); const em = email(), pw = $('yPw').value;
      if (!em) { say('이메일이랑 비밀번호를 먼저 써 주세요.', 1); $('yEm').focus(); return; }
      if (!okEmail(em)) { say('이메일 주소를 확인해 주세요. (예: name@gmail.com)', 1); return; }
      $('yIn').disabled = true; say('로그인 중…');
      const { error } = await sb.auth.signInWithPassword({ email: em, password: pw });
      $('yIn').disabled = false; if (error) say(errMsg(error), 1);
    });
    $('yUp').onclick = async () => {
      const em = email(), pw = $('yPw').value;
      if (!em) { say('위 칸에 이메일이랑 비밀번호를 먼저 쓰고 회원가입을 눌러 주세요.', 1); $('yEm').focus(); return; }
      if (!okEmail(em)) { say('이메일 주소를 확인해 주세요. (예: name@gmail.com)', 1); return; }
      if (pw.length < 6) { say('비밀번호는 6자 이상으로 정해 주세요.', 1); return; }
      $('yUp').disabled = true; say('가입하는 중…');
      const { data, error } = await sb.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: redirect() } });
      $('yUp').disabled = false;
      if (error) { say(errMsg(error), 1); return; }
      if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) { say('이미 가입된 이메일이에요. 로그인해 주세요.', 1); return; }
      if (!data.session) say('거의 다 됐어요! 메일로 온 확인 링크를 누른 다음, 여기서 로그인해 주세요.');
    };
    $('yForgot').onclick = async () => {
      const em = email(); if (!okEmail(em)) { say('위에 이메일 주소를 먼저 입력해 주세요.', 1); return; }
      const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: redirect() });
      say(error ? errMsg(error) : '새 비밀번호를 정하는 링크를 메일로 보냈어요.', !!error);
    };
    $('yF2').addEventListener('submit', async e => {
      e.preventDefault(); const pw = $('yNew').value;
      if (pw.length < 6) { say('비밀번호는 6자 이상이어야 해요.', 1); return; }
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) { say(errMsg(error), 1); return; }
      recovering = false; hideLogin();
    });
    $('yGuest').onclick = () => {
      try { localStorage.setItem(MODE_KEY, 'guest'); } catch (e) {}
      hideLogin(); if (decided) location.reload(); else decide(null);
    };

    // account info for the app's own menu (top right of the first screen)
    window.yohoFamily = famApi;
    window.yohoAuth = {
      get email() { return user ? user.email : null; },
      async signOut() { try { await sb.auth.signOut(); } catch (e) {} wipeLocal(); try { localStorage.removeItem(MODE_KEY); } catch (e) {} location.reload(); },
      signIn() { try { localStorage.removeItem(MODE_KEY); } catch (e) {} showLogin(); }
    };
    if (!sb) { window.yohoAuth = null; window.yohoFamily = null; }
    window.dispatchEvent(new Event('yoho-auth'));
  }

  async function start() {
    mount();
    if (!sb) { decide(null); return; }
    sb.auth.onAuthStateChange((ev, s) => {
      if (ev === 'PASSWORD_RECOVERY') { recovering = true; showLogin(); $('yS1').classList.add('hide'); $('yS2').classList.remove('hide'); }
      const u = s && s.user;
      if (u) {
        if (!decided) { decide(u); if (!recovering) hideLogin(); }
        else if (!user || user.id !== u.id) { location.reload(); } // logged in after trying as a guest: reload so this device's progress merges into the account
      }
    });
    let sess = null; try { sess = (await sb.auth.getSession()).data.session; } catch (e) {}
    if (sess) { decide(sess.user); hideLogin(); return; }
    let m = ''; try { m = localStorage.getItem(MODE_KEY); } catch (e) {}
    if (m === 'guest') decide(null); else showLogin();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
