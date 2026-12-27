import { analysisStore } from './store/AnalysisStore.js';
import * as AnalysisComponents from './components/index.js';

window.AnalysisComponents = AnalysisComponents;
let analysisNotesVisible = 30;
let analysisPermaVisible = 40;

function getRangeState() {
  return analysisStore.getRange();
}

function updateRangeState(changes) {
  analysisStore.setRange({ ...getRangeState(), ...changes });
}

export function canonicalAnalysisTab(tab) {
  if (tab === 'today') return 'time';
  if (tab === 'patterns') return 'general';
  if (tab === 'progress') return 'yadoro';
  return tab || 'general';
}

export function syncAnalysisStoreState() {
  if (!window.analysisStore) return;

  const buildDayDataForKeys = window.buildDayDataForKeys;
  const dopamineHoursForDay = window.dopamineHoursForDay;
  const activityHourMapForKey = window.activityHourMapForKey;
  const dateKey = window.dateKey;

  if (typeof buildDayDataForKeys === 'function') {
    window.analysisStore.setBuildDayDataFn(buildDayDataForKeys);
  }
  if (typeof dopamineHoursForDay === 'function') {
    window.analysisStore.setDopamineHoursForDayFn(dopamineHoursForDay);
  }
  if (typeof activityHourMapForKey === 'function') {
    window.analysisStore.setActivityHourMapForKeyFn(activityHourMapForKey);
  }
  if (typeof window.allData !== 'undefined') {
    window.analysisStore.setAllDataFn(() => window.allData);
  }
  if (typeof dateKey === 'function') {
    window.analysisStore.setDateKeyFn(dateKey);
  }

}

export function toggleAnalysisDrawer() {
  const drawerOpen = !getRangeState().drawerOpen;
  updateRangeState({ drawerOpen });
  window.analysisOpen = drawerOpen;
  const drawer = document.getElementById('analysisDrawer');
  if (drawer) {
    drawer.classList.toggle('open', drawerOpen);
  }
  if (drawerOpen) {
    renderAnalysisTab(getRangeState().activeTab || 'general');
  }
}

export function openAnalysisTab(tab) {
  if (!getRangeState().drawerOpen) {
    updateRangeState({ drawerOpen: true });
    window.analysisOpen = true;
    const drawer = document.getElementById('analysisDrawer');
    if (drawer) drawer.classList.add('open');
  }
  switchAnalysisTab(tab);
}

export function switchAnalysisTab(tab) {
  const nextTab = canonicalAnalysisTab(tab);
  updateRangeState({ activeTab: nextTab });
  window.activeAnalysisTab = nextTab;

  document.querySelectorAll('.atab').forEach((button) => {
    const isMatch = button.dataset.analysisTab === nextTab;
    button.classList.toggle('active', isMatch);
    button.setAttribute('aria-selected', String(isMatch));
  });

  document.querySelectorAll('.analysis-tab-panel').forEach((panel) => panel.classList.remove('active'));
  const activePanel = document.getElementById('tab-' + nextTab);
  if (activePanel) activePanel.classList.add('active');

  syncAnalysisStoreState();
  renderAnalysisTab(nextTab);
}

export function renderAnalysisTab(tab) {
  const nextTab = canonicalAnalysisTab(tab);
  const el = document.getElementById('tab-' + nextTab);
  if (!el) return;

  updateAnalysisRangeControls();

  if (nextTab === 'time') renderTimeAnalysis(el);
  else if (nextTab === 'yadoro') renderYadoroAnalysis(el);
  else if (nextTab === 'general') renderGeneralAnalysis(el);
  else if (nextTab === 'notes') renderNotesAndBlocks(el);
}

function getAnalysisPeriod() {
  const range = getRangeState();
  if (range.preset === 'custom') {
    const start = dateFromAnalysisKey(range.customStart);
    const end = dateFromAnalysisKey(range.customEnd);
    const dateKeys = start && end ? window.analysisDateKeys(start, end) : [];
    if (dateKeys.length) {
      return {
        startKey: dateKeys[0],
        endKey: dateKeys[dateKeys.length - 1],
        dateKeys,
        days: dateKeys.length,
        label: `${shortDateLabel(dateKeys[0])} – ${shortDateLabel(dateKeys[dateKeys.length - 1])}`
      };
    }
  }

  const days = [7, 14, 28, 90].includes(Number(range.preset)) ? Number(range.preset) : 14;
  const end = new Date(window.selectedDate || new Date());
  end.setHours(12, 0, 0, 0);
  const start = new Date(end);
  start.setDate(end.getDate() - days + 1);
  const dateKeys = window.analysisDateKeys(start, end);
  return {
    startKey: dateKeys[0],
    endKey: dateKeys[dateKeys.length - 1],
    dateKeys,
    days: dateKeys.length,
    label: `Last ${dateKeys.length} days`
  };
}

function getPreviousAnalysisPeriod(period) {
  const previousEnd = dateFromAnalysisKey(period.startKey);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousEnd.getDate() - period.days + 1);
  const dateKeys = window.analysisDateKeys(previousStart, previousEnd);
  return {
    startKey: dateKeys[0],
    endKey: dateKeys[dateKeys.length - 1],
    dateKeys,
    days: dateKeys.length,
    label: `Previous ${dateKeys.length} days`
  };
}

export function updateAnalysisRangeControls() {
  const range = getRangeState();
  const select = document.getElementById('analysisRangePreset');
  const custom = document.getElementById('analysisCustomRange');
  if (select) select.value = String(range.preset);
  if (custom) custom.hidden = range.preset !== 'custom';
  const start = document.getElementById('analysisRangeStart');
  const end = document.getElementById('analysisRangeEnd');
  if (start) start.value = range.customStart || '';
  if (end) end.value = range.customEnd || '';
}

export function setAnalysisRangePreset(value) {
  if (value === 'custom') {
    const period = getAnalysisPeriod();
    updateRangeState({
      preset: 'custom',
      customStart: period.startKey,
      customEnd: period.endKey
    });
    updateAnalysisRangeControls();
    return;
  }

  const preset = Number(value);
  if (![7, 14, 28, 90].includes(preset)) return;
  updateRangeState({ preset, customStart: '', customEnd: '' });
  analysisNotesVisible = 30;
  analysisPermaVisible = 40;
  updateAnalysisRangeControls();
  if (getRangeState().drawerOpen) renderAnalysisTab(getRangeState().activeTab);
}

export function applyCustomAnalysisRange() {
  const start = document.getElementById('analysisRangeStart')?.value || '';
  const end = document.getElementById('analysisRangeEnd')?.value || '';
  const startDate = dateFromAnalysisKey(start);
  const endDate = dateFromAnalysisKey(end);
  const dateKeys = startDate && endDate ? window.analysisDateKeys(startDate, endDate) : [];
  if (!dateKeys.length) {
    showToast('Choose a valid range of up to 366 days.', 'warning');
    return;
  }

  updateRangeState({ preset: 'custom', customStart: dateKeys[0], customEnd: dateKeys[dateKeys.length - 1] });
  analysisNotesVisible = 30;
  analysisPermaVisible = 40;
  if (getRangeState().drawerOpen) renderAnalysisTab(getRangeState().activeTab);
}

function dateFromAnalysisKey(key) {
  if (typeof window.dateFromAnalysisKey === 'function') {
    return window.dateFromAnalysisKey(key);
  }
  return null;
}

function shortDateLabel(key) {
  if (typeof window.shortDateLabel === 'function') {
    return window.shortDateLabel(key);
  }
  return key || '';
}

function fmtHrShort(h) {
  if (typeof window.fmtHrShort === 'function') {
    return window.fmtHrShort(h);
  }
  return (h % 1 === 0) ? String(h) : h.toFixed(1);
}

function isToday(date) {
  if (typeof window.isToday === 'function') {
    return window.isToday(date);
  }
  return false;
}

function renderAnalysisGoalsCard(goalProgress) {
  const goals = window.analysisGoals || { studyWeekly: 10, sleepDaily: 8 };
  return `<div class="u-card analysis-goals-card">
    <h3>Personal targets <span>saved on this device</span></h3>
    <div class="analysis-goal-controls">
      <label>Study / week <input id="analysisStudyGoal" type="number" min="1" max="168" step="0.5" value="${goals.studyWeekly}" onchange="saveAnalysisGoals()"> h</label>
      <label>Sleep / day <input id="analysisSleepGoal" type="number" min="1" max="24" step="0.5" value="${goals.sleepDaily}" onchange="saveAnalysisGoals()"> h</label>
    </div>
    <div class="analysis-goal-row"><span>Study this week</span><strong>${goalProgress.studyHours.toFixed(1)} / ${goals.studyWeekly} h</strong></div>
    <div class="analysis-goal-track"><span style="width:${goalProgress.studyProgress}%"></span></div>
    <div class="analysis-goal-row"><span>Average sleep on logged days</span><strong>${goalProgress.sleepAverage === null ? 'No sleep logged' : `${goalProgress.sleepAverage.toFixed(1)} / ${goals.sleepDaily} h (${goalProgress.sleepDays} days)`}</strong></div>
    <div class="analysis-goal-track sleep"><span style="width:${goalProgress.sleepProgress}%"></span></div>
  </div>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function activityHourMapForKey(dayKey) {
  if (typeof window.activityHourMapForKey === 'function') {
    return window.activityHourMapForKey(dayKey);
  }
  return {};
}

function dopamineHoursForDay(dayKey) {
  if (typeof window.dopamineHoursForDay === 'function') {
    return window.dopamineHoursForDay(dayKey);
  }
  return { good: 0, neutral: 0, bad: 0 };
}

function taskStatsForDay(dayKey) {
  if (typeof window.taskStatsForDay === 'function') {
    return window.taskStatsForDay(dayKey);
  }
  return { completed: 0, open: 0, carried: 0, late: 0 };
}

function buildDayDataForKeys(dateKeys) {
  if (typeof window.buildDayDataForKeys === 'function') {
    return window.buildDayDataForKeys(dateKeys);
  }
  return [];
}

function getAnalysisGoalProgress(dayKey) {
  if (typeof window.getAnalysisGoalProgress === 'function') {
    return window.getAnalysisGoalProgress(dayKey);
  }
  return [];
}

function showToast(message, type) {
  if (typeof window.showToast === 'function') {
    window.showToast(message, type);
  }
}

export function renderTimeAnalysis(el) {
  const period = getAnalysisPeriod();
  const dk = period.endKey;
  const data = (window.allData && window.allData[dk]) || {};
  const viewingToday = isToday(dateFromAnalysisKey(dk));
  const dayWord = viewingToday ? 'Today' : shortDateLabel(dk);
  const tabLbl = document.getElementById('atabTime');
  if (tabLbl) tabLbl.textContent = viewingToday ? 'Time Spent' : shortDateLabel(dk) + ' — Time Spent';

  const dop = dopamineHoursForDay(dk);
  const totalLogged = dop.good + dop.neutral + dop.bad;
  const curH = viewingToday ? new Date().getHours() : 22;
  let unloggedWaking = 0;
  if (totalLogged > 0) {
    for (let h = 7; h <= curH; h++) {
      if (!data[h]) unloggedWaking++;
    }
  }

  const trackedDays = buildDayDataForKeys(period.dateKeys).filter((d) => d.total > 0);
  const avgUnlogged = trackedDays.length ? trackedDays.reduce((sum, d) => sum + d.unloggedWaking, 0) / trackedDays.length : null;
  const prevDayData = buildDayDataForKeys(getPreviousAnalysisPeriod(period).dateKeys);
  const prevTrackedDays = prevDayData.filter((d) => d.total > 0);
  const prevAvgUnlogged = prevTrackedDays.length ? prevTrackedDays.reduce((sum, d) => sum + d.unloggedWaking, 0) / prevTrackedDays.length : null;

  const trend = avgUnlogged == null ? null : {
    type: prevAvgUnlogged == null || avgUnlogged <= prevAvgUnlogged ? 'up' : 'down',
    value: prevAvgUnlogged == null ? 'New' : `${Math.abs(avgUnlogged - prevAvgUnlogged).toFixed(1)}h`,
    label: prevAvgUnlogged == null ? 'tracked' : 'vs prior'
  };

  const cards = [
    { value: `${totalLogged}h`, label: `Logged ${dayWord}` },
    { value: `${unloggedWaking}h`, label: `Unlogged ${dayWord}` },
    { value: avgUnlogged == null ? '—' : `${avgUnlogged.toFixed(1)}h`, label: 'Avg blank hours', trend }
  ];

  const primaryIssues = [];
  if (totalLogged === 0) {
    primaryIssues.push({ type: 'info', title: 'Start tracking', detail: 'Log a small block and this view will start showing the pattern behind the day.', action: 'Log an hour' });
  } else {
    if (unloggedWaking > 2) {
      primaryIssues.push({ type: 'warning', title: 'Open waking hours', detail: `${unloggedWaking} waking hours in the 7:00–${viewingToday ? 'now' : '22:00'} window have no entry.`, action: 'Review hours' });
    }
    if (dop.bad > dop.good) {
      primaryIssues.push({ type: 'warning', title: 'Energy balance', detail: `Negative-tier time is higher than positive-tier time on ${dayWord.toLowerCase()}.`, action: 'Rebalance' });
    }
    if (avgUnlogged != null && avgUnlogged > 4) {
      primaryIssues.push({ type: 'info', title: 'Blank-hour drift', detail: `Average unlogged hours are ${avgUnlogged.toFixed(1)}h on tracked days.`, action: 'Check in' });
    }
    if (!primaryIssues.length) {
      primaryIssues.push({ type: 'success', title: 'Pattern is stable', detail: 'You have a steady rhythm. Keep the routine that is working and protect one priority block.', action: null });
    }
  }

  const dayRows = buildDayDataForKeys(period.dateKeys).map((d) => ({
    dateKey: d.k,
    label: shortDateLabel(d.k),
    total: d.total,
    procrast: d.procrast || 0,
    unlogged: d.unloggedWaking || 0,
    positive: dopamineHoursForDay(d.k).good,
    neutral: dopamineHoursForDay(d.k).neutral,
    negative: dopamineHoursForDay(d.k).bad,
    isToday: isToday(d.d),
    isTracked: d.total > 0,
    maxH: Math.max(1, ...buildDayDataForKeys(period.dateKeys).map((x) => x.total))
  }));

  const comp = window.AnalysisComponents || {};
  const cardRow = typeof comp.KPIRow === 'function' ? comp.KPIRow(cards) : `<div class="u-kpi-row">${cards.map((c) => `<div class="u-kpi"><div class="u-kpi-val">${c.value}</div><div class="u-kpi-lbl">${c.label}</div></div>`).join('')}</div>`;
  const insightHtml = typeof comp.InsightList === 'function' ? comp.InsightList({ insights: primaryIssues }) : `<div class="u-action-box"><h4>One useful next step</h4><p>${primaryIssues[0]?.detail || 'Review your activity patterns.'}</p></div>`;
  const chartHtml = typeof comp.ChartContainer === 'function' ? comp.ChartContainer({ chartData: dayRows, height: 180 }) : `<div class="u-card"><h3>Activity by day · ${period.label}</h3><div class="u-chart-container">Chart unavailable</div></div>`;

  el.innerHTML = `
    <div class="analysis-period-note">${period.label} · using your current range preferences</div>
    ${cardRow}
    <div class="analysis-data-note">${period.label} averages use only days with logged activity (${trackedDays.length} tracked days). Blank days are not counted as missed time.</div>
    ${insightHtml}
    ${chartHtml}
  `;
}

export function renderYadoroAnalysis(el) {
  const period = getAnalysisPeriod();
  const startTs = dateFromAnalysisKey(period.startKey)?.getTime?.() || 0;
  const endDate = dateFromAnalysisKey(period.endKey);
  if (endDate) endDate.setDate(endDate.getDate() + 1);
  const previousPeriod = getPreviousAnalysisPeriod(period);
  const previousStart = dateFromAnalysisKey(previousPeriod.startKey)?.getTime?.() || 0;
  const previousEnd = dateFromAnalysisKey(previousPeriod.endKey);
  if (previousEnd) previousEnd.setDate(previousEnd.getDate() + 1);

  const MIN_EL = 5;
  const yFoc = (window.LOG || []).filter((s) => !s.brk && s.el >= MIN_EL && s.ts >= startTs && s.ts < (endDate ? endDate.getTime() : Date.now()));
  const prevYFoc = (window.LOG || []).filter((s) => !s.brk && s.el >= MIN_EL && s.ts >= previousStart && s.ts < (previousEnd ? previousEnd.getTime() : Date.now()));

  const started = yFoc.length;
  const completed = yFoc.filter((s) => s.done).length;
  const bailed = yFoc.filter((s) => s.bail).length;
  const survived = started - bailed;
  const bailRate = started ? Math.round((bailed / started) * 100) : 0;
  const avgLen = started ? (yFoc.reduce((sum, x) => sum + x.el, 0) / started) : 0;
  const prevStarted = prevYFoc.length;
  const prevBailed = prevYFoc.filter((s) => s.bail).length;
  const prevBailRate = prevStarted ? Math.round((prevBailed / prevStarted) * 100) : 0;

  const deltaBadge = (curr, prev, decimals, lowerIsBetter) => {
    if (!prevStarted && !prev) return '';
    const diff = curr - prev;
    if (Math.abs(diff) < (decimals ? 0.05 : 1)) return '<span style="color:var(--t3);font-size:10px;font-weight:700;"> · flat</span>';
    const improved = lowerIsBetter ? diff < 0 : diff > 0;
    const arrow = diff > 0 ? '↑' : '↓';
    const val = decimals ? Math.abs(diff).toFixed(decimals) : Math.abs(diff);
    return `<span style="color:${improved ? 'var(--green)' : 'var(--red)'};font-size:10px;font-weight:700;"> ${arrow}${val}${decimals ? '' : '%'} vs previous range</span>`;
  };

  const hourBuckets = new Array(24).fill(0);
  yFoc.filter((s) => s.done).forEach((s) => hourBuckets[new Date(s.ts).getHours()]++);
  const maxE = Math.max(1, ...hourBuckets);
  const chartPoints = hourBuckets.map((v, h) => ({ hour: h, started: 0, completed: v, rate: v / maxE }));

  const comp = window.AnalysisComponents || {};
  const cards = [
    { value: started ? `${bailRate}%${deltaBadge(bailRate, prevBailRate, 0, true)}` : '—', label: 'Stopped early', className: started && bailRate > 30 ? 'warning' : '' },
    { value: `${completed}`, label: `Completed (${period.days}d)` },
    { value: started ? `${avgLen.toFixed(0)}m` : '—', label: 'Avg session length' }
  ];
  const insightText = !started
    ? 'No focus sessions of 5 minutes or more are recorded in this period. Try one short session to establish a baseline.'
    : started < 7
      ? `There are ${started} recorded sessions so far. Treat these as an early snapshot; a few more sessions will make patterns easier to compare.`
      : bailRate > 30
        ? `${bailRate}% of recorded sessions were stopped early. If that felt unplanned, try a focus length five minutes shorter and compare how it feels.`
        : 'Most recorded sessions were not stopped early. Keep the settings that feel sustainable and review again after a few more sessions.';

  const insightList = typeof comp.InsightList === 'function' ? comp.InsightList({ insights: [{ type: bailRate > 30 ? 'warning' : 'success', title: 'Focus pattern', detail: insightText, action: 'Review setup' }] }) : `<div class="u-action-box"><h4>A useful next step</h4><p>${insightText}</p></div>`;
  const funnelHtml = typeof comp.FunnelChart === 'function' ? comp.FunnelChart({ started, survived, completed }) : '<div class="u-card"><h3>Session outcomes</h3><div class="u-chart-container">Funnel unavailable</div></div>';
  const curveHtml = typeof comp.CompletionCurve === 'function' ? comp.CompletionCurve({ hourlyData: chartPoints, height: 150 }) : '<div class="u-card"><h3>Completed sessions by start time</h3><div class="u-chart-container">Curve unavailable</div></div>';
  const rowHtml = typeof comp.KPIRow === 'function' ? comp.KPIRow(cards) : `<div class="u-kpi-row">${cards.map((c) => `<div class="u-kpi"><div class="u-kpi-val">${c.value}</div><div class="u-kpi-lbl">${c.label}</div></div>`).join('')}</div>`;

  el.innerHTML = `
    <div class="analysis-period-note">${period.label} · sessions of ${MIN_EL} minutes or longer</div>
    ${rowHtml}
    <div class="analysis-data-note">A session is counted when it lasts at least ${MIN_EL} minutes. “Stopped early” is descriptive, not a failure score.</div>
    ${insightList}
    <div class="u-grid-2">
      <div class="u-card">
        <h3>Session outcomes</h3>
        ${funnelHtml}
      </div>
      <div class="u-card">
        <h3>Completed sessions by start time</h3>
        ${curveHtml}
      </div>
    </div>
  `;
}

export function renderGeneralAnalysis(el) {
  const period = getAnalysisPeriod();
  const dayData = buildDayDataForKeys(period.dateKeys);
  const totalLogged = dayData.reduce((sum, d) => sum + d.total, 0);
  const positiveHours = dayData.reduce((sum, d) => sum + dopamineHoursForDay(d.k).good, 0);
  const negativeHours = dayData.reduce((sum, d) => sum + dopamineHoursForDay(d.k).bad, 0);
  const trackedDays = dayData.filter((d) => d.total > 0).length;
  const goalProgress = getAnalysisGoalProgress(period.endKey);

  let insight;
  if (!trackedDays) {
    insight = 'Start with one small time entry. After a few tracked days, this view can show useful patterns.';
  } else if (trackedDays < Math.min(4, period.days)) {
    insight = `You have logged activity on ${trackedDays} of the ${period.label.toLowerCase()}. Keep recording naturally for a few more days before treating trends as patterns.`;
  } else if (positiveHours > negativeHours) {
    insight = `You logged ${fmtHrShort(positiveHours)}h in activities you marked positive, more than in negative-tier activities. Keep one helpful routine and choose a priority for your next focus block.`;
  } else if (negativeHours > positiveHours) {
    insight = `More time was logged in activities you marked negative than positive. That is a signal to review, not a score. Choose one upcoming hour intentionally.`;
  } else {
    insight = 'Your positive- and negative-tier activity is currently balanced. Pick one small priority for the next day and see how it changes the pattern.';
  }

  const comp = window.AnalysisComponents || {};
  const cards = [
    { value: `${fmtHrShort(Number(totalLogged.toFixed(1)))}h`, label: 'Hours logged' },
    { value: `${fmtHrShort(Number(positiveHours.toFixed(1)))}h`, label: 'Positive-tier time' }
  ];

  const insightList = typeof comp.InsightList === 'function'
    ? comp.InsightList({ insights: [{ type: positiveHours > negativeHours ? 'success' : 'info', title: 'One useful next step', detail: insight, action: 'Open patterns' }] })
    : `<div class="u-action-box"><h4>One useful next step</h4><p>${insight}</p></div>`;

  const heatmapHtml = typeof comp.HeatmapGrid === 'function'
    ? comp.HeatmapGrid({ heatmapData: dayData.map((d) => ({ dateKey: d.k, total: d.total, dopamine: dopamineHoursForDay(d.k), label: shortDateLabel(d.k) })), cellSize: 12, gap: 2 })
    : '<div style="clear:both;padding-top:8px;overflow-x:auto">Heatmap unavailable</div>';

  const rowHtml = typeof comp.KPIRow === 'function' ? comp.KPIRow(cards) : `<div class="u-kpi-row">${cards.map((c) => `<div class="u-kpi"><div class="u-kpi-val">${c.value}</div><div class="u-kpi-lbl">${c.label}</div></div>`).join('')}</div>`;

  el.innerHTML = `
    <div class="analysis-period-note">${period.label} · ${trackedDays} ${trackedDays === 1 ? 'tracked day' : 'tracked days'}</div>
    ${rowHtml}
    <div class="analysis-data-note">Activity tiers come from your category settings. Blank days are not treated as missed time.</div>
    ${insightList}
    ${renderAnalysisGoalsCard(goalProgress)}
    <div class="u-card">
      <h3>When you logged activity</h3>
      ${heatmapHtml}
      <div class="analysis-data-note" style="margin:10px 0 0">Each cell is one day. Tap it for details.</div>
    </div>
  `;
}

export function renderNotesAndBlocks(el) {
  const period = getAnalysisPeriod();
  const dates = Object.keys(window.BLOCK_NOTES || {}).filter((k) => k >= period.startKey && k <= period.endKey && window.BLOCK_NOTES[k] && Object.keys(window.BLOCK_NOTES[k]).length).sort().reverse();

  let openItems = 0;
  let doneItems = 0;
  let blocksWithNotes = 0;
  dates.forEach((dk) => {
    Object.values(window.BLOCK_NOTES[dk] || {}).forEach((raw) => {
      const items = Array.isArray(raw) ? raw : typeof raw === 'string' && raw.trim() ? [{ text: raw, done: false }] : [];
      if (items.length) blocksWithNotes++;
      items.forEach((item) => item.done ? doneItems++ : openItems++);
    });
  });

  let blocksHtml = dates.slice(0, window.analysisNotesVisible || 30).map((dk) => {
    const entries = Object.keys(window.BLOCK_NOTES[dk] || {})
      .map((idx) => [idx, window.getBlockChecklist ? window.getBlockChecklist(dk, idx) : null])
      .filter(([, items]) => items && items.length)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([idx, items]) => {
        const block = window.BLOCKS ? window.BLOCKS[Number(idx)] : null;
        const name = block ? block.name : 'Block ' + idx;
        const itemsHtml = items.map((it) => `<div style="font-size:12px;padding:2px 0;${it.done ? 'color:var(--t3);text-decoration:line-through;' : 'color:var(--t2);'}">${it.done ? '✓ ' : '• '}${escapeHtml(it.text)}</div>`).join('');
        return `<div style="margin-bottom:8px;"><div style="font-size:12px;font-weight:600;color:var(--t1);">${name}</div>${itemsHtml}</div>`;
      }).join('');

    if (!entries) return '';
    return `<div style="margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid var(--border);"><div style="font-size:11px;font-weight:700;color:var(--blue);margin-bottom:8px;font-family:'JetBrains Mono',monospace;">${escapeHtml(dk)}</div>${entries}</div>`;
  }).join('');

  if (!blocksHtml) blocksHtml = '<p style="color:var(--t3);font-size:13px">No block notes yet.</p>';

  const permaItems = window.PERMA_ITEMS || [];
  const permaCategories = new Set(permaItems.map((it) => it.category)).size;
  let permaHtml = permaItems.slice(0, window.analysisPermaVisible || 40).map((it) => {
    const col = typeof window.pnColorFor === 'function' ? window.pnColorFor(it.category) : 'var(--blue)';
    return `<div style="margin-bottom:12px;padding:10px;background:var(--bg2);border-radius:8px;">
      <div style="font-size:10px;font-weight:700;color:${col};margin-bottom:4px;text-transform:uppercase;">${escapeHtml(it.category)}</div>
      <div style="font-size:13px;color:var(--t1);line-height:1.4;">${escapeHtml(it.text)}</div>
    </div>`;
  }).join('');

  if (!permaHtml) permaHtml = '<p style="color:var(--t3);font-size:13px">No permanent notes yet.</p>';

  el.innerHTML = `
    <div class="u-kpi-row">
      <div class="u-kpi"><div class="u-kpi-val" style="color:${openItems > 0 ? 'var(--amber)' : 'var(--t0)'}">${openItems}</div><div class="u-kpi-lbl">Open Checklist Items</div></div>
      <div class="u-kpi"><div class="u-kpi-val">${blocksWithNotes}</div><div class="u-kpi-lbl">Blocks w/ Notes</div></div>
      <div class="u-kpi"><div class="u-kpi-val">${permaItems.length}</div><div class="u-kpi-lbl">Perma Notes (${permaCategories} cat.)</div></div>
    </div>
    <div class="u-grid-2" style="align-items:start;">
      <div class="u-card" style="max-height:70vh;overflow-y:auto;">
        <h3>📦 Daily Block Notes</h3>
        ${blocksHtml}
        ${dates.length > analysisNotesVisible ? `<button class="analysis-load-more" onclick="window.showMoreAnalysisNotes()">Show ${Math.min(30, dates.length - analysisNotesVisible)} older days (${dates.length - analysisNotesVisible} remaining)</button>` : ''}
      </div>
      <div class="u-card" style="max-height:70vh;overflow-y:auto;">
        <h3>📝 Permanent Notes</h3>
        ${permaHtml}
        ${permaItems.length > analysisPermaVisible ? `<button class="analysis-load-more" onclick="window.showMoreAnalysisPerma()">Show ${Math.min(40, permaItems.length - analysisPermaVisible)} more notes (${permaItems.length - analysisPermaVisible} remaining)</button>` : ''}
      </div>
    </div>
  `;
}

export function showMoreAnalysisNotes() {
  analysisNotesVisible += 30;
  if (getRangeState().drawerOpen) renderAnalysisTab('notes');
}

export function showMoreAnalysisPerma() {
  analysisPermaVisible += 40;
  if (getRangeState().drawerOpen) renderAnalysisTab('notes');
}

export function resetAnalysisUiState() {
  analysisNotesVisible = 30;
  analysisPermaVisible = 40;
  analysisStore.setRange({
    preset: 14,
    customStart: '',
    customEnd: '',
    activeTab: 'general',
    drawerOpen: false
  });
  window.activeAnalysisTab = 'general';
  window.analysisOpen = false;
  document.getElementById('analysisDrawer')?.classList.remove('open');
  updateAnalysisRangeControls();
}

window.__chronosAnalysis = {
  canonicalAnalysisTab,
  syncAnalysisStoreState,
  toggleAnalysisDrawer,
  openAnalysisTab,
  switchAnalysisTab,
  renderAnalysisTab,
  renderTimeAnalysis,
  renderYadoroAnalysis,
  renderGeneralAnalysis,
  renderNotesAndBlocks,
  updateAnalysisRangeControls,
  setAnalysisRangePreset,
  applyCustomAnalysisRange,
  showMoreAnalysisNotes,
  showMoreAnalysisPerma,
  resetAnalysisUiState
};
