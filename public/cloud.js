// ☁️ 올댓메시지 웹판 — 구글 로그인 + Firestore 동기화
// 클라우드에는 「일정·요약」만 올려요: 날짜·시간·제목·한 줄 요약·장소·분류·마감 여부·완료 여부·할 일.
// 메시지 원문(src)·메시지함·보낸 사람·전화번호는 올리지 않고, 글자는 올리기 전에 이름·전화번호를 ○○○로 가려요.
// 저장 위치: users/{내 uid}/events/{일정 id}  (firestore.rules 로 본인만 읽고 쓰기)

const SDK = 'https://www.gstatic.com/firebasejs/12.8.0/';
const B = window.allthatBridge;
const CFG = window.ALLTHAT_FIREBASE;
const ONLY = window.ALLTHAT_OWNER_UID || '';   // 🔒 이 계정만 쓸 수 있음 (서버 규칙도 같음)
const OWNER = 'allthat-web-owner';            // 이 브라우저의 일정이 어느 계정 것인지
const LEAD = 'allthat-cloud-leader';
const MAPK = uid => 'allthat-web-sync:' + uid; // 마지막으로 맞춘 내용 (일정 id → 지문)

/* ---------- 올릴 모양 만들기 (여기에 없는 칸은 절대 올라가지 않음) ---------- */
const txt = (s, n) => B.mask(String(s || '')).replace(/\s+/g, ' ').trim().slice(0, n);
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '';
export function cloudDoc(e) {
  return {
    date: okDate(e.date), endDate: okDate(e.endDate),
    time: /^\d{1,2}:\d{2}$/.test(e.time || '') ? e.time : '',
    // 교시 칸은 이름이 들어가지 않아 가리지 않음 (예전 규칙이 「1-2교시」를 「1-2○○○」로 바꾼 것도 되돌려 올림)
    period: String(e.period || '').replace(/(\d)\s*○○○/g, '$1교시').replace(/\s+/g, ' ').trim().slice(0, 20), title: txt(e.title, 80), summary: txt(e.aiSum, 120), place: txt(e.place, 40),
    category: ['제출·마감', '회의·연수', '행사·학사', '일정'].includes(e.category) ? e.category : '일정',
    deadline: !!e.deadline, done: !!e.done,
    rk: /^e[0-9a-z]{1,20}$/.test(e.rk || '') ? e.rk : '',   // 🧾 일정 꼬리표(암호 글자) — 다른 기기에서 같은 메시지를 넣어도 알아보게
    sk: /^s[0-9a-z]{1,20}$/.test(e.sk || '') ? e.sk : '',   // 🧾 문장 꼬리표(암호 글자) — 학교·집 파일이 조금 달라도, 직접 고쳐도 알아보게
    todos: (Array.isArray(e.todos) ? e.todos : []).slice(0, 20).map(t => ({ t: txt(typeof t === 'string' ? t : t.t, 80), done: !!(t && t.done) })),
  };
}
const FIELDS = ['date', 'endDate', 'time', 'period', 'title', 'summary', 'place', 'category', 'deadline', 'done', 'todos', 'rk', 'sk'];
const pick = d => Object.fromEntries(FIELDS.map(k => [k, d[k]]));
const print = d => JSON.stringify(FIELDS.map(k => d[k] === undefined ? null : d[k]));
// 🧾 지운 일정 기록: 올린 것 기억 (암호 글자만 · m/e/t + 숫자·영문)
const GONE_OK = /^[emtsa][0-9a-z]{1,20}$/;   // e·s·t: 지운 일정 · a: Gemini로 다듬은 메시지
const GONEK = uid => 'allthat-web-gone:' + uid;
// 고친 예 문서 이름: 근거+고친 내용으로 만든 짧은 암호 글자 (같은 예는 한 번만)
const lessonId = l => { let h = 5381; const s = String(l.ev || '') + '|' + String(l.right || ''); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return 'l' + h.toString(36) + s.length.toString(36); };
const loadGone = uid => { try { return JSON.parse(localStorage.getItem(GONEK(uid))) || {}; } catch (e) { return {}; } };
const saveGone = (uid, m) => { try { localStorage.setItem(GONEK(uid), JSON.stringify(m)); } catch (e) {} };
const loadMap = uid => { try { return JSON.parse(localStorage.getItem(MAPK(uid))) || {}; } catch (e) { return {}; } };
const saveMap = (uid, m) => { try { localStorage.setItem(MAPK(uid), JSON.stringify(m)); } catch (e) {} };
// 이 브라우저의 일정을 비울 때는 「맞춘 기록」도 함께 지워야 해요.
// (안 지우면 빈 목록을 「모두 지웠다」로 오해해 클라우드 일정까지 지울 수 있어요)
function resetLocalAll() {
  B.resetLocal();
  try { Object.keys(localStorage).filter(k => k.startsWith('allthat-web-sync:')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
}

if (!B || B.demo) { /* 🎬 데모: 클라우드를 쓰지 않음 */ }
else if (!CFG || !CFG.apiKey || !CFG.projectId) { B.lock(false); B.cloudUi('off'); }
else if (B.board) {
  // 📬 알림판: 웹판 창이 열려 있으면 웹판이 클라우드를 맞추고, 알림판만 켜져 있을 때만 여기서 맞춤 (두 창이 함께 올리다 엉키지 않게)
  if (navigator.locks) navigator.locks.request(LEAD, () => { run(); return new Promise(() => {}); }).catch(() => location.reload());   // 웹판이 열리면 넘겨주고 다시 기다림
}
else {
  if (navigator.locks) navigator.locks.request(LEAD, { steal: true }, () => new Promise(() => {})).catch(() => {});
  run();
}
function run() { start().catch(e => { console.error(e); B.cloudUi('err', '클라우드 도구를 불러오지 못했어요'); B.lockMsg('로그인 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'); }); }

async function start() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  const app = initializeApp(CFG);
  // 🛡 앱 확인(App Check): 「이 주소의 웹판이 맞다」는 표를 받아 Gemini를 부를 때 함께 보냄 (화면에 아무것도 안 나옴)
  //    일정 동기화는 이것이 안 돼도 그대로 됨
  if (window.ALLTHAT_APPCHECK_KEY) {
    try {
      const C = await import(SDK + 'firebase-app-check.js');
      C.initializeAppCheck(app, { provider: new C.ReCaptchaEnterpriseProvider(window.ALLTHAT_APPCHECK_KEY), isTokenAutoRefreshEnabled: true });
    } catch (e) { console.error('앱 확인을 시작하지 못했어요', e); }
  }
  const auth = A.getAuth(app), db = F.getFirestore(app);
  let user = null, unsub = null, ready = false, timer = null, busy = false, again = false;
  const col = () => F.collection(db, 'users', user.uid, 'events');
  const goneCol = () => F.collection(db, 'users', user.uid, 'gone');
  const lessonCol = () => F.collection(db, 'users', user.uid, 'lessons');
  let unsubGone = null, unsubLesson = null;

  async function push() {
    if (!user || !ready) return;
    if (busy) { again = true; return; }
    busy = true; B.cloudUi('sync');
    try {
      const map = loadMap(user.uid), local = new Map(B.events().filter(e => e && e.id && !e.ac && okDate(e.date)).map(e => [String(e.id), e]));
      const ops = [];
      local.forEach((e, id) => { const d = cloudDoc(e), h = print(d); if (map[id] !== h) ops.push(['set', id, d, h]); });
      const dels = Object.keys(map).filter(id => !local.has(id));
      // 🛡 안전장치: 한꺼번에 많이 없어졌으면(3개 이상이면서 전체의 30% 넘게, 또는 이 브라우저 목록이 비었으면) 지우기 전에 묻기
      const known = Object.keys(map).length;
      if (dels.length >= 3 && (local.size === 0 || dels.length > known * 0.3)) {
        const ok = confirm(`이 브라우저에서 일정 ${dels.length}개가 한꺼번에 없어졌어요.\n\n확인: 클라우드(휴대폰 등)에서도 지워요\n취소: 지우지 않고, 클라우드에 있는 일정을 이 브라우저로 다시 받아 와요`);
        if (!ok) { busy = false; restart(); return; }
      }
      dels.forEach(id => ops.push(['del', id]));
      // 🧾 지운 일정 기록(암호 글자만)도 올림 → 다른 기기에서 같은 메시지를 넣어도 다시 등록하지 않음
      const gmap = loadGone(user.uid);
      (B.gone ? B.gone() : []).filter(k => GONE_OK.test(k) && !gmap[k]).forEach(k => ops.push(['gone', k]));
      // 🤖 선생님이 고친 예도 올림 (이름·전화번호는 앱에서 이미 가림 · 한 번 더 가림)
      (B.lessons ? B.lessons() : []).forEach(l => { const lid = lessonId(l); if (!gmap[lid]) ops.push(['lesson', lid, { ev: B.mask(String(l.ev || '')).slice(0, 60), wrong: B.mask(String(l.wrong || '')).slice(0, 60), right: B.mask(String(l.right || '')).slice(0, 120) }]); });
      for (let i = 0; i < ops.length; i += 400) {
        const b = F.writeBatch(db);
        ops.slice(i, i + 400).forEach(([k, id, d]) => k === 'set' ? b.set(F.doc(col(), id), { ...d, updatedAt: F.serverTimestamp() })
          : k === 'gone' ? b.set(F.doc(goneCol(), id), { at: F.serverTimestamp() })
          : k === 'lesson' ? b.set(F.doc(lessonCol(), id), { ...d, at: F.serverTimestamp() }) : b.delete(F.doc(col(), id)));
        await b.commit();
        ops.slice(i, i + 400).forEach(([k, id, , h]) => { if (k === 'set') map[id] = h; else if (k === 'gone' || k === 'lesson') gmap[id] = 1; else delete map[id]; });
        saveMap(user.uid, map); saveGone(user.uid, gmap);
      }
      B.cloudUi('ok', user);
    } catch (e) { console.error(e); B.cloudUi('err', '올리지 못했어요 · 인터넷 연결을 확인해 주세요'); }
    busy = false;
    if (again) { again = false; push(); }
  }

  function listen() {
    unsub = F.onSnapshot(col(), snap => {
      const map = loadMap(user.uid);
      const adds = [], updates = [], removes = [];
      const local = new Map(B.events().map(e => [String(e.id), e]));
      snap.docChanges().forEach(ch => {
        if (ch.doc.metadata.hasPendingWrites) return;          // 내가 방금 올린 것
        const id = ch.doc.id, d = pick(ch.doc.data()), h = print(d), loc = local.get(id);
        if (ch.type === 'removed') {
          // 다른 기기에서 지움 → 이 브라우저에서 고치지 않은 일정이면 같이 지움
          if (loc && map[id] !== undefined && print(cloudDoc(loc)) === map[id]) removes.push(id);
          delete map[id]; return;
        }
        if (!loc) { if (map[id] === undefined) adds.push({ id, ...d }); }    // 다른 기기에서 만든 일정
        else if (h !== map[id] && (map[id] === undefined || print(cloudDoc(loc)) === map[id])) updates.push({ id, ...d });
        map[id] = h;
      });
      saveMap(user.uid, map);
      if (adds.length || updates.length || removes.length) B.applyRemote({ adds, updates, removes });
      if (!ready) { ready = true; push(); } else B.cloudUi('ok', user);
    }, e => { console.error(e); B.cloudUi('err', '클라우드 일정을 읽지 못했어요'); });
    // 🧾 다른 기기에서 지운 일정 기록 받아 오기
    if (unsubGone) { unsubGone(); unsubGone = null; }
    unsubGone = F.onSnapshot(goneCol(), snap => {
      const gmap = loadGone(user.uid), keys = [];
      snap.docChanges().forEach(ch => { if (ch.type !== 'removed' && GONE_OK.test(ch.doc.id)) { keys.push(ch.doc.id); gmap[ch.doc.id] = 1; } });
      saveGone(user.uid, gmap); if (keys.length && B.addGone) B.addGone(keys);
    }, e => console.error(e));
    // 🤖 다른 기기에서 고친 예 받아 오기
    if (unsubLesson) { unsubLesson(); unsubLesson = null; }
    unsubLesson = F.onSnapshot(lessonCol(), snap => {
      const gmap = loadGone(user.uid), list = [];
      snap.docChanges().forEach(ch => { if (ch.type === 'removed') return; const d = ch.doc.data() || {}; gmap[ch.doc.id] = 1;
        list.push({ ev: d.ev || '', wrong: d.wrong || '', right: d.right || '', at: d.at && d.at.toMillis ? d.at.toMillis() : Date.now() }); });
      saveGone(user.uid, gmap); if (list.length && B.addLessons) B.addLessons(list);
    }, e => console.error(e));
  }

  // 「맞춘 기록」을 버리고 처음부터 다시 맞추기: 클라우드에만 있는 일정은 받아 오고, 이 브라우저에만 있는 일정은 올림 (지우지 않음)
  function restart() {
    if (!user) return;
    try { localStorage.removeItem(MAPK(user.uid)); } catch (e) {}
    if (unsub) { unsub(); unsub = null; }
    ready = false; B.cloudUi('sync'); listen();
  }

  A.onAuthStateChanged(auth, async u => {
    if (unsub) { unsub(); unsub = null; }
    if (unsubGone) { unsubGone(); unsubGone = null; }
    if (unsubLesson) { unsubLesson(); unsubLesson = null; }
    user = null; ready = false;
    if (!u) { B.lock(true); B.cloudUi('out'); return; }
    // 🔒 주인 계정이 아니면 아무것도 읽거나 올리지 않고 바로 로그아웃
    if (ONLY && u.uid !== ONLY) { B.lock(true); await A.signOut(auth); B.lockMsg('이 웹판은 주인 선생님 계정으로만 쓸 수 있어요. 다른 계정으로 로그인해서 로그아웃했어요.'); return; }
    let owner = ''; try { owner = localStorage.getItem(OWNER) || ''; } catch (e) {}
    if (owner && owner !== u.uid && B.hasLocal()) {
      // 이 브라우저에는 다른 계정의 일정이 있음 → 섞이지 않게 묻기
      if (!confirm('이 브라우저에는 다른 구글 계정의 일정이 들어 있어요.\n\n이 계정으로 바꾸면 이 브라우저의 일정·메시지를 비우고, 이 계정의 클라우드 일정을 받아 와요.\n(원문 메시지는 클라우드에 없으니, 필요하면 먼저 ⚙ 설정 → 💾 백업 저장을 해 두세요.)\n\n바꿀까요?')) { await A.signOut(auth); return; }
      resetLocalAll();
    }
    try { localStorage.setItem(OWNER, u.uid); } catch (e) {}
    // 🛡 이 브라우저 목록이 비어 있는데 예전 맞춘 기록만 남아 있으면(저장 공간이 지워진 경우 등) 기록을 버림 → 클라우드 일정을 지우지 않고 다시 받아 옴
    if (!B.hasLocal()) { try { localStorage.removeItem(MAPK(u.uid)); } catch (e) {} }
    B.lock(false); user = u; B.cloudUi('sync'); listen();
  });

  window.allthatCloud = {
    queue() { clearTimeout(timer); timer = setTimeout(push, 1500); },
    async signIn() {
      B.lockMsg('');
      try { const gp = new A.GoogleAuthProvider(); gp.setCustomParameters({ prompt: 'select_account' }); await A.signInWithPopup(auth, gp); }
      catch (e) {
        const c = e.code || '';
        B.cloudUi('out');
        if (/admin-restricted|user-disabled/.test(c)) B.lockMsg('이 웹판은 주인 선생님 계정으로만 쓸 수 있어요.');
        else if (/popup-blocked/.test(c)) B.toast('로그인 창이 막혔어요. 주소창 오른쪽의 팝업 차단 표시에서 「허용」을 누른 뒤 다시 눌러 주세요.');
        else if (/unauthorized-domain/.test(c)) B.toast('이 주소는 아직 로그인이 허용되지 않았어요. (Firebase → Authentication → 설정 → 승인된 도메인)');
        else if (!/popup-closed|cancelled-popup/.test(c)) { console.error(e); B.toast('로그인하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'); }
      }
    },
    signedIn: () => !!user,
    // 목록이 통째로 바뀔 때(N 드라이브·백업 불러오기) 부르기: 없어진 일정을 클라우드에서 지우지 않고 다시 받아 옴
    forget() { restart(); },
    async signOut(clearLocal) {
      clearTimeout(timer); if (user && ready) await push();
      await A.signOut(auth);
      if (clearLocal) { resetLocalAll(); try { localStorage.removeItem(OWNER); } catch (e) {} }
    },
  };
  // 🔑 구글 로그인으로 Gemini 쓰기 (키 없음): Firebase AI Logic(Gemini Developer API)을 거쳐 부름
  //    로그인한 사람만 앱에서 부르게 함 · 보내는 글은 앱이 이미 이름·전화번호를 가린 것
  let aiMod = null, aiInst = null;
  window.allthatAI = {
    ok: () => !!user,
    async generate(prompt, o = {}) {
      if (!user) throw new Error('nologin');
      if (!aiMod) aiMod = await import(SDK + 'firebase-ai.js');
      if (!aiInst) aiInst = aiMod.getAI(app, { backend: new aiMod.GoogleAIBackend() });
      const m = aiMod.getGenerativeModel(aiInst, { model: o.model || 'gemini-2.5-flash', generationConfig: o.generationConfig || {} });
      const r = await m.generateContent(prompt);
      return r.response.text();
    },
  };
  B.cloudUi(auth.currentUser ? 'sync' : 'out');
}
