/* Портфолио: меню на телефоне, смена работ при прокрутке (следующая наезжает, прошлая гаснет),
   цвет текущей работы для «лампы» и меток, живые картинки, подсветка раздела в меню, «Скопировать» у контактов, форма заявки (если сайт собран с ней).
   Без JS сайт работает: работы идут стопкой экранов, контакты — обычные ссылки. */
(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Меню на телефоне ---------- */
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.getElementById('site-nav');
  const toggleText = toggle && toggle.querySelector('.menu-toggle__text');

  function setMenu(open) {
    if (!toggle || !nav) return;
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    if (toggleText) toggleText.textContent = open ? 'Закрыть' : 'Меню';
  }

  if (toggle && nav) {
    toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        toggle.focus();
      }
    });
  }

  /* ---------- Работы: смена при прокрутке ---------- */
  const stack = document.querySelector('.stack');
  const panels = Array.from(document.querySelectorAll('.panel'));
  const cards = panels.map((panel) => panel.querySelector('.work__card'));
  const rail = document.querySelector('.rail');
  const ticks = Array.from(document.querySelectorAll('.rail__tick'));
  const houseGlow = getComputedStyle(root).getPropertyValue('--glow').trim() || '#e3c68f';

  const navLinks = Array.from(document.querySelectorAll('.site-nav__link'));
  const navTargets = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  let activeWork = -2;
  let activeSection = null;
  let frameRequested = false;

  function updateCards(viewport) {
    const animate = !reduceMotion.matches;
    for (let i = 0; i < panels.length - 1; i += 1) {
      const card = cards[i];
      if (!card) continue;
      if (!animate) {
        card.style.transform = '';
        card.style.removeProperty('--dim');
        continue;
      }
      // p: 0 — следующая работа ещё внизу, 1 — она закрыла экран целиком
      const nextTop = panels[i + 1].getBoundingClientRect().top;
      const p = Math.min(1, Math.max(0, 1 - nextTop / viewport));
      card.style.transform = p > 0
        ? `translate3d(0, ${(-2.5 * p).toFixed(2)}vh, 0) scale(${(1 - 0.08 * p).toFixed(4)})`
        : '';
      card.style.setProperty('--dim', (p * 0.72).toFixed(3));
      card.style.willChange = p > 0 && p < 1 ? 'transform' : '';
    }
  }

  function updateActive(viewport) {
    let index = -1;
    if (stack) {
      const box = stack.getBoundingClientRect();
      if (box.top < viewport * 0.5 && box.bottom > viewport * 0.5) {
        panels.forEach((panel, i) => {
          if (panel.getBoundingClientRect().top <= viewport * 0.5) index = i;
        });
      }
    }
    if (index === activeWork) return;
    activeWork = index;
    ticks.forEach((tick, i) => {
      if (i === index) tick.setAttribute('aria-current', 'true');
      else tick.removeAttribute('aria-current');
    });
    if (rail) rail.classList.toggle('is-on', index >= 0);
    const glow = index >= 0 ? panels[index].dataset.glow : houseGlow;
    root.style.setProperty('--glow', glow || houseGlow);
    updateLive();
  }

  function updateNav(viewport) {
    let current = null;
    navTargets.forEach((target) => {
      if (target.getBoundingClientRect().top <= viewport * 0.4) current = target;
    });
    if (current === activeSection) return;
    activeSection = current;
    navLinks.forEach((link) => {
      if (current && link.getAttribute('href') === `#${current.id}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  /* ---------- Живые картинки ----------
     Ролик-петля лежит ровно поверх картинки. Движется только та работа, что сейчас на экране: остальные стоят.
     Не включаем, если человек просит меньше движения или экономит трафик; телефон не дал включить — остаётся картинка. */
  const phoneView = window.matchMedia('(max-width: 56.24em) and (max-aspect-ratio: 4/5)');   // то же условие, что у <source> в разметке
  const saveTraffic = Boolean(navigator.connection && navigator.connection.saveData);
  const liveBoxes = panels.map((panel) => panel.querySelector('.work__media[data-live]'));
  let liveReady = false;      // первый экран: сначала картинка и «свет», движение — после загрузки
  let liveStopped = false;    // остановил посетитель

  const pauseLabel = () => (liveStopped ? 'Включить движение на картинках' : 'Остановить движение на картинках');

  function setStopped(stop) {
    liveStopped = stop;
    root.classList.toggle('is-still', stop);
    document.querySelectorAll('.work__pause .visually-hidden').forEach((text) => { text.textContent = pauseLabel(); });
    updateLive();
  }

  function addPause(box) {
    if (!box || !box.dataset.live || box.querySelector('.work__pause')) return;
    const button = document.createElement('button');
    const label = document.createElement('span');
    button.type = 'button';
    button.className = 'work__pause';
    label.className = 'visually-hidden';
    label.textContent = pauseLabel();
    button.append(label);
    button.addEventListener('click', () => setStopped(!liveStopped));
    box.append(button);
  }

  function liveVideo(index) {
    const box = liveBoxes[index];
    if (!box || !box.dataset.live) return null;
    const src = `${box.dataset.live}${phoneView.matches ? '-m' : ''}.mp4`;
    const old = box.querySelector('video');
    if (old && old.getAttribute('src') === src) return old;
    if (old) old.remove();
    const video = document.createElement('video');
    video.muted = true;
    video.defaultMuted = true;   // атрибут muted в разметке: без него Safari может не дать автозапуск
    video.loop = true;
    video.playsInline = true;
    video.disablePictureInPicture = true;
    video.preload = 'auto';
    video.tabIndex = -1;
    video.setAttribute('aria-hidden', 'true');
    video.setAttribute('src', src);
    const show = () => {
      video.classList.add('is-on');
      addPause(box);
    };
    // показываем, только когда браузер нарисовал кадр: до этого на экране картинка, чёрного прямоугольника нет
    video.addEventListener('playing', () => {
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(show);
      else show();
    });
    video.addEventListener('error', () => { video.remove(); delete box.dataset.live; });
    box.append(video);
    return video;
  }

  function updateLive() {
    const run = liveReady && !liveStopped && !saveTraffic && !reduceMotion.matches && !document.hidden;
    liveBoxes.forEach((box, i) => {
      const video = box && box.querySelector('video');
      if (video && !(run && i === activeWork)) video.pause();
      if (video && document.hidden) video.classList.remove('is-on');
    });
    // остановили на одной работе — кнопка «включить» есть и на следующих
    if (liveStopped && activeWork >= 0) addPause(liveBoxes[activeWork]);
    if (!run || activeWork < 0) return;
    const current = activeWork;
    const started = liveVideo(current)?.play();
    // следующая работа подгружается заранее — к её приходу ролик уже готов
    if (started) started.then(() => { if (current === activeWork) liveVideo(current + 1); }, () => {});
  }

  window.addEventListener('load', () => { window.setTimeout(() => { liveReady = true; updateLive(); }, 1200); });
  document.addEventListener('visibilitychange', updateLive);
  phoneView.addEventListener?.('change', updateLive);
  reduceMotion.addEventListener?.('change', updateLive);

  function onFrame() {
    frameRequested = false;
    const viewport = window.innerHeight || 1;
    updateCards(viewport);
    updateActive(viewport);
    updateNav(viewport);
  }

  function requestFrame() {
    if (frameRequested) return;
    frameRequested = true;
    window.requestAnimationFrame(onFrame);
  }

  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', requestFrame);
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', requestFrame);
  requestFrame();

  /* ---------- Контакты: скопировать адрес ---------- */
  const copyStatus = document.getElementById('copy-status');
  document.querySelectorAll('.way__copy').forEach((button) => {
    const address = button.parentElement.querySelector('.way__id');
    const label = button.innerHTML;
    let timer = 0;
    button.addEventListener('click', async () => {
      let done = true;
      try {
        await navigator.clipboard.writeText(address.textContent.trim());
      } catch {
        // браузер не дал доступ к буферу: выделяем адрес, чтобы его можно было скопировать самому
        window.getSelection().selectAllChildren(address);
        done = document.execCommand('copy');
      }
      button.classList.toggle('is-done', done);
      button.textContent = done ? 'Скопировано' : 'Выделено';
      if (copyStatus) copyStatus.textContent = `${button.textContent}: ${address.textContent.trim()}`;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.innerHTML = label;
        button.classList.remove('is-done');
        if (copyStatus) copyStatus.textContent = '';
      }, 2400);
    });
  });

  /* ---------- Форма заявки ---------- */
  const form = document.querySelector('.lead-form');
  if (!form) return;

  const startedAt = Date.now();
  const statusBox = form.querySelector('.lead-form__status');
  const submitButton = form.querySelector('.lead-form__submit');
  const nameInput = form.elements.namedItem('name');
  const contactInput = form.elements.namedItem('contact');
  const consentInput = form.elements.namedItem('consent');
  const trapInput = form.elements.namedItem('website');

  function setStatus(kind, text) {
    statusBox.className = `lead-form__status${kind ? ` is-${kind}` : ''}`;
    statusBox.textContent = text;
  }

  function markField(input, isBad) {
    const error = document.getElementById(`${input.id}-err`);
    input.setAttribute('aria-invalid', String(isBad));
    if (!error) return;
    error.hidden = !isBad;
    const described = (input.getAttribute('aria-describedby') || '').split(' ').filter((id) => id && id !== error.id);
    if (isBad) described.push(error.id);
    if (described.length) input.setAttribute('aria-describedby', described.join(' '));
    else input.removeAttribute('aria-describedby');
  }

  function validate() {
    const checks = [
      [nameInput, nameInput.value.trim().length >= 2],
      [contactInput, contactInput.value.trim().length >= 5],
      [consentInput, consentInput.checked],
    ];
    let firstBad = null;
    checks.forEach(([input, ok]) => {
      markField(input, !ok);
      if (!ok && !firstBad) firstBad = input;
    });
    return firstBad;
  }

  let triedOnce = false;
  form.addEventListener('input', () => { if (triedOnce) validate(); });
  form.addEventListener('change', () => { if (triedOnce) validate(); });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    triedOnce = true;
    const firstBad = validate();
    if (firstBad) {
      firstBad.focus();
      setStatus('err', 'Проверьте отмеченные поля.');
      return;
    }
    // боты заполняют скрытое поле — им молча «успех», заявка никуда не уходит
    if (trapInput && trapInput.value) {
      form.reset();
      setStatus('ok', 'Спасибо! Заявка отправлена.');
      return;
    }

    const endpoint = form.dataset.endpoint;
    if (!endpoint) {
      setStatus('warn', 'Форма пока не подключена. Напишите, пожалуйста, на почту: kirill050220078@gmail.com.');
      return;
    }

    submitButton.disabled = true;
    setStatus('', 'Отправляю…');
    // слишком быстрая отправка похожа на бота: человека просто подождём (сервер тоже смотрит elapsed)
    const elapsed = Date.now() - startedAt;
    if (elapsed < 2500) await new Promise((resolve) => { setTimeout(resolve, 2500 - elapsed); });
    try {
      const body = new FormData(form);
      body.append('elapsed', String(Date.now() - startedAt));
      const response = await fetch(endpoint, { method: 'POST', body, headers: { Accept: 'application/json' } });
      if (response.status === 429) {
        setStatus('err', 'Слишком много заявок подряд. Попробуйте через 10 минут или напишите на почту: kirill050220078@gmail.com.');
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      form.reset();
      triedOnce = false;
      setStatus('ok', 'Спасибо! Заявка у меня — отвечу по контакту, который вы оставили.');
    } catch (error) {
      setStatus('err', 'Не получилось отправить. Напишите, пожалуйста, на почту: kirill050220078@gmail.com.');
    } finally {
      submitButton.disabled = false;
    }
  });
})();
