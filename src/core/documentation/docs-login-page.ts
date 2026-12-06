const SLIDES = [
  { file: 'bg-1.jpg', caption: 'Điều trị da bằng thiết bị chuyên dụng' },
  { file: 'bg-2.jpg', caption: 'Tư vấn cùng bác sĩ da liễu' },
  { file: 'bg-3.jpg', caption: 'Phòng điều trị chuẩn chuyên khoa' },
  { file: 'bg-4.jpg', caption: 'Liệu trình chăm sóc da mặt' },
];


/** Served as /api/docs/login-assets/login.js so the page works under a strict script-src 'self' CSP. */
export const DOCS_LOGIN_SCRIPT = `(function(){
  var form=document.getElementById('form'),pw=document.getElementById('pw'),go=document.getElementById('go'),
      label=document.getElementById('label'),msg=document.getElementById('msg'),msgText=document.getElementById('msgText'),
      field=document.getElementById('field'),eye=document.getElementById('eye');

  /* background slideshow */
  var slides=[].slice.call(document.querySelectorAll('.slide')),dots=[].slice.call(document.querySelectorAll('.dots i')),
      cap=document.getElementById('cap'),captions=${JSON.stringify(SLIDES.map((s) => s.caption))},cur=0;
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(n){
    slides[cur].classList.remove('on');dots[cur].classList.remove('on');
    cur=n;
    var s=slides[cur];s.classList.remove('on');void s.offsetWidth;s.classList.add('on');dots[cur].classList.add('on');
    cap.classList.add('swap');setTimeout(function(){cap.textContent=captions[cur];cap.classList.remove('swap')},320);
  }
  if(!reduce&&slides.length>1){setInterval(function(){show((cur+1)%slides.length)},6500)}

  /* form */
  /* Text input masked via CSS so browsers do not offer saved logins for other
     accounts. Browsers without -webkit-text-security fall back to a password input. */
  var canMask=window.CSS&&CSS.supports&&(CSS.supports('-webkit-text-security','disc')||CSS.supports('text-security','disc'));
  if(!canMask){pw.type='password';pw.setAttribute('autocomplete','new-password');pw.classList.remove('mask')}
  eye.addEventListener('click',function(){
    var hidden=canMask?!pw.classList.contains('reveal'):pw.type==='password';
    if(canMask){pw.classList.toggle('reveal',hidden)}else{pw.type=hidden?'text':'password'}
    eye.textContent=hidden?'Ẩn':'Hiện';pw.focus();
  });
  pw.addEventListener('input',function(){field.classList.remove('err');msg.classList.remove('show')});
  function fail(text){
    go.disabled=false;go.classList.remove('loading');label.textContent='Đăng nhập';
    msgText.textContent=text;msg.classList.add('show');
    field.classList.remove('err');void field.offsetWidth;field.classList.add('err');
    pw.focus();pw.select();
  }
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var value=pw.value.trim();
    if(!value){fail('Vui lòng nhập mật khẩu.');return}
    go.disabled=true;go.classList.add('loading');label.textContent='Đang xác thực…';
    fetch('/api/docs/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:value})})
      .then(function(r){
        if(r.ok){
          go.classList.remove('loading');go.classList.add('ok');label.textContent='Đã xác thực';
          setTimeout(function(){document.body.classList.add('leaving')},420);
          setTimeout(function(){location.replace('/api/docs/')},900);
          return;
        }
        fail(r.status===429?'Bạn đã thử quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.':'Mật khẩu không chính xác.');
      })
      .catch(function(){fail('Không kết nối được máy chủ. Vui lòng thử lại.')});
  });
})();
`;

export function renderDocsLoginPage(version: string): string {
  const slideDivs = SLIDES.map(
    (s, i) =>
      `<div class="slide${i === 0 ? ' on' : ''}" style="background-image:url(/api/docs/login-assets/${s.file})"></div>`,
  ).join('');
  const dots = SLIDES.map((_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#0b2340">
<title>Đăng nhập · Tài liệu API DermaHealth</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
  :root{--blue:#0a84ff;--danger:#ff6b61;--ok:#30d158;--ease:cubic-bezier(.22,.8,.24,1)}
  html,body{height:100%}
  body{
    font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Helvetica Neue","Segoe UI",Inter,Arial,sans-serif;
    color:#fff;background:#0b2340;overflow:hidden;-webkit-font-smoothing:antialiased;font-size:16px;
  }

  /* ---------- Photo background ---------- */
  .bg{position:fixed;inset:0;z-index:0;background:linear-gradient(160deg,#16406b,#0b2340 60%,#07162b)}
  .slide{position:absolute;inset:-3%;background-size:cover;background-position:center;opacity:0;
    transition:opacity 1.6s ease;will-change:opacity,transform}
  .slide.on{opacity:1;animation:kb 14s ease-out both}
  @keyframes kb{from{transform:scale(1.06) translate3d(0,0,0)}to{transform:scale(1.15) translate3d(-1.2%,-1%,0)}}
  .veil{position:absolute;inset:0;
    background:
      radial-gradient(ellipse 80% 60% at 50% 45%,rgba(8,24,48,.12),rgba(8,24,48,.55) 100%),
      linear-gradient(180deg,rgba(6,18,38,.42),rgba(6,18,38,.18) 40%,rgba(6,18,38,.58))}

  /* ---------- Liquid glass ---------- */
  .glass{
    position:relative;
    background:linear-gradient(145deg,rgba(255,255,255,.26),rgba(255,255,255,.09) 55%,rgba(255,255,255,.15));
    -webkit-backdrop-filter:blur(30px) saturate(190%) brightness(1.06);
    backdrop-filter:blur(30px) saturate(190%) brightness(1.06);
    box-shadow:
      inset 0 1px 1px rgba(255,255,255,.6),
      inset 0 -1px 1px rgba(255,255,255,.14),
      inset 0 0 22px rgba(255,255,255,.07),
      0 30px 70px -22px rgba(0,10,30,.6),
      0 2px 10px rgba(0,10,30,.18);
  }
  .glass::before{ /* specular rim light */
    content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;
    background:linear-gradient(140deg,rgba(255,255,255,.85),rgba(255,255,255,.08) 35%,rgba(255,255,255,.04) 65%,rgba(255,255,255,.55));
    -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
    -webkit-mask-composite:xor;mask-composite:exclude;
  }

  /* ---------- Layout ---------- */
  .stage{position:relative;z-index:1;height:100%;display:flex;align-items:center;justify-content:center;padding:96px 20px 90px}

  .topbar{position:fixed;z-index:2;top:max(18px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);
    display:flex;align-items:center;gap:10px;padding:8px 18px 8px 8px;border-radius:999px;
    animation:drop .8s .1s var(--ease) both}
  .topbar .logo{width:30px;height:30px;border-radius:50%;background:#fff;display:grid;place-items:center}
  .topbar .logo svg{width:16px;height:16px}
  .topbar b{font-size:14.5px;font-weight:600;letter-spacing:.005em}
  .topbar span{font-size:12px;color:rgba(255,255,255,.7);padding-left:10px;margin-left:2px;border-left:1px solid rgba(255,255,255,.28)}

  .card{width:100%;max-width:410px;padding:34px 30px 28px;border-radius:38px;animation:rise .9s .2s var(--ease) both}
  .icon{width:60px;height:60px;margin:0 auto 18px;border-radius:19px;display:grid;place-items:center;
    background:linear-gradient(160deg,rgba(255,255,255,.95),rgba(220,238,255,.8));
    box-shadow:0 10px 26px -8px rgba(0,20,60,.55),inset 0 1px 0 #fff}
  .icon svg{width:30px;height:30px}
  h1{text-align:center;font-size:27px;font-weight:700;letter-spacing:-.022em;text-shadow:0 1px 14px rgba(0,15,40,.35)}
  .sub{margin:9px auto 26px;max-width:300px;text-align:center;font-size:14.5px;line-height:1.5;color:rgba(255,255,255,.8);text-shadow:0 1px 10px rgba(0,15,40,.3)}

  .field{position:relative;border-radius:18px;
    background:rgba(255,255,255,.14);
    box-shadow:inset 0 0 0 1px rgba(255,255,255,.28),inset 0 2px 6px rgba(0,15,40,.12);
    transition:background .25s,box-shadow .25s}
  .field:focus-within{background:rgba(255,255,255,.22);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.85),0 0 0 4px rgba(255,255,255,.14)}
  .field.err{box-shadow:inset 0 0 0 1.5px var(--danger),0 0 0 4px rgba(255,107,97,.2);animation:nudge .4s cubic-bezier(.36,.07,.19,.97)}
  .field svg.lock{position:absolute;left:16px;top:50%;width:19px;height:19px;margin-top:-9.5px;stroke:rgba(255,255,255,.75);pointer-events:none}
  input{width:100%;height:56px;padding:0 74px 0 46px;border:0;outline:0;background:transparent;font:inherit;font-size:17px;color:#fff;letter-spacing:.01em}
  input.mask:not(.reveal){-webkit-text-security:disc;text-security:disc}
  input:-webkit-autofill{-webkit-text-fill-color:#fff;transition:background-color 99999s}
  input::placeholder{color:rgba(255,255,255,.55)}
  .toggle{position:absolute;right:8px;top:10px;height:36px;padding:0 13px;border:0;border-radius:999px;background:rgba(255,255,255,.16);
    font:inherit;font-size:13px;font-weight:600;color:#fff;cursor:pointer;transition:background .2s}
  .toggle:hover{background:rgba(255,255,255,.28)}

  .msg{display:flex;gap:7px;align-items:flex-start;max-height:0;overflow:hidden;opacity:0;font-size:13.5px;line-height:1.45;color:#ffd4d0;
    transition:max-height .25s,opacity .25s,margin .25s}
  .msg.show{max-height:52px;opacity:1;margin-top:12px}
  .msg svg{flex:none;width:16px;height:16px;margin-top:1px;stroke:var(--danger)}

  button.go{
    position:relative;overflow:hidden;width:100%;height:56px;margin-top:18px;border:0;border-radius:999px;cursor:pointer;
    font:inherit;font-size:17px;font-weight:600;color:#fff;letter-spacing:.005em;
    background:linear-gradient(180deg,rgba(64,160,255,.95),rgba(10,110,235,.95));
    box-shadow:inset 0 1px 1px rgba(255,255,255,.65),inset 0 -2px 6px rgba(0,60,160,.35),0 14px 30px -10px rgba(10,132,255,.85);
    display:flex;align-items:center;justify-content:center;gap:10px;
    transition:transform .2s var(--ease),filter .2s,box-shadow .2s;
  }
  button.go:hover{filter:brightness(1.08);transform:translateY(-1px)}
  button.go:active{transform:scale(.975)}
  button.go:disabled{cursor:progress;filter:none;transform:none}
  button.go::after{content:"";position:absolute;top:0;left:-60%;width:40%;height:100%;
    background:linear-gradient(100deg,transparent,rgba(255,255,255,.4),transparent);transform:skewX(-20deg);animation:sheen 5s 1.6s infinite}
  .spin{display:none;width:19px;height:19px;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:rot .7s linear infinite}
  .tick{display:none;width:21px;height:21px}
  button.loading .spin{display:block}
  button.ok{background:linear-gradient(180deg,rgba(72,214,110,.96),rgba(30,170,76,.96));
    box-shadow:inset 0 1px 1px rgba(255,255,255,.65),0 14px 30px -10px rgba(48,209,88,.8)}
  button.ok .spin{display:none}button.ok .tick{display:block}

  .note{margin-top:20px;text-align:center;font-size:12.5px;line-height:1.55;color:rgba(255,255,255,.72)}

  .caption{position:fixed;z-index:2;left:50%;bottom:max(22px,env(safe-area-inset-bottom));transform:translateX(-50%);
    display:flex;align-items:center;gap:14px;padding:11px 20px;border-radius:999px;max-width:calc(100% - 32px);
    animation:rise .9s .5s var(--ease) both}
  .caption .dots{display:flex;gap:6px}
  .caption .dots i{width:6px;height:6px;border-radius:99px;background:rgba(255,255,255,.4);transition:width .5s var(--ease),background .5s}
  .caption .dots i.on{width:20px;background:#fff}
  #cap{font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .35s,transform .35s}
  #cap.swap{opacity:0;transform:translateY(5px)}

  body.leaving .stage,body.leaving .topbar,body.leaving .caption{animation:leave .45s ease forwards}
  body.leaving .bg{transition:filter .6s,transform .6s;filter:blur(8px);transform:scale(1.03)}

  @keyframes rise{from{opacity:0;transform:translateY(24px) scale(.97)}to{opacity:1;transform:none}}
  @keyframes drop{from{opacity:0;transform:translate(-50%,-16px)}to{opacity:1;transform:translate(-50%,0)}}
  @keyframes nudge{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}
  @keyframes sheen{55%,100%{left:140%}}
  @keyframes rot{to{transform:rotate(360deg)}}
  @keyframes leave{to{opacity:0;transform:scale(.98)}}

  @media (max-width:520px){
    .stage{padding:84px 14px 84px}
    .card{padding:28px 20px 22px;border-radius:32px}
    .topbar span{display:none}
  }
  @media (prefers-reduced-motion:reduce){
    .slide.on{animation:none;transform:scale(1.04)}
    *,*::before,*::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important}
  }
</style>
</head>
<body>
<div class="bg" aria-hidden="true">${slideDivs}<div class="veil"></div></div>

<div class="topbar glass">
  <div class="logo"><svg viewBox="0 0 24 24" fill="none"><path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5V3Z" fill="#0b2340"/></svg></div>
  <b>DermaHealth</b><span>API v${version}</span>
</div>

<main class="stage">
  <section class="card glass">
    <div class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="#0b4f9c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><path d="M12 14.5v2.5"/></svg></div>
    <h1>Tài liệu API</h1>
    <p class="sub">Khu vực dành cho đội ngũ kỹ thuật được cấp quyền. Nhập mật khẩu để tiếp tục.</p>

    <form id="form" autocomplete="off" novalidate>
      <div class="field" id="field">
        <svg class="lock" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>
        <input id="pw" class="mask" type="text" name="docs-access-key" placeholder="Mật khẩu" autofocus autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other" aria-label="Mật khẩu">
        <button type="button" class="toggle" id="eye" aria-label="Hiện hoặc ẩn mật khẩu">Hiện</button>
      </div>
      <div class="msg" id="msg" role="alert">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>
        <span id="msgText"></span>
      </div>
      <button class="go" id="go" type="submit">
        <span class="spin"></span>
        <svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
        <span id="label">Đăng nhập</span>
      </button>
    </form>

    <p class="note">Phiên truy cập có hiệu lực trong 12 giờ.<br>Không chia sẻ mật khẩu ngoài đội ngũ được phân quyền.</p>
  </section>
</main>

<div class="caption glass"><div class="dots">${dots}</div><span id="cap">${SLIDES[0].caption}</span></div>

<script src="/api/docs/login-assets/login.js?v=${version}" defer></script>
</body>
</html>`;
}
