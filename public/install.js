/* 📥 앱 설치 단추 (시작 페이지·웹판이 같이 씀)
   - [data-install] 단추를 찾아 보여 줌. 이미 앱 창으로 열려 있으면 숨김.
   - 크롬·엣지: 누르면 브라우저의 설치 창이 뜸 → PC는 바탕화면 바로가기, 휴대폰은 홈 화면 아이콘이 생김
   - 설치 창을 띄울 수 없는 브라우저(아이폰 사파리 등)나 이미 설치한 경우: 방법을 안내 */
(() => {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua) || (!ios && window.IS_PHONE === true), phone = ios || android;
  const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\)|GSA\//i.test(ua);   // 카톡 등 앱 안 브라우저
  const isApp = () => ['standalone', 'minimal-ui', 'window-controls-overlay'].some(m => matchMedia(`(display-mode:${m})`).matches) || navigator.standalone === true;
  const samsung = /SamsungBrowser/.test(ua), whale = /Whale\//.test(ua), chrome = android && !inApp && !samsung && !whale && !/EdgA|OPR\/|Firefox/.test(ua) && /Chrome\//.test(ua);
  // 안드로이드: 이 화면을 크롬으로 다시 여는 단추
  const goChrome = () => `<a class="go" href="intent://${location.host}/board?install=1#Intent;scheme=https;package=com.android.chrome;end">🌐 크롬으로 열기</a>`;
  const btns = () => document.querySelectorAll('[data-install]');
  // 📬 앱은 둘: 웹판(app.html)과 알림판(/board). 휴대폰은 첫 화면이 알림판이라 알림판 하나만 설치
  const boardPage = /^\/board$/.test(location.pathname), mf = document.querySelector('link[rel=manifest]');
  const kindOf = b => phone || boardPage || b.dataset.install === 'board' ? 'board' : 'main';
  const cur = () => /board\.webmanifest/.test(mf.href) ? 'board' : 'main';
  const nm = k => k === 'board' ? '알림판' : '올댓메시지';
  let kind = 'main', waiters = [], old = false;
  if (phone && cur() !== 'board') mf.href = 'board.webmanifest';
  let ask = null;   // 브라우저가 준 「설치 창」 (한 번 쓰면 없어짐)

  function paint() {
    btns().forEach(b => {
      if (b.closest('#boardRoot')) return;
      const bd = b.dataset.install === 'board';
      b.hidden = bd ? phone || (isApp() && boardPage) : isApp(); b.style.display = b.hidden ? 'none' : '';
      b.textContent = phone ? '📱 앱 설치' : bd ? '📬 알림판 설치' : '🖥 웹판 설치';
      b.title = phone ? '홈 화면에 아이콘을 만들어요' : `이 PC 바탕화면에 「${nm(bd ? 'board' : 'main')}」 바로가기를 만들고, 주소창 없는 창으로 열어요`;
    });
  }
  function steps() {
    if (inApp) return ['지금은 카카오톡 같은 앱 안에서 열려 있어서 설치할 수 없어요.', ['오른쪽 아래나 위의 <b>⋮ · 공유</b> 단추를 누르세요.', `<b>「다른 브라우저로 열기」</b>를 골라 ${ios ? '사파리로' : '크롬으로'} 여세요.`, '그 화면에서 설치 단추를 다시 누르세요.']];
    if (ios) return ['아이폰·아이패드는 이렇게 홈 화면에 넣어요.', ['사파리의 <b>공유</b> 단추(네모에서 화살표가 나오는 그림)를 누르세요.', '<b>「홈 화면에 추가」</b>를 누르세요.', '오른쪽 위 <b>「추가」</b>를 누르면 아이콘이 생겨요.']];
    if (android && old) return ['예전에 설치한 <b>「올댓메시지」</b>가 이 휴대폰에 있어서 새로 설치할 수 없어요. <b>그 아이콘을 눌러도 이제 알림판이 바로 열려요.</b><br>파란 「알림판」 아이콘으로 바꾸고 싶으면:', ['홈 화면의 「올댓메시지」를 길게 눌러 <b>삭제(제거)</b>하세요. 일정은 지워지지 않아요.', '크롬으로 이 화면을 다시 열고 설치 단추를 누르세요.']];
    if (samsung) return ['삼성 인터넷에서는 크롬으로 여는 게 가장 쉬워요. 그냥 여기서 하려면:', ['오른쪽 아래 <b>≡</b> 를 누르세요.', '<b>「현재 페이지 추가」</b> → <b>「홈 화면」</b>을 누르세요.']];
    if (android && !chrome) return ['이 브라우저는 바로 설치가 안 돼요. 아래 단추로 크롬에서 열어 주세요.', []];
    if (android) return ['크롬이 설치 창을 열어 주지 않았어요. 이렇게 하면 넣을 수 있어요.', ['크롬 오른쪽 위 <b>⋮</b> 를 누르세요.', '<b>「홈 화면에 추가」</b>를 누르고, <b>「설치」</b>나 <b>「추가」</b>를 누르세요.', '메뉴에 <b>「○○ 열기」</b>만 보이면 이미 설치된 거예요. 홈 화면이나 앱 목록에서 「올댓메시지」나 「알림판」을 찾아보세요.']];
    if (/Edg\//.test(ua)) return ['바탕화면이나 시작 메뉴에 「' + nm(kind) + '」 아이콘이 이미 있으면 그걸 누르세요. 없으면 이렇게 만들어요.', ['엣지 오른쪽 위 <b>⋯</b> 를 누르세요.', '<b>「앱」 → 「이 사이트를 앱으로 설치」</b>를 누르세요.', '<b>「바탕 화면 바로 가기 만들기」</b>를 고르세요.']];
    if (/Chrome\//.test(ua)) return ['바탕화면이나 시작 메뉴에 「' + nm(kind) + '」 아이콘이 이미 있으면 그걸 누르세요. 없으면 이렇게 만들어요.', ['크롬 오른쪽 위 <b>⋮</b> 를 누르세요.', '<b>「전송, 저장, 공유」 → 「바로가기 만들기」</b>(또는 「페이지를 앱으로 설치」)를 누르세요.', '<b>「만들기」</b>를 누르면 바탕화면에 생겨요.']];
    return ['이 브라우저는 설치 단추를 지원하지 않아요.', ['<b>크롬</b>이나 <b>엣지</b>로 이 주소를 열어 주세요.', '설치 단추를 다시 누르세요.']];
  }
  function box(title, lead, list, extra = '', foot = '') {
    let d = document.getElementById('instDlg');
    if (!d) {
      const st = document.createElement('style');
      st.textContent = '#instDlg{position:fixed;top:0;bottom:0;left:max(16px,calc(50vw - 215px));right:auto;margin:auto 0;height:fit-content;max-width:none;box-sizing:border-box;border:0;border-radius:14px;padding:22px 24px;width:min(430px,calc(100vw - 32px));background:#fff;color:#222;font-size:15px;line-height:1.6;box-shadow:0 16px 50px rgba(0,0,0,.3)}#instDlg::backdrop{background:rgba(15,15,15,.55)}#instDlg h3{margin:0 0 8px;font-size:19px}#instDlg p{margin:0 0 8px}#instDlg ol{margin:0 0 16px;padding-left:22px}#instDlg li{margin:5px 0}#instDlg .go{display:block;text-align:center;text-decoration:none;font-weight:700;border-radius:9px;padding:12px;margin:0 0 12px;background:#1f6fc5;color:#fff}#instDlg small{display:block;margin-top:12px;color:#888;font-size:12px}#instDlg .go~button{background:#eef0f3;color:#333}#instDlg button{font:inherit;font-weight:700;border:0;border-radius:9px;padding:9px 20px;background:#1f6fc5;color:#fff;cursor:pointer}';
      document.head.appendChild(st);
      d = document.createElement('dialog'); d.id = 'instDlg'; document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target === d || e.target.closest('button')) d.close(); });
    }
    d.innerHTML = `<h3>${title}</h3><p>${lead}</p>${list.length ? `<ol>${list.map(x => `<li>${x}</li>`).join('')}</ol>` : ''}${extra}<button type="button">알겠어요</button>${foot}`;
    if (!d.open) d.showModal();
  }
  const waitAsk = ms => new Promise(r => { if (ask) return r(); waiters.push(r); setTimeout(r, ms); });
  const browser = () => (inApp ? '앱 안 화면 ' : '') + ((ua.match(/SamsungBrowser\/\d+|Whale\/\d+|EdgA?\/\d+|OPR\/\d+|Firefox\/\d+|CriOS\/\d+|Chrome\/\d+|Version\/\d+/) || ['알 수 없음'])[0]) + (ios ? ' 아이폰' : android ? ' 안드로이드' : '');
  async function install(k) {
    kind = k;
    if (cur() !== k) { ask = null; mf.href = k === 'board' ? 'board.webmanifest' : 'manifest.webmanifest'; await waitAsk(3500); }   // 설치할 앱을 바꾸면 브라우저가 설치 창을 다시 준비함
    else if (!ask) await waitAsk(1500);
    if (ask) {
      const p = ask; ask = null;
      try { await p.prompt(); await p.userChoice; return; } catch (e) {}
    }
    // 이 화면에서 바로 안 되면 알림판 화면을 열어 거기서 설치
    if (k === 'board' && !boardPage && !phone && /Chrome\//.test(ua)) { window.open('/board?install=1', '_blank'); return; }
    try { old = !!(navigator.getInstalledRelatedApps && (await Promise.race([navigator.getInstalledRelatedApps(), new Promise(r => setTimeout(() => r([]), 1000))])).length); } catch (e) {}
    const [lead, list] = steps();
    box(phone ? '📱 홈 화면에 넣기' : '🖥 바탕화면에 바로가기 만들기', lead, list, android && !chrome ? goChrome() : '', `<small>확인용: ${browser()}${old ? ' · 예전 앱 있음' : ''}</small>`);
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; waiters.forEach(r => r()); waiters = []; });
  window.addEventListener('appinstalled', () => {
    ask = null; done = true; btns().forEach(b => { if (kindOf(b) === kind) { b.hidden = true; b.style.display = 'none'; } }); redraw();
    box('✅ 설치했어요', phone ? '홈 화면의 파란 「알림판」을 누르면 바로 열려요.' : `바탕화면의 「${nm(kind)}」 아이콘을 두 번 누르면 바로 열려요. 바탕화면에 안 보이면 시작 메뉴에서 「${nm(kind)}」을 찾아보세요.`, []);
  });
  // 알림판 맨 위의 설치 단추 (app.html 의 bdInstHTML 이 물어봄)
  let done = false; const HIDEB = 'allthat-board-instbar', redraw = () => { if (typeof render === 'function') try { render(); } catch (e) {} };
  const hid = () => { try { return localStorage.getItem(HIDEB) === '1'; } catch (e) { return false; } };
  window.allthatInstall = { phone, show: () => !done && !isApp() && (!hid() || /[?&]install=1/.test(location.search)) };
  document.addEventListener('click', e => {
    if (e.target.closest('[data-instx]')) { try { localStorage.setItem(HIDEB, '1'); } catch (x) {} done = true; redraw(); return; }
    const b = e.target.closest('[data-install]'); if (b) install(kindOf(b));
  });
  // 휴대폰 웹판: 단추 줄은 옆으로 밀려 안 보이므로, 제목 줄 아래에 닫을 수 있는 얇은 띠로 보여 줌 (한 번 닫으면 다시 안 나옴)
  const head = document.querySelector('header'), HIDE = 'allthat-web-instbar';
  if (phone && head && document.getElementById('popVer')) {
    head.querySelectorAll('[data-install=board]').forEach(b => b.remove());
    const own = head.querySelector('[data-install]');
    let off = false; try { off = localStorage.getItem(HIDE) === '1'; } catch (e) {}
    if (!isApp() && !off && own) {
      const bar = document.createElement('div'); bar.id = 'instBar';
      bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 12px;background:#eaf3fc;color:#1c3d5a;font-size:14px';
      bar.innerHTML = '<span style="flex:1;min-width:0">홈 화면에 두면 바로 열 수 있어요</span><button type="button" aria-label="설치 안내 닫기" style="border:0;background:none;color:#1c3d5a;font-size:16px;padding:6px 8px;cursor:pointer">✕</button>';
      own.className = ''; own.style.cssText = 'font:inherit;font-weight:700;border:0;border-radius:8px;padding:7px 14px;background:#1f6fc5;color:#fff;cursor:pointer;white-space:nowrap';
      bar.insertBefore(own, bar.lastChild); head.after(bar);
      bar.lastChild.onclick = () => { bar.remove(); try { localStorage.setItem(HIDE, '1'); } catch (e) {} };
      window.addEventListener('appinstalled', () => bar.remove());
    } else if (own) own.remove();
  }
  paint(); redraw();
})();
