// The opening screen: the foundation's emblem video, once each time the app is opened (not on a
// reload or between pages). The app starts underneath meanwhile, so no loading time is added.
// A tap skips it, and it always leaves by itself, whether or not the video could play.
(function () {
  var box = document.getElementById('splash');
  if (!box) return;
  try {
    if (sessionStorage.getItem('splash-shown')) return;
    sessionStorage.setItem('splash-shown', '1');
  } catch (error) {
    return; // Blocked storage: it would come back on every reload.
  }
  // A family opening its request link goes straight to the form; automated tests go to the app.
  if (/^#\/apply/.test(location.hash) || navigator.webdriver) return;

  var gone = false;
  var bar = document.querySelector('meta[name="theme-color"]');
  var tint = function () { if (!gone && bar) bar.setAttribute('content', '#e6e2d9'); };

  function leave() {
    if (gone) return;
    gone = true;
    box.classList.add('leaving');
    if (window.syncThemeColor) window.syncThemeColor();
    setTimeout(function () { box.remove(); }, 400);
  }

  // Reduced motion, power saving (iPhone then refuses to autoplay) or a slow first download:
  // the finished emblem as a picture, for a moment.
  var still = false;
  function showStill() {
    if (still || gone) return;
    still = true;
    var img = new Image();
    img.alt = '';
    img.onload = function () { if (!gone) { box.replaceChildren(img); setTimeout(leave, 1400); } };
    img.onerror = leave;
    img.src = '/splash.webp';
    setTimeout(leave, 2500);
  }

  box.classList.add('on');
  tint();
  window.addEventListener('load', function () { setTimeout(tint, 0); });
  box.addEventListener('click', leave);
  setTimeout(leave, 7000);

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { showStill(); return; }

  var video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('disableremoteplayback', '');
  video.preload = 'auto';
  var slow = setTimeout(showStill, 1500);
  video.addEventListener('playing', function () { clearTimeout(slow); }, { once: true });
  video.addEventListener('ended', leave);
  video.addEventListener('error', function () { clearTimeout(slow); showStill(); });
  video.src = '/splash.mp4';
  box.appendChild(video);
  var started = video.play();
  if (started) started.catch(function () { clearTimeout(slow); showStill(); });
})();
