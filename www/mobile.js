/* CHRONOSx mobile layer. Loaded after renderer.js; adds navigation,
   touch controls and on-phone backups. */
(function () {
  const Cap = window.Capacitor;
  const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const FS = window.capacitorFilesystemPluginCapacitor?.Filesystem;
  const Share = window.capacitorShare?.Share;
  const AppPlugin = window.capacitorApp?.App;
  const Clip = window.capacitorClipboard?.Clipboard;

  /* ---------- navigation ---------- */
  let view = 'today';
  const TITLES = { mirror: 'Mirror', settings: 'Settings' };

  function drawerOpen() { return $('analysisDrawer').classList.contains('open'); }

  function showView(next) {
    view = next;
    closeHourSheet();
    if (view !== next) cancelRange();
    if (next === 'mirror') {
      if (!drawerOpen() && window.toggleAnalysisDrawer) window.toggleAnalysisDrawer();
    } else {
      if (drawerOpen() && window.toggleAnalysisDrawer) window.toggleAnalysisDrawer();
      document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + next));
    }
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.view === next));
    $('settingsBtn').classList.toggle('active', next === 'settings');
    document.body.dataset.view = next;
    $('appbarTitle').textContent = TITLES[next] || '';
  }

  document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));
  $('settingsBtn').addEventListener('click', () => showView(view === 'settings' ? 'today' : 'settings'));

  const openTab = window.openAnalysisTab;
  if (openTab) window.openAnalysisTab = tab => { showView('mirror'); openTab(tab); };

  /* ---------- hour grid shape ---------- */
  window.applyGridShape = function () {
    const root = document.documentElement.style;
    const wide = gridShape === '6x4';
    root.setProperty('--grid-cols', wide ? 6 : 4);
    root.setProperty('--grid-rows', wide ? 4 : 6);
    $('gridShapeLabel').textContent = wide ? '6×4' : '4×6';
  };
  window.applyGridShape();

  /* ---------- touch: slide to fill, tap for one hour, hold for options ---------- */
  const grid = $('hourGrid');
  const HOLD_MS = 450;
  let hold = null;
  let blockTapUntil = 0;

  const cellAt = (x, y) => document.elementFromPoint(x, y)?.closest('#hourGrid .hour-cell');
  const cellFor = h => grid.querySelector(`.hour-cell[data-hour="${h}"]`);
  const hoursFor = () => allData[dateKey(selectedDate)] || {};

  function mark(h) {
    hold.hours.add(h);
    cellFor(h)?.classList.add('drag-paint');
  }
  function endHold() {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold = null;
    grid.classList.remove('erasing');
    grid.querySelectorAll('.drag-paint').forEach(c => c.classList.remove('drag-paint'));
  }

  grid.addEventListener('pointerdown', e => {
    const cell = e.target.closest('.hour-cell');
    if (!cell) return;
    endHold();
    const h = Number(cell.dataset.hour);
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY,
      origin: h, hours: new Set([h]), sliding: false, held: false };
    hold.timer = setTimeout(() => { hold.held = true; navigator.vibrate?.(15); cellFor(h)?.classList.add('drag-paint'); }, HOLD_MS);
  });

  document.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id) return;
    if (!hold.sliding) {
      if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 8) return;
      hold.sliding = true;
      cancelRange();
      clearTimeout(hold.timer);
      /* starting on the chosen activity erases it instead */
      hold.erase = hoursFor()[hold.origin] === selectedActivity;
      grid.classList.toggle('erasing', hold.erase);
      grid.style.setProperty('--paint', getColor(selectedActivity));
      mark(hold.origin);
    }
    /* sample along the path so a fast swipe does not skip boxes */
    const dx = e.clientX - hold.lastX, dy = e.clientY - hold.lastY;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12));
    for (let i = 1; i <= steps; i++) {
      const cell = cellAt(hold.lastX + dx * i / steps, hold.lastY + dy * i / steps);
      if (cell) mark(Number(cell.dataset.hour));
    }
    hold.lastX = e.clientX;
    hold.lastY = e.clientY;
  });

  /* without this a quick slide counts as a fling and Android swallows the next tap (e.g. Undo) */
  grid.addEventListener('touchmove', e => { if (hold) e.preventDefault(); }, { passive: false });
  grid.addEventListener('contextmenu', e => e.preventDefault());

  document.addEventListener('pointerup', e => {
    if (!hold || e.pointerId !== hold.id) return;
    const done = hold;
    endHold();
    if (done.sliding && done.hours.size > 1) {
      blockTapUntil = Date.now() + 400;
      fill([...done.hours], done.erase);
    } else if (done.held && !done.sliding) {
      blockTapUntil = Date.now() + 400;
      cancelRange();
      openHourSheet(done.origin);
    }                                        /* otherwise the cell's click handles the tap */
  });
  document.addEventListener('pointercancel', endHold);

  function fill(hours, erase) {
    if (!guardPastEdit()) return;
    const key = dateKey(selectedDate);
    const before = JSON.stringify(allData[key] || {});
    const day = allData[key] || (allData[key] = {});
    let count = 0;
    hours.forEach(h => {
      if (erase) { if (day[h] === selectedActivity) { delete day[h]; count++; } }
      else { day[h] = selectedActivity; count++; }
    });
    if (!Object.keys(day).length) delete allData[key];
    saveAll(); renderGrid();
    $('toastContainer').replaceChildren();          /* one message at a time */
    showUndo(`${erase ? 'Cleared' : 'Logged'} ${count}h ${getEmoji(selectedActivity)}`, () => {
      const old = JSON.parse(before);
      if (Object.keys(old).length) allData[key] = old; else delete allData[key];
      saveAll(); renderGrid();
    }, 4000);
  }

  /* tasks and blocks are not part of this app; their stored data is left alone for backups */
  showBlockHues = false;
  window.getTimedTaskHours = () => Array.from({ length: 24 }, () => []);

  /* ---------- start and end: tap the first hour, then the last ---------- */
  const RANGE_KEY = 'chronos_mobile_range';
  let rangeMode = localStorage.getItem(RANGE_KEY) === '1';
  let pending = null;                         /* { day, hour } of the first tap */

  function markStart() {
    grid.querySelectorAll('.range-start').forEach(c => c.classList.remove('range-start'));
    if (pending && pending.day !== dateKey(selectedDate)) pending = null;
    if (pending) cellFor(pending.hour)?.classList.add('range-start');
    const hint = !rangeMode ? 'Pick an activity, then slide or tap'
      : pending ? `Start ${String(pending.hour).padStart(2, '0')}:00. Now tap the last hour` : 'Tap the first hour, then the last';
    if ($('todayHint').textContent !== hint) $('todayHint').textContent = hint;
  }
  function cancelRange() { pending = null; markStart(); }
  function showRangeMode() {
    $('rangeBtn').textContent = `⇥ Start–End: ${rangeMode ? 'ON' : 'OFF'}`;
    $('rangeBtn').classList.toggle('on', rangeMode);
    $('rangeBtn').setAttribute('aria-pressed', String(rangeMode));
    cancelRange();
  }
  $('rangeBtn').addEventListener('click', () => {
    rangeMode = !rangeMode;
    saveTextToStorage(RANGE_KEY, rangeMode ? '1' : '0');
    showRangeMode();
  });
  /* capture phase: runs before the box (or half box) logs a single hour */
  grid.addEventListener('click', e => {
    const cell = e.target.closest('.hour-cell');
    if (!rangeMode || !cell) return;
    e.stopPropagation();
    if (Date.now() < blockTapUntil) return;
    const h = Number(cell.dataset.hour);
    if (pending && pending.day !== dateKey(selectedDate)) pending = null;
    if (!pending) { pending = { day: dateKey(selectedDate), hour: h }; markStart(); return; }
    const from = Math.min(pending.hour, h), to = Math.max(pending.hour, h);
    const erase = hoursFor()[pending.hour] === selectedActivity;
    cancelRange();
    fill(Array.from({ length: to - from + 1 }, (_, i) => from + i), erase);
  }, true);
  /* the grid is redrawn on day changes and once a minute */
  new MutationObserver(markStart).observe(grid, { childList: true });
  showRangeMode();

  /* ---------- per-hour menu (replaces hover text, Shift+click and double-click) ---------- */
  const sheet = document.createElement('div');
  sheet.className = 'modal-overlay';
  sheet.id = 'hourSheet';
  sheet.innerHTML = '<div class="modal-card"><div class="modal-header"><h3></h3><button class="modal-close" aria-label="Close">✕</button></div><div class="modal-body"></div></div>';
  document.body.appendChild(sheet);
  function closeHourSheet() { sheet.classList.remove('open'); }
  /* the finger that opened the menu must not press whatever appears under it */
  sheet.addEventListener('click', e => {
    if (Date.now() < blockTapUntil) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  sheet.addEventListener('click', e => {
    if (e.target === sheet || e.target.closest('.modal-close')) closeHourSheet();
  });

  function openHourSheet(h) {
    const label = String(h).padStart(2, '0') + ':00';
    sheet.querySelector('h3').textContent = label;
    const body = sheet.querySelector('.modal-body');
    body.innerHTML = '';
    const act = getActivity(selectedActivity);
    const name = act ? `${act.emoji} ${act.label}` : selectedActivity;
    const add = (text, fn) => {
      const b = document.createElement('button');
      b.className = 'sheet-btn';
      b.textContent = text;
      b.onclick = () => { closeHourSheet(); fn(); };
      body.appendChild(b);
    };
    add(`Log whole hour as ${name}`, () => {
      if (!guardPastEdit()) return;
      const key = dateKey(selectedDate);
      if (!allData[key]) allData[key] = {};
      allData[key][h] = selectedActivity;
      saveAll(); renderGrid();
    });
    add(`First half: ${name}`, () => handleHalfClick(h, 'a'));
    add(`Second half: ${name}`, () => handleHalfClick(h, 'b'));
    add('Split / merge hour', () => handleSplitToggle(h));
    add('Clear hour', () => deleteHour(h));
    sheet.classList.add('open');
  }

  /* ---------- backup ---------- */
  const backupJson = () => JSON.stringify(getFullBackupObject(), null, 2);

  async function shareBackup() {
    const name = `chronos_backup_${dateKey(new Date())}.json`;
    try {
      if (!native) {
        const url = URL.createObjectURL(new Blob([backupJson()], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
        return;
      }
      const file = await FS.writeFile({ path: name, data: backupJson(), directory: 'CACHE', encoding: 'utf8' });
      await Share.share({ title: name, files: [file.uri] });
    } catch (err) {
      if (!/cancel/i.test(err?.message || '')) showToast('Export failed: ' + (err?.message || err), 'warning', 5000);
    }
  }

  let autoTimer = null;
  async function writeAutoBackup() {
    /* an empty app (fresh install) must never overwrite a real backup */
    if (!native || !FS || !Object.keys(allData).length) return;
    const path = `CHRONOSx/chronos_auto_${dateKey(new Date())}.json`;
    for (const directory of ['DOCUMENTS', 'DATA']) {
      try {
        await FS.writeFile({ path, data: backupJson(), directory, encoding: 'utf8', recursive: true });
        $('autoBackupNote').textContent = directory === 'DOCUMENTS'
          ? `Automatic backup: Documents/${path}`
          : 'Automatic backup is stored inside the app only. Use Export to keep a copy elsewhere.';
        return;
      } catch (err) { console.warn('Auto backup failed', directory, err); }
    }
  }
  function autoBackup() { clearTimeout(autoTimer); autoTimer = setTimeout(writeAutoBackup, 500); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) writeAutoBackup(); });

  async function readClipboard() {
    if (native && Clip) return (await Clip.read()).value || '';
    return navigator.clipboard.readText();
  }

  /* ---------- hover-only chart tooltips: show them on tap ---------- */
  $('analysisDrawer').addEventListener('click', e => {
    if (e.target.closest('button, select, input, label, summary')) return;
    const el = e.target.closest('[title]');
    if (el && el.title) showToast(el.title, 'info', 3000);
  });

  /* ---------- Android back button ---------- */
  function goBack() {
    const emoji = $('emojiPickerPopover');
    if (emoji.classList.contains('open')) { closeEmojiPicker(); return true; }
    const open = [...document.querySelectorAll('.modal-overlay.open')];
    if (open.length) {
      const close = open[open.length - 1].querySelector('.modal-close');
      if (close) close.click();
      return true;
    }
    if (view !== 'today') { showView('today'); return true; }
    if (pending) { cancelRange(); return true; }
    return false;
  }
  if (native && AppPlugin) {
    AppPlugin.addListener('backButton', () => { if (!goBack()) AppPlugin.minimizeApp(); });
  }

  /* status and navigation bar icons follow the light/dark theme */
  const Bars = window.capacitorExports?.SystemBars;
  const styleBars = () => { if (native && Bars) Bars.setStyle({ style: isLightTheme ? 'LIGHT' : 'DARK' }).catch(() => {}); };
  const applyMix = window.applyThemeMix;
  window.applyThemeMix = v => { applyMix(v); styleBars(); };
  styleBars();

  window.ChronosMobile = {
    tapBlocked: () => Date.now() < blockTapUntil,
    shareBackup, autoBackup, readClipboard, showView, goBack
  };

  showView('today');
  renderGrid();
})();
