import React, { useState, useEffect, useRef } from 'react';
import { db } from '../utils/db';
import { getDashboardMessage } from '../utils/dashboardMessageProvider';
import ActivityGrid from '../components/ActivityGrid';
import { getActivityDates } from '../utils/dateUtils';
import './Dashboard.css';

// Custom Hook for smooth animation mimicking Jetpack Compose FastOutSlowInEasing (easeOutCubic)
function useAnimateProgress(dependency, duration = 1000) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let start = null;
    let animationFrameId;

    const step = (timestamp) => {
      if (!start) start = timestamp;
      const elapsed = timestamp - start;
      const p = Math.min(elapsed / duration, 1);

      // Cubic-bezier ease-out (equivalent to easeOutCubic: t => 1 - Math.pow(1 - t, 3))
      const easeOutProgress = 1 - Math.pow(1 - p, 3);
      setProgress(easeOutProgress);

      if (elapsed < duration) {
        animationFrameId = requestAnimationFrame(step);
      }
    };

    setProgress(0); // Reset animation when dependency changes
    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [dependency, duration]);

  return progress;
}

// Reusable CircularProgressRing component to match Android's CircularProgressRing.kt
function CircularProgressRing({ percentage, color, label, size = 60, strokeWidth = 7 }) {
  const progress = useAnimateProgress(percentage);
  const r = 40;
  const cx = 50;
  const cy = 50;
  const circumference = 2 * Math.PI * r;

  const currentPercentage = percentage * progress;
  const strokeDashoffset = circumference - (currentPercentage / 100) * circumference;

  return (
    <div className="rate-card">
      <div className="circular-progress-container" style={{ width: size, height: size, position: 'relative' }}>
        <svg viewBox="0 0 100 100" className="circular-progress-svg" style={{ transform: 'rotate(-90deg)', width: '100%', height: '100%' }}>
          {/* Background Track Circle */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--bg-surface-variant)"
            strokeWidth={strokeWidth}
          />
          {/* Active Progress Circle */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
          />
        </svg>
        {/* Centered Percentage Text */}
        <div
          className="circular-progress-text"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: color,
            fontSize: '0.85rem',
            fontWeight: '800'
          }}
        >
          {Math.round(currentPercentage)}%
        </div>
      </div>
      <span className="rate-card-label">{label}</span>
    </div>
  );
}

// Reusable DonutChart component to isolate frame-by-frame anim renders
function DonutChart({ total, statusDistribution }) {
  const progress = useAnimateProgress(statusDistribution);

  const renderDonutChart = () => {
    if (!statusDistribution || statusDistribution.length === 0) return null;

    let accumulatedCount = 0;
    return (
      <svg viewBox="0 0 36 36" className="donut-chart-svg">
        {/* Background circle */}
        <circle
          cx="18"
          cy="18"
          r="15.915"
          fill="none"
          stroke="var(--bg-surface-variant)"
          strokeWidth="5.5"
        />

        {statusDistribution.map((slice, idx) => {
          const arcLength = (slice.count / total) * 100 * progress;
          const strokeDash = `${arcLength} ${100 - arcLength}`;
          const rotation = -90 + (accumulatedCount / total) * 360 * progress;
          accumulatedCount += slice.count;

          return (
            <circle
              key={idx}
              cx="18"
              cy="18"
              r="15.915"
              fill="none"
              stroke={slice.color}
              strokeWidth="5.5"
              strokeDasharray={strokeDash}
              strokeLinecap="round"
              transform={`rotate(${rotation} 18 18)`}
            />
          );
        })}
      </svg>
    );
  };

  return (
    <div style={{ position: 'relative' }}>
      {renderDonutChart()}
      <div className="donut-chart-center-text">
        <span className="donut-center-num">{Math.round(total * progress)}</span>
        <span className="donut-center-label">Total</span>
      </div>
    </div>
  );
}

// Helper for linear color interpolation (lerp)
function lerpColor(color1, color2, fraction) {
  const r1 = parseInt(color1.substring(1, 3), 16);
  const g1 = parseInt(color1.substring(3, 5), 16);
  const b1 = parseInt(color1.substring(5, 7), 16);

  const r2 = parseInt(color2.substring(1, 3), 16);
  const g2 = parseInt(color2.substring(3, 5), 16);
  const b2 = parseInt(color2.substring(5, 7), 16);

  const r = Math.round(r1 + (r2 - r1) * fraction);
  const g = Math.round(g1 + (g2 - g1) * fraction);
  const b = Math.round(b1 + (b2 - b1) * fraction);

  const hex = (r << 16 | g << 8 | b).toString(16).padStart(6, '0');
  return `#${hex}`;
}

// Map count to Android's activity spectrum color (red -> amber -> green)
function getBarColor(count, maxCount) {
  if (maxCount === 0 || count === 0) return '#78909C'; // default slate grey
  const ratio = count / maxCount;
  if (ratio < 0.5) {
    const fraction = ratio / 0.5;
    return lerpColor('#E53935', '#FFB300', fraction);
  } else {
    const fraction = (ratio - 0.5) / 0.5;
    return lerpColor('#FFB300', '#4CAF50', fraction);
  }
}

export default function Dashboard({ setActiveTab, setFilters }) {
  const [analytics, setAnalytics] = useState(db.getAnalytics());
  const [isSyncing, setIsSyncing] = useState(() => db.getSyncState() === 'SYNCING');
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [dashboardMessage, setDashboardMessage] = useState('');
  const [activityDates, setActivityDates] = useState(() => getActivityDates(db.getApplications()));
  const scrollRef = useRef(null);
  const legendScrollRef = useRef(null);
  const platformsCardRef = useRef(null);
  const resumeCardRef = useRef(null);
  const resumeHeaderRef = useRef(null);
  const resumeTableWrapRef = useRef(null);

  // Two-column desktop/tablet detection (matches @media (min-width: 768px) in Dashboard.css)
  const [isTwoColLayout, setIsTwoColLayout] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : false
  );
  const [isResumesExpanded, setIsResumesExpanded] = useState(false);
  const [resumeHeights, setResumeHeights] = useState({
    canCollapse: false,
    collapsedHeight: null,
    fullHeight: null
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 768px)');
    const handleChange = (e) => {
      setIsTwoColLayout(e.matches);
      if (!e.matches) {
        setIsResumesExpanded(false);
      }
    };
    setIsTwoColLayout(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Monthly Chart Drag Scrolling
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    if (scrollRef.current.scrollWidth <= scrollRef.current.clientWidth) return;
    setIsDragging(true);
    setStartX(e.pageX - scrollRef.current.offsetLeft);
    setScrollLeft(scrollRef.current.scrollLeft);
    scrollRef.current.style.cursor = 'grabbing';
  };

  const handleMouseLeave = () => {
    if (isDragging) {
      setIsDragging(false);
      scrollRef.current.style.cursor = '';
    }
  };

  const handleMouseUp = () => {
    if (isDragging) {
      setIsDragging(false);
      scrollRef.current.style.cursor = '';
    }
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    scrollRef.current.scrollLeft = scrollLeft - walk;
  };

  // Legend Drag Scrolling
  const [isLegendDragging, setIsLegendDragging] = useState(false);
  const [legendStartX, setLegendStartX] = useState(0);
  const [legendScrollLeft, setLegendScrollLeft] = useState(0);

  const handleLegendMouseDown = (e) => {
    if (e.button !== 0) return;
    if (legendScrollRef.current.scrollWidth <= legendScrollRef.current.clientWidth) return;
    setIsLegendDragging(true);
    setLegendStartX(e.pageX - legendScrollRef.current.offsetLeft);
    setLegendScrollLeft(legendScrollRef.current.scrollLeft);
    legendScrollRef.current.style.cursor = 'grabbing';
  };

  const handleLegendMouseLeave = () => {
    if (isLegendDragging) {
      setIsLegendDragging(false);
      legendScrollRef.current.style.cursor = '';
    }
  };

  const handleLegendMouseUp = () => {
    if (isLegendDragging) {
      setIsLegendDragging(false);
      legendScrollRef.current.style.cursor = '';
    }
  };

  const handleLegendMouseMove = (e) => {
    if (!isLegendDragging) return;
    e.preventDefault();
    const x = e.pageX - legendScrollRef.current.offsetLeft;
    const walk = (x - legendStartX) * 1.5;
    legendScrollRef.current.scrollLeft = legendScrollLeft - walk;
  };

  useEffect(() => {
    // Immediately synchronize latest state on mount in case data loaded during route transition
    const syncLatest = () => {
      setAnalytics(db.getAnalytics());
      setActivityDates(getActivityDates(db.getApplications()));
      setIsSyncing(db.getSyncState() === 'SYNCING');
    };

    syncLatest();

    const handleDataChange = () => {
      syncLatest();
    };
    const handleSyncState = (e) => {
      setIsSyncing(e.detail?.state === 'SYNCING');
      syncLatest();
    };

    window.addEventListener('applytrack_data_change', handleDataChange);
    window.addEventListener('applytrack_sync_state', handleSyncState);
    window.addEventListener('applytrack_auth_change', syncLatest);
    return () => {
      window.removeEventListener('applytrack_data_change', handleDataChange);
      window.removeEventListener('applytrack_sync_state', handleSyncState);
      window.removeEventListener('applytrack_auth_change', syncLatest);
    };
  }, []);

  // Safety auto-settle: Never let Dashboard stay stuck in isSyncing if sync settled or timed out
  useEffect(() => {
    if (isSyncing) {
      const timer = setTimeout(() => {
        setIsSyncing(false);
        setAnalytics(db.getAnalytics());
        setActivityDates(getActivityDates(db.getApplications()));
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [isSyncing]);

  useEffect(() => {
    if (isSyncing && analytics.total === 0) {
      setDashboardMessage('Syncing your applications from the cloud...');
      return;
    }
    // Set initial message immediately
    setDashboardMessage(getDashboardMessage(analytics.total));

    // Rotate message every 10 seconds
    const interval = setInterval(() => {
      setDashboardMessage(getDashboardMessage(analytics.total));
    }, 10000);

    return () => clearInterval(interval);
  }, [analytics.total, isSyncing]);

  const handleNavigateToApps = (filterType, value) => {
    // Reset all filters first, then apply the selected one
    const newFilters = {
      searchQuery: '',
      statusFilter: 'All',
      selectedResume: 'All',
      selectedPlatform: 'All',
      dateFilterMode: 'All',
      dateMonth: '',
      dateYear: ''
    };

    if (filterType === 'status') {
      newFilters.statusFilter = value;
    } else if (filterType === 'platform') {
      newFilters.statusFilter = 'Platform';
      newFilters.selectedPlatform = value;
    } else if (filterType === 'resume') {
      newFilters.statusFilter = 'Resume';
      newFilters.selectedResume = value;
    } else if (filterType === 'month') {
      const monthMap = {
        'Jan': '1', 'Feb': '2', 'Mar': '3', 'Apr': '4', 'May': '5', 'Jun': '6',
        'Jul': '7', 'Aug': '8', 'Sep': '9', 'Oct': '10', 'Nov': '11', 'Dec': '12'
      };
      newFilters.statusFilter = 'Date';
      newFilters.dateBasis = 'created';
      newFilters.dateFilterMode = 'Month';
      newFilters.dateMonth = monthMap[value.month] || (new Date().getMonth() + 1).toString();
      newFilters.dateYear = value.year ? value.year.toString() : new Date().getFullYear().toString();
    }

    setFilters(newFilters);
    setActiveTab('applications');
  };

  // Handler for when a day is clicked in the activity grid
  const handleDayClick = (ymd) => {
    setFilters({
      searchQuery: '',
      statusFilter: 'Date',
      selectedResume: 'Select---',
      selectedPlatform: 'LinkedIn',
      dateBasis: 'created',
      dateFilterMode: 'Day',
      dateMonth: (new Date().getMonth() + 1).toString(),
      dateYear: new Date().getFullYear().toString(),
      dateSpecificDay: ymd,
      dateStartRange: ymd,
      dateEndRange: ymd
    });
    setActiveTab('applications');
  };

  // Monthly Chart Math (native dropdown matching ActivityGrid: Last year + qualifying years, defaulting to current year)
  const currentYearStr = new Date().getFullYear().toString();
  const monthlyActivityMap = analytics.monthlyActivity || {};
  const qualifyingYears = Object.keys(monthlyActivityMap)
    .filter((y) => Object.values(monthlyActivityMap[y] || {}).some((count) => count > 0));
  const availableYears = [...new Set([currentYearStr, ...qualifyingYears])].sort((a, b) => Number(b) - Number(a));
  const activeMonthlySelection =
    selectedYear === 'last' || availableYears.includes(selectedYear) ? selectedYear : currentYearStr;
  const monthsList = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyBars = activeMonthlySelection === 'last'
    ? (() => {
        const now = new Date();
        const items = [];
        for (let offset = 11; offset >= 0; offset -= 1) {
          const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
          const y = d.getFullYear();
          const m = monthsList[d.getMonth()];
          const count = monthlyActivityMap[String(y)]?.[m] || 0;
          items.push({ key: `${y}-${m}`, month: m, year: y, count });
        }
        return items;
      })()
    : monthsList.map((month) => ({
        key: `${activeMonthlySelection}-${month}`,
        month,
        year: Number(activeMonthlySelection),
        count: monthlyActivityMap[activeMonthlySelection]?.[month] || 0
      }));
  const maxApplicationsInMonth = Math.max(...monthlyBars.map((item) => item.count), 1);
  const isMonthlyActivityEmpty = !monthlyBars.some((item) => item.count > 0);

  // Measure Platforms card vs Resume table height on 2-column screens so Resume matches Platforms when collapsed
  useEffect(() => {
    if (!isTwoColLayout || analytics.resumeStats.length === 0 || analytics.platforms.length === 0) {
      setResumeHeights({ canCollapse: false, collapsedHeight: null, fullHeight: null });
      return undefined;
    }

    const measure = () => {
      const platEl = platformsCardRef.current;
      const resumeCardEl = resumeCardRef.current;
      const headerEl = resumeHeaderRef.current;
      const tableWrapEl = resumeTableWrapRef.current;
      if (!platEl || !resumeCardEl || !headerEl || !tableWrapEl) return;

      const platHeight = platEl.offsetHeight;
      const cardStyle = window.getComputedStyle(resumeCardEl);
      const headerStyle = window.getComputedStyle(headerEl);
      const padV = (parseFloat(cardStyle.paddingTop) || 0) + (parseFloat(cardStyle.paddingBottom) || 0);
      const borderV = (parseFloat(cardStyle.borderTopWidth) || 0) + (parseFloat(cardStyle.borderBottomWidth) || 0);
      const headerH = headerEl.offsetHeight + (parseFloat(headerStyle.marginBottom) || 0);
      const chromeWithoutToggle = padV + borderV + headerH;
      const toggleBarHeight = 44; // height + spacing of the View more/less button bar
      const fullHeight = tableWrapEl.scrollHeight;
      const availableWithoutToggle = Math.floor(platHeight - chromeWithoutToggle);

      if (fullHeight > availableWithoutToggle + 8) {
        const collapsedHeight = Math.max(120, Math.floor(platHeight - chromeWithoutToggle - toggleBarHeight));
        setResumeHeights({ canCollapse: true, collapsedHeight, fullHeight });
      } else {
        setResumeHeights({ canCollapse: false, collapsedHeight: null, fullHeight });
      }
    };

    const rafId = requestAnimationFrame(measure);
    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      if (platformsCardRef.current) observer.observe(platformsCardRef.current);
      if (resumeTableWrapRef.current) observer.observe(resumeTableWrapRef.current);
    }
    window.addEventListener('resize', measure);

    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isTwoColLayout, analytics.platforms.length, analytics.resumeStats.length]);

  const handleToggleResumes = () => {
    const nextExpanded = !isResumesExpanded;
    setIsResumesExpanded(nextExpanded);

    if (typeof window === 'undefined' || !resumeCardRef.current) return;

    if (nextExpanded) {
      // Gently scroll down as card expands, while guaranteeing the card's top stays visible in the viewport
      setTimeout(() => {
        const cardEl = resumeCardRef.current;
        if (!cardEl) return;
        const rect = cardEl.getBoundingClientRect();
        const extraHeight = Math.max(0, (resumeHeights.fullHeight || 0) - (resumeHeights.collapsedHeight || 0));
        const projectedBottom = rect.bottom + extraHeight;
        const viewportH = window.innerHeight;
        const topSafeMargin = 24;

        if (projectedBottom > viewportH - 16) {
          const neededScroll = projectedBottom - viewportH + 24;
          const maxScrollKeepingTopVisible = Math.max(0, rect.top - topSafeMargin);
          const scrollDelta = Math.min(neededScroll, maxScrollKeepingTopVisible);
          if (scrollDelta > 8) {
            window.scrollBy({ top: scrollDelta, behavior: 'smooth' });
          }
        }
      }, 120);
    } else {
      // On collapse, if the card top was scrolled above the viewport, gently bring it back into view
      setTimeout(() => {
        const cardEl = resumeCardRef.current;
        if (!cardEl) return;
        const rect = cardEl.getBoundingClientRect();
        if (rect.top < 24) {
          window.scrollBy({ top: rect.top - 24, behavior: 'smooth' });
        }
      }, 100);
    }
  };





  return (
    <div className="content-container dashboard-container animate-fade-in">
      {/* Dashboard Header */}
      <div className="dashboard-header">
        <h2 className="dashboard-greeting">
          Your Personal Job Tracker
          {(import.meta.env.VITE_DEPLOY_BRANCH === 'staging' || import.meta.env.VITE_DEPLOY_ENV === 'preview') && (
            <span className="dashboard-env-tag">staging</span>
          )}
        </h2>
        <p className="dashboard-subtext">
          {dashboardMessage}
        </p>
      </div>

      {/* Overview Stats Card */}
      <div
        className="overview-card card-base card-interactive"
        onClick={() => handleNavigateToApps('status', 'All')}
      >
        <div className="overview-top">
          <div>
            <span className="overview-title">Total Applications</span>
            <div className="overview-count">
              {isSyncing && analytics.total === 0 ? (
                <span style={{ opacity: 0.5, fontSize: '1.8rem', letterSpacing: '2px' }}>•••</span>
              ) : (
                analytics.total
              )}
            </div>
          </div>
          <div className="overview-badges">
            <div className="activity-badge">
              <span>This Week</span>
              <span className="activity-badge-count">
                {isSyncing && analytics.total === 0 ? '—' : analytics.applicationsThisWeek}
              </span>
            </div>
            <div className="activity-badge">
              <span>This Month</span>
              <span className="activity-badge-count">
                {isSyncing && analytics.total === 0 ? '—' : analytics.applicationsThisMonth}
              </span>
            </div>
          </div>
        </div>

        {analytics.total === 0 && (
          <div className="overview-empty-action">
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (!isSyncing) setActiveTab('add-job');
              }}
              disabled={isSyncing}
              className={`btn-primary ${isSyncing ? 'btn-disabled' : ''}`}
              style={isSyncing ? { opacity: 0.65, cursor: 'not-allowed', pointerEvents: 'none' } : {}}
            >
              {isSyncing ? 'Syncing Applications...' : 'Add Your First Application'}
            </button>
          </div>
        )}
      </div>

      {/* Status Cards Grid */}
      <div className="status-cards-grid">
        <div
          className="status-stat-card card-base card-interactive"
          style={{ backgroundColor: 'var(--warning-amber-tint)' }}
          onClick={() => handleNavigateToApps('status', 'Applied')}
        >
          <span className="status-card-header" style={{ color: 'var(--warning-amber)' }}>Applied</span>
          <span className="status-card-count" style={{ color: 'var(--warning-amber)' }}>{analytics.applied}</span>
        </div>
        <div
          className="status-stat-card card-base card-interactive"
          style={{ backgroundColor: 'var(--saved-gray-tint)' }}
          onClick={() => handleNavigateToApps('status', 'Saved')}
        >
          <span className="status-card-header" style={{ color: 'var(--saved-gray)' }}>Saved</span>
          <span className="status-card-count" style={{ color: 'var(--saved-gray)' }}>{analytics.saved}</span>
        </div>
        <div
          className="status-stat-card card-base card-interactive"
          style={{ backgroundColor: 'var(--accent-green-tint)' }}
          onClick={() => handleNavigateToApps('status', 'Interview')}
        >
          <span className="status-card-header" style={{ color: 'var(--accent-green)' }}>Interviews</span>
          <span className="status-card-count" style={{ color: 'var(--accent-green)' }}>{analytics.interviews}</span>
        </div>
        <div
          className="status-stat-card card-base card-interactive"
          style={{ backgroundColor: 'var(--link-blue-tint)' }}
          onClick={() => handleNavigateToApps('status', 'Offer')}
        >
          <span className="status-card-header" style={{ color: 'var(--link-blue)' }}>Offers</span>
          <span className="status-card-count" style={{ color: 'var(--link-blue)' }}>{analytics.offers}</span>
        </div>
        <div
          className="status-stat-card card-base card-interactive"
          style={{ backgroundColor: 'var(--error-red-tint)' }}
          onClick={() => handleNavigateToApps('status', 'Rejected')}
        >
          <span className="status-card-header" style={{ color: 'var(--error-red)' }}>Rejected</span>
          <span className="status-card-count" style={{ color: 'var(--error-red)' }}>{analytics.rejected}</span>
        </div>
        <div
          className="status-stat-card card-base card-interactive"
          style={{ backgroundColor: 'rgba(47, 58, 74, 0.05)' }}
          onClick={() => handleNavigateToApps('status', 'Response')}
        >
          <span className="status-card-header" style={{ color: 'var(--brand-primary)' }}>Response</span>
          <span className="status-card-count" style={{ color: 'var(--brand-primary)' }}>{analytics.responses}</span>
        </div>
      </div>

      {/* Activity Grid */}
      <ActivityGrid
        dates={activityDates}
        isLoading={isSyncing && analytics.total === 0}
        onDayClick={handleDayClick}
      />

      {/* Conversion Rates Section */}
      <div className={`conversion-rates-card card-base${analytics.total === 0 ? ' empty' : ''}`}>
        <div className="chart-header">
          <h3 className="section-title" style={{ margin: 0 }}>Conversion Rates</h3>
        </div>
        {analytics.total === 0 ? (
          <div className="card-empty-text">
            No conversion rates available. Add applications with different statuses to calculate your success and interview rates.
          </div>
        ) : (
          <div className="rates-container">
            <CircularProgressRing
              label="Success"
              percentage={analytics.successRate}
              color="var(--link-blue)"
            />
            <CircularProgressRing
              label="Interview"
              percentage={analytics.interviewRate}
              color="var(--accent-green)"
            />
            <CircularProgressRing
              label="Rejection"
              percentage={analytics.rejectionRate}
              color="var(--error-red)"
            />
            <CircularProgressRing
              label="Response"
              percentage={analytics.responseRate}
              color="var(--brand-primary)"
            />
          </div>
        )}
      </div>

      {/* Double Column Section (Charts & platform list) */}
      <div className="dashboard-grid-2">
        {/* Status Distribution */}
        <div className={`card-base donut-chart-container${analytics.total === 0 ? ' empty' : ''}`}>
          <div className="chart-header" style={{ width: '100%' }}>
            <h3 className="section-title" style={{ margin: 0 }}>Status Distribution</h3>
          </div>
          {analytics.total === 0 ? (
            <div className="card-empty-text">
              Add applications to see your status distribution chart.
            </div>
          ) : (
            <>
              <DonutChart total={analytics.total} statusDistribution={analytics.statusDistribution} />
              <div
                className="donut-legend"
                ref={legendScrollRef}
                onMouseDown={handleLegendMouseDown}
                onMouseLeave={handleLegendMouseLeave}
                onMouseUp={handleLegendMouseUp}
                onMouseMove={handleLegendMouseMove}
              >
                {analytics.statusDistribution.map((slice, idx) => (
                  <div
                    key={idx}
                    className="legend-item"
                  >
                    <span className="legend-color" style={{ backgroundColor: slice.color }}></span>
                    <span style={{ color: 'var(--text-secondary)' }}>{slice.name} ({slice.count})</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Monthly Activity Section */}
        <div className={`card-base monthly-activity-card${isMonthlyActivityEmpty ? ' empty' : ''}`}>
          <div className="chart-header">
            <h3 className="section-title" style={{ margin: 0 }}>Monthly Activity</h3>
            <select
              className="ag-select"
              value={activeMonthlySelection}
              disabled={isSyncing && analytics.total === 0}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Select year for monthly activity"
            >
              <option value="last">Last year</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {isMonthlyActivityEmpty ? (
            <div className="card-empty-text">
              No application activity recorded in {activeMonthlySelection === 'last' ? 'the last year' : activeMonthlySelection}. Try adding or editing applications to see activity.
            </div>
          ) : (
            <>
              {/* Less/More Active Legend matching native Compose BarChart */}
              <div className="activity-legend">
                <span className="legend-text">Less Active</span>
                <div className="legend-gradient-bar"></div>
                <span className="legend-text">More Active</span>
              </div>

              {/* Scrollable drag-to-scroll chart wrapper */}
              <div
                className="activity-chart-scroll-container"
                ref={scrollRef}
                onMouseDown={handleMouseDown}
                onMouseLeave={handleMouseLeave}
                onMouseUp={handleMouseUp}
                onMouseMove={handleMouseMove}
              >
                <div className="activity-chart-inner">
                  {monthlyBars.map(({ key, month, year, count }) => {
                    const percentHeight = (count / maxApplicationsInMonth) * 100;
                    const barColor = getBarColor(count, maxApplicationsInMonth);
                    const barBackground = count > 0 ? `linear-gradient(to bottom, ${barColor}, ${barColor}80)` : 'transparent';

                    return (
                      <div key={key} className="chart-bar-column">
                        <div className="chart-bar-container">
                          {count > 0 && (
                            <div
                              className="chart-bar"
                              style={{
                                height: `${percentHeight}%`,
                                background: barBackground,
                                border: `1px solid ${barColor}4d`
                              }}
                              onClick={() => handleNavigateToApps('month', { month, year })}
                              title={`${count} ${count === 1 ? 'activity' : 'activities'} (${month} ${year})`}
                            />
                          )}
                        </div>
                        <span
                          className="chart-bar-count"
                          style={{
                            color: count > 0 ? barColor : 'var(--text-secondary)',
                            opacity: count > 0 ? 1 : 0.5
                          }}
                        >
                          {count}
                        </span>
                        <span className="chart-label">{month}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Double Column Section (Platform & Resume effectiveness) */}
      <div className="dashboard-grid-2 dashboard-bottom-grid">
        {/* Platform Breakdown */}
        <div
          ref={platformsCardRef}
          className={`card-base platform-breakdown-card${analytics.platforms.length === 0 ? ' empty' : ''}`}
        >
          <div className="chart-header">
            <h3 className="section-title" style={{ margin: 0 }}>Platforms</h3>
          </div>
          {analytics.platforms.length === 0 ? (
            <div className="card-empty-text">
              No platform data recorded yet. Add platforms to your applications to see breakdown.
            </div>
          ) : (
            <div className="platform-list">
              {analytics.platforms.map((p, idx) => {
                const maxCount = Math.max(...analytics.platforms.map(item => item.count), 1);
                const barPercent = (p.count / maxCount) * 100;
                return (
                  <div
                    key={idx}
                    className="platform-row"
                    onClick={() => handleNavigateToApps('platform', p.name)}
                  >
                    <div className="platform-row-info">
                      <span style={{ color: 'var(--brand-primary)' }}>{p.name}</span>
                      <span style={{ color: 'var(--text-secondary)' }}>{p.count}</span>
                    </div>
                    <div className="platform-bar-container">
                      <div className="platform-bar-fill" style={{ width: `${barPercent}%` }}></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Resume Effectiveness Section */}
        <div
          ref={resumeCardRef}
          className={`card-base resume-leaderboard-card${analytics.resumeStats.length === 0 ? ' empty' : ''}`}
        >
          <div className="chart-header" ref={resumeHeaderRef}>
            <h3 className="section-title" style={{ margin: 0 }}>Resume Effectiveness</h3>
          </div>
          {analytics.resumeStats.length === 0 ? (
            <div className="card-empty-text">
              No resumes attached yet. Attach a CV/resume to applications to track which works best.
            </div>
          ) : (
            <>
              <div
                className={`resume-table-clip${resumeHeights.canCollapse && !isResumesExpanded ? ' is-collapsed' : ''}`}
                style={
                  resumeHeights.canCollapse
                    ? {
                        maxHeight: `${isResumesExpanded ? resumeHeights.fullHeight : resumeHeights.collapsedHeight}px`
                      }
                    : undefined
                }
              >
                <div className="resume-table-wrapper" ref={resumeTableWrapRef}>
              <table className="resume-table">
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>Resume</th>
                    <th style={{ textAlign: 'center', width: '45px' }}>Used</th>
                    <th style={{ textAlign: 'center', width: '45px', color: 'var(--accent-green)' }}>Int.</th>
                    <th style={{ textAlign: 'center', width: '45px', color: 'var(--link-blue)' }}>Offer</th>
                    <th style={{ textAlign: 'center', width: '45px', color: 'var(--error-red)' }}>Rej.</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.resumeStats.map((r, idx) => {
                    const displayName = r.resumeName.replace(/\.(pdf|docx|doc)$/i, '');
                    return (
                      <tr key={idx}>
                        <td style={{ textAlign: 'left' }}>
                          <div
                            className="resume-tag-name"
                            title={r.resumeName}
                            onClick={() => handleNavigateToApps('resume', r.resumeName)}
                          >
                            {displayName}
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {r.totalUsed}
                        </td>
                        <td style={{ textAlign: 'center', color: 'var(--accent-green)' }}>
                          {r.interviewCount}
                        </td>
                        <td style={{ textAlign: 'center', color: 'var(--link-blue)' }}>
                          {r.offerCount}
                        </td>
                        <td style={{ textAlign: 'center', color: 'var(--error-red)' }}>
                          {r.rejectedCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
                </div>
              </div>
              {resumeHeights.canCollapse && (
                <div className="resume-expand-footer">
                  <button
                    type="button"
                    className="resume-expand-btn"
                    onClick={handleToggleResumes}
                    aria-expanded={isResumesExpanded}
                  >
                    <span>{isResumesExpanded ? 'View less' : 'View more'}</span>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`resume-expand-chevron${isResumesExpanded ? ' is-expanded' : ''}`}
                      aria-hidden="true"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
