/**
 * AnalysisStore - Centralized data layer for analysis tab
 * Provides memoized computations, reactive updates, and single source of truth
 */
class AnalysisStore {
  constructor() {
    this._cache = new Map();
    this._subscribers = new Set();
    this._dataVersion = 0;
    this._dayStartHour = 0;
    this._range = {
      preset: 14,
      customStart: '',
      customEnd: '',
      activeTab: 'general',
      drawerOpen: false
    };
    
    // Function references (set by renderer)
    this._buildDayDataFn = null;
    this._dopamineHoursForDayFn = null;
    this._activityHourMapForKeyFn = null;
    this._allDataFn = null;
    this._dateKeyFn = null;
    this._getYadoroDataFn = null;
    this._getNotesDataFn = null;
  }

  // Configuration
  setDataVersion(version) {
    if (version !== this._dataVersion) {
      this._dataVersion = version;
      this.invalidate();
    }
  }

  setDayStartHour(hour) {
    if (hour !== this._dayStartHour) {
      this._dayStartHour = hour;
      this.invalidate();
    }
  }

  setRange(range) {
    this._range = range;
    this._notify();
  }

  getRange() {
    return { ...this._range };
  }

  // Core memoized computation
  getDayData(days = 14, offset = 0) {
    const key = `${days}|${offset}|${this._dataVersion}|${this._dayStartHour}`;
    if (!this._cache.has(key)) {
      this._cache.set(key, this._buildDayData(days, offset));
    }
    return this._cache.get(key);
  }

  _buildDayData(days, offset) {
    if (this._buildDayDataFn) {
      return this._buildDayDataFn(days, offset);
    }
    return [];
  }

  setBuildDayDataFn(fn) {
    this._buildDayDataFn = fn;
    this.invalidate();
  }

  // Dopamine breakdown with memoization
  getDopamineBreakdown(dayKey) {
    const cacheKey = `dopamine|${dayKey}|${this._dataVersion}`;
    if (!this._cache.has(cacheKey)) {
      if (this._dopamineHoursForDayFn) {
        this._cache.set(cacheKey, this._dopamineHoursForDayFn(dayKey));
      } else {
        this._cache.set(cacheKey, { good: 0, neutral: 0, bad: 0 });
      }
    }
    return this._cache.get(cacheKey);
  }

  setDopamineHoursForDayFn(fn) {
    this._dopamineHoursForDayFn = fn;
    this.invalidate();
  }

  // Activity hour map with memoization
  getActivityHourMap(dayKey) {
    const cacheKey = `activityHourMap|${dayKey}|${this._dataVersion}`;
    if (!this._cache.has(cacheKey)) {
      if (this._activityHourMapForKeyFn) {
        this._cache.set(cacheKey, this._activityHourMapForKeyFn(dayKey));
      } else {
        this._cache.set(cacheKey, {});
      }
    }
    return this._cache.get(cacheKey);
  }

  setActivityHourMapForKeyFn(fn) {
    this._activityHourMapForKeyFn = fn;
    this.invalidate();
  }

  // All data access
  getAllData() {
    if (this._allDataFn) {
      return this._allDataFn();
    }
    return {};
  }

  setAllDataFn(fn) {
    this._allDataFn = fn;
  }

  // Date key function
  getDateKeyFn() {
    return this._dateKeyFn;
  }

  setDateKeyFn(fn) {
    this._dateKeyFn = fn;
  }
// Time Spent Analysis - unified computation
  getTimeAnalysis(selectedDate) {
    const dk = this._dateKeyFn ? this._dateKeyFn(selectedDate) : this._defaultDateKey(selectedDate);
    const days = this._range.preset || 14;
    const dayData = this.getDayData(days);
    const prevDayData = this.getDayData(days, days);
    
    const todayData = dayData[dayData.length - 1] || { total: 0, procrast: 0, unloggedWaking: 0, k: dk };
    const trackedDays = dayData.filter(d => d.total > 0);
    const prevTrackedDays = prevDayData.filter(d => d.total > 0);

    const avgProcrast = trackedDays.length ? trackedDays.reduce((a, d) => a + d.procrast, 0) / trackedDays.length : 0;
    const avgUnlogged = trackedDays.length ? trackedDays.reduce((a, d) => a + d.unloggedWaking, 0) / trackedDays.length : null;
    const prevAvgProcrast = prevTrackedDays.length ? prevTrackedDays.reduce((a, d) => a + d.procrast, 0) / prevTrackedDays.length : 0;
    const prevAvgUnlogged = prevTrackedDays.length ? prevTrackedDays.reduce((a, d) => a + d.unloggedWaking, 0) / prevTrackedDays.length : null;

    return {
      today: this._computeDayMetrics(dk, todayData),
      averages: {
        procrast: avgProcrast,
        unlogged: avgUnlogged,
        prevProcrast: prevAvgProcrast,
        prevUnlogged: prevAvgUnlogged
      },
      insights: this._generateInsights(dayData, prevDayData, trackedDays),
      chartData: this._prepareChartData(dayData),
      range: this._range
    };
  }

  _computeDayMetrics(dk, dayData) {
    const data = this.getAllData()[dk] || {};
    const dopamine = this.getDopamineBreakdown(dk);
    const activityMap = this.getActivityHourMap(dk);
    
    let loggedHours = 0;
    for (let h = 0; h < 24; h++) {
      const v = data[h];
      if (v) {
        if (typeof v === 'string') loggedHours += 1;
        else if (v && typeof v === 'object') {
          if (v.a) loggedHours += 0.5;
          if (v.b) loggedHours += 0.5;
        }
      }
    }

    return {
      dateKey: dk,
      totalLogged: dayData.total || 0,
      loggedHours,
      unloggedWaking: dayData.unloggedWaking || 0,
      procrast: dayData.procrast || 0,
      dopamine,
      activityMap,
      sleep: dayData.sleep || 0,
      study: (activityMap.study ? Object.values(activityMap.study).reduce((s, v) => s + v, 0) : 0)
    };
  }

  _generateInsights(dayData, prevDayData, trackedDays) {
    const insights = [];
    
    if (!trackedDays.length) {
      insights.push({
        type: 'info',
        title: 'Start Tracking',
        detail: 'Log at least 3 days to see patterns and insights.',
        action: 'Log your first hour'
      });
      return insights;
    }

    const avgProcrast = trackedDays.reduce((a, d) => a + d.procrast, 0) / trackedDays.length;
    const avgUnlogged = trackedDays.reduce((a, d) => a + d.unloggedWaking, 0) / trackedDays.length;
    const avgTotal = trackedDays.reduce((a, d) => a + d.total, 0) / trackedDays.length;

    // High procrastination insight
    if (avgProcrast > 2) {
      insights.push({
        type: 'warning',
        title: 'High Unplanned Time',
        detail: `Averaging ${avgProcrast.toFixed(1)}h/day of unplanned activity. Try time-blocking your mornings.`,
        action: 'Open Time Blocks'
      });
    }

    // High unlogged hours
    if (avgUnlogged && avgUnlogged > 3) {
      insights.push({
        type: 'warning',
        title: 'Many Unlogged Hours',
        detail: `${avgUnlogged.toFixed(1)}h/day unaccounted for during waking hours. Consider quick end-of-day review.`,
        action: 'Review Yesterday'
      });
    }

    // Consistency check
    const totals = trackedDays.map(d => d.total);
    const variance = this._variance(totals);
    if (variance > 16) { // std dev > 4h
      insights.push({
        type: 'info',
        title: 'Inconsistent Daily Volume',
        detail: `Your logged hours vary significantly (σ≈${Math.sqrt(variance).toFixed(1)}h). A daily minimum target could help.`,
        action: 'Set Daily Goal'
      });
    }

    // Positive trend
    const recentAvg = trackedDays.slice(-3).reduce((a, d) => a + d.total, 0) / 3;
    const olderAvg = trackedDays.slice(0, 3).reduce((a, d) => a + d.total, 0) / 3;
    if (recentAvg > olderAvg * 1.2) {
      insights.push({
        type: 'success',
        title: 'Improving Consistency',
        detail: `Last 3 days avg ${recentAvg.toFixed(1)}h vs first 3 days ${olderAvg.toFixed(1)}h. Keep it up!`,
        action: null
      });
    }

    // Limit to top 3 insights
    return insights.slice(0, 3);
  }

  _variance(arr) {
    if (!arr.length) return 0;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    return arr.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / arr.length;
  }

  _prepareChartData(dayData) {
    const maxH = Math.max(1, ...dayData.map(d => d.total));
    const trackedDays = dayData.filter(d => d.total > 0);
    
    return dayData.map((d, i) => ({
      dateKey: d.k,
      label: this._formatDateLabel(d.k),
      total: d.total,
      procrast: d.procrast || 0,
      unlogged: d.unloggedWaking || 0,
      positive: this.getDopamineBreakdown(d.k).good,
      neutral: this.getDopamineBreakdown(d.k).neutral,
      negative: this.getDopamineBreakdown(d.k).bad,
      isToday: i === dayData.length - 1,
      isTracked: d.total > 0,
      maxH
    }));
  }

  _formatDateLabel(key) {
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }
// General Analysis
  getGeneralSummary() {
    const days = this._range.preset || 14;
    const dayData = this.getDayData(days);
    const totalLogged = dayData.reduce((s, d) => s + d.total, 0);
    const trackedDays = dayData.filter(d => d.total > 0);
    const avgDaily = trackedDays.length ? totalLogged / trackedDays.length : 0;
    
    let positiveHours = 0, neutralHours = 0, negativeHours = 0;
    dayData.forEach(d => {
      const dopamine = this.getDopamineBreakdown(d.k);
      positiveHours += dopamine.good;
      neutralHours += dopamine.neutral;
      negativeHours += dopamine.bad;
    });

    // Streak computation
    let streak = 0;
    for (let i = dayData.length - 1; i >= 0; i--) {
      if (dayData[i].total > 0) streak++;
      else break;
    }

    // Best day
    const bestDay = dayData.reduce((best, d) => d.total > best.total ? d : best, dayData[0] || { total: 0, k: '' });

    return {
      totalLogged,
      avgDaily,
      positiveHours,
      neutralHours,
      negativeHours,
      streak,
      bestDay: { dateKey: bestDay.k, hours: bestDay.total },
      trackedDays: trackedDays.length,
      totalDays: days,
      heatmapData: this._prepareHeatmapData(dayData)
    };
  }

  _prepareHeatmapData(dayData) {
    return dayData.map(d => ({
      dateKey: d.k,
      total: d.total,
      dopamine: this.getDopamineBreakdown(d.k),
      label: this._formatDateLabel(d.k)
    }));
  }

  // Yadoro Analysis
  getYadoroSummary() {
    if (!this._getYadoroDataFn) return null;
    return this._getYadoroDataFn();
  }

  setGetYadoroDataFn(fn) {
    this._getYadoroDataFn = fn;
  }

  // Notes & Blocks
  getNotesSummary() {
    if (!this._getNotesDataFn) return { dates: [], openItems: 0, doneItems: 0, blocksWithNotes: 0 };
    return this._getNotesDataFn();
  }

  setGetNotesDataFn(fn) {
    this._getNotesDataFn = fn;
  }

  // Cache invalidation
  invalidate() {
    this._cache.clear();
    this._dataVersion++;
    this._notify();
  }

  // Reactive subscriptions
  subscribe(fn) {
    this._subscribers.add(fn);
    return () => this._subscribers.delete(fn);
  }

  _notify() {
    this._subscribers.forEach(fn => fn());
  }

  _defaultDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

// Singleton instance
export const analysisStore = new AnalysisStore();