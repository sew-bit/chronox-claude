/**
 * StreakTracker - Current and best streak display
 */
export function StreakTracker({ current = 0, best = 0, totalDays = 0, trackedDays = 0, className = '' }) {
  const consistency = totalDays ? ((trackedDays / totalDays) * 100).toFixed(1) : 0;

  return `
    <div class="streak-tracker ${className}">
      <div class="streak-main">
        <div class="streak-current">
          <span class="streak-number">${current}</span>
          <span class="streak-label">Day Streak</span>
        </div>
        <div class="streak-fire">${current > 0 ? '🔥'.repeat(Math.min(current, 5)) : '💤'}</div>
      </div>
      <div class="streak-stats">
        <div class="streak-stat">
          <span class="stat-value">${best}</span>
          <span class="stat-label">Best Streak</span>
        </div>
        <div class="streak-stat">
          <span class="stat-value">${consistency}%</span>
          <span class="stat-label">Consistency</span>
        </div>
        <div class="streak-stat">
          <span class="stat-value">${trackedDays}/${totalDays}</span>
          <span class="stat-label">Days Tracked</span>
        </div>
      </div>
      <div class="streak-progress">
        <div class="streak-progress-bar" style="--progress:${consistency}%"></div>
      </div>
    </div>
  `;
}

export function StreakCalendar({ heatmapData = [], currentStreak = 0, className = '' }) {
  // Visual calendar showing streak
  return `
    <div class="streak-calendar ${className}">
      ${HeatmapGrid({ heatmapData, cellSize: 12, gap: 1 })}
      <div class="streak-calendar-legend">
        <span>Current streak: ${currentStreak} days</span>
      </div>
    </div>
  `;
}

// Need to import HeatmapGrid
import { HeatmapGrid } from './HeatmapGrid.js';