import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import {
  ArcElement, BarController, BarElement, CategoryScale, Chart, DoughnutController,
  Filler, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip,
} from 'chart.js';
import { AVATARS, getDefaultState } from './data/demo.js';
import { loadState, saveState } from './data/storage.js';
import { renderIcons } from './ui/icons.js';
import './styles/dashboard.css';

Chart.register(
  ArcElement, BarController, BarElement, CategoryScale, DoughnutController,
  Filler, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip,
);

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

window.handleImgError = function (imgEl, initials) {
  if (!imgEl || imgEl.dataset.fallbackApplied) return;
  imgEl.dataset.fallbackApplied = '1';
  const label = (initials || 'HR').slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#E0E7FF"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#4338CA" font-family="Inter Variable,sans-serif" font-weight="700" font-size="34">${label}</text></svg>`;
  imgEl.src = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
};

function generateId(prefix) {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function showToast(message, type) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const colors = {
    success: 'bg-obsidian text-white border-mint-500/40',
    info: 'bg-obsidian text-white border-brand-400/40',
    warning: 'bg-obsidian text-white border-accent-500/40',
    error: 'bg-rose-600 text-white border-rose-400/40',
  };
  const icons = {
    success: 'check-circle-2',
    info: 'info',
    warning: 'alert-triangle',
    error: 'x-circle',
  };
  const iconColor = type === 'success' ? 'text-mint-400' : type === 'warning' ? 'text-accent-400' : type === 'error' ? 'text-white' : 'text-brand-400';
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-float text-[13px] font-medium animate-enter ${colors[type] || colors.info}`;
  toast.innerHTML = `<i data-lucide="${icons[type] || 'info'}" class="w-4 h-4 shrink-0 ${iconColor}"></i><span>${escapeHtml(message)}</span>`;
  stack.appendChild(toast);
  renderIcons();
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3000);
}

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

let state = loadState();

// Table UI ephemeral states per section (search, filter, sort, pagination, bulk selection)
const tableState = {
  medications: { search: '', category: 'All', status: 'All', sortKey: 'name', sortDir: 'asc', page: 1, pageSize: 5, selected: new Set() },
  appointments: { search: '', specialty: 'All', status: 'All', sortKey: 'date', sortDir: 'asc', page: 1, pageSize: 5, selected: new Set() },
  doctors: { search: '', specialty: 'All', status: 'All', sortKey: 'name', sortDir: 'asc', page: 1, pageSize: 5, selected: new Set() },
  notifications: { search: '', category: 'All', status: 'All', sortKey: 'time', sortDir: 'asc', page: 1, pageSize: 5, selected: new Set() },
};

/* ============================================================
   3. CHART LIFECYCLE MANAGER (Zero "Canvas already in use")
============================================================ */
const chartInstances = {};

function destroyAllCharts() {
  Object.keys(chartInstances).forEach((key) => {
    try {
      if (chartInstances[key]) {
        chartInstances[key].destroy();
      }
    } catch (e) {
      // ignore
    }
    delete chartInstances[key];
  });
}

function createChartSafe(canvasId, config) {
  const el = document.getElementById(canvasId);
  if (!el) return null;
  if (chartInstances[canvasId]) {
    try { chartInstances[canvasId].destroy(); } catch (e) {}
    delete chartInstances[canvasId];
  }
  const ctx = el.getContext('2d');
  const chart = new Chart(ctx, config);
  chartInstances[canvasId] = chart;
  return chart;
}

/* ============================================================
   4. COMPUTED METRICS (Real-time CRUD Sync)
============================================================ */
function computeStats() {
  const periodMult = state.statPeriod === 'Week' ? 0.25 : state.statPeriod === 'Year' ? 12 : 1;
  const activeMeds = state.medications.filter((m) => m.status === 'Active');
  const avgAdherence = state.medications.length
    ? Math.round(state.medications.reduce((s, m) => s + (Number(m.adherence) || 85), 0) / state.medications.length)
    : 0;
  const dentistVisits = state.appointments.filter((a) => a.specialty.toLowerCase().includes('dent')).length;
  const physioProg = state.programs.find((p) => p.name.toLowerCase().includes('physio')) || { completed: 1, total: 6 };
  const immunProg = state.programs.find((p) => p.name.toLowerCase().includes('immun')) || { completed: 1, total: 2 };

  const medDaysTotal = Math.max(7, Math.round(24 * periodMult));
  const medDaysDone = Math.min(medDaysTotal, Math.round((avgAdherence / 100) * medDaysTotal * 0.72 + activeMeds.length));

  const activityHours = (state.user.weeklyGoalHours * periodMult).toFixed(1);
  const hWhole = Math.floor(activityHours);
  const hMins = Math.round((activityHours - hWhole) * 60);

  const physioTotal = Math.max(14, Math.round(61 * periodMult));
  const physioDone = Math.min(physioTotal, Math.round((physioProg.completed / Math.max(1, physioProg.total)) * physioTotal + 13 * periodMult));

  const immunTotal = Math.max(14, Math.round(61 * periodMult));
  const immunDone = Math.min(immunTotal, Math.round((immunProg.completed / Math.max(1, immunProg.total)) * immunTotal));

  const metrics = [
    {
      key: 'Activity',
      label: 'Activity',
      value: `${hWhole} h ${String(hMins).padStart(2, '0')} min`,
      achieved: Number(activityHours) >= 12 * periodMult,
      pct: Math.min(100, Math.round((Number(activityHours) / (20 * periodMult)) * 100)),
      bg: 'bg-brand-100',
      text: 'text-brand-600',
      icon: 'heart-pulse',
      color: '#4F46E5',
    },
    {
      key: 'Physiotherapy',
      label: 'Physiotherapy',
      value: `${physioDone}/${physioTotal} days`,
      achieved: physioDone / physioTotal >= 0.55,
      pct: Math.round((physioDone / physioTotal) * 100),
      bg: 'bg-mint-100',
      text: 'text-mint-600',
      icon: 'accessibility',
      color: '#10B981',
    },
    {
      key: 'Dentist',
      label: 'Dentist',
      value: `${Math.min(dentistVisits, 2)}/2 visits`,
      achieved: dentistVisits >= 1,
      pct: Math.min(100, Math.round((dentistVisits / 2) * 100)),
      bg: 'bg-accent-100',
      text: 'text-accent-600',
      icon: 'smile',
      color: '#F59E0B',
    },
    {
      key: 'Medications',
      label: 'Medications',
      value: `${medDaysDone}/${medDaysTotal} days`,
      achieved: avgAdherence >= 80,
      pct: Math.round((medDaysDone / medDaysTotal) * 100),
      bg: 'bg-accent-100',
      text: 'text-accent-600',
      icon: 'pill',
      color: '#F59E0B',
    },
    {
      key: 'Immunity',
      label: 'Immunity',
      value: `${immunDone}/${immunTotal} days`,
      achieved: immunDone / immunTotal >= 0.60,
      pct: Math.round((immunDone / immunTotal) * 100),
      bg: 'bg-violet-100',
      text: 'text-violet-600',
      icon: 'shield',
      color: '#7C3AED',
    },
    {
      key: 'Surveys',
      label: 'Surveys',
      value: `1/1 visits`,
      achieved: true,
      pct: 100,
      bg: 'bg-mint-100',
      text: 'text-mint-600',
      icon: 'clipboard-check',
      color: '#10B981',
    },
  ];

  const achievedCount = metrics.filter((m) => m.achieved).length;
  return { metrics, achievedCount, totalGoals: metrics.length, avgAdherence };
}

/* ============================================================
   5. RENDER TOPBAR, NAVIGATION, RIGHT SIDEBAR
============================================================ */
function renderShellMeta() {
  const greetingEl = document.getElementById('topbarGreeting');
  const subtitleEl = document.getElementById('topbarSubtitle');
  const crumbEl = document.getElementById('topbarBreadcrumb');
  const titles = {
    dashboard: { title: `Hey, ${state.user.firstName}!`, sub: 'Explore your health dashboard with sample data.', crumb: 'Overview' },
    schedule: { title: 'Appointments & Schedule', sub: 'Manage visits, consultations, and clinic bookings', crumb: 'Schedule' },
    doctors: { title: 'Specialists Directory', sub: 'Your care team, ratings, and consultation history', crumb: 'Specialists' },
    notifications: { title: 'Notification Center', sub: 'Medication alerts, visit updates, and program milestones', crumb: 'Alerts' },
    settings: { title: 'Profile & Health Settings', sub: 'Customize personal details, goals, and local data', crumb: 'Settings' },
  };
  const meta = titles[state.activeTab] || titles.dashboard;
  if (greetingEl) greetingEl.textContent = meta.title;
  if (subtitleEl) subtitleEl.textContent = meta.sub;
  if (crumbEl) crumbEl.textContent = meta.crumb;

  // Sync avatars & profile dropdown
  ['desktopUserAvatar', 'mobileUserAvatar', 'dropdownAvatar'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.src = state.user.avatar || AVATARS.user;
  });
  const dn = document.getElementById('dropdownUserName');
  const de = document.getElementById('dropdownUserEmail');
  if (dn) dn.textContent = state.user.fullName;
  if (de) de.textContent = state.user.email;

  // Sync unread notification badges
  const unread = state.notifications.filter((n) => !n.read).length;
  const countEl = document.getElementById('topbarNotifCount');
  const sideDot = document.getElementById('sidebarNotifDot');
  const mobDot = document.getElementById('mobileNotifDot');
  const dropBadge = document.getElementById('notifDropdownBadge');
  if (countEl) {
    countEl.textContent = unread;
    countEl.classList.toggle('hidden', unread === 0);
  }
  if (sideDot) sideDot.classList.toggle('hidden', unread === 0);
  if (mobDot) mobDot.classList.toggle('hidden', unread === 0);
  if (dropBadge) dropBadge.textContent = `${unread} new`;

  // Active nav buttons
  document.querySelectorAll('.nav-trigger[data-nav]').forEach((btn) => {
    const isIconNav = btn.classList.contains('w-10');
    if (!isIconNav) return;
    const active = btn.dataset.nav === state.activeTab;
    btn.className = `nav-trigger has-tooltip relative w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 ${
      active
        ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/40 scale-105'
        : 'text-slate-400 hover:text-white hover:bg-white/10'
    }`;
  });
  document.querySelectorAll('.mobile-nav-item[data-nav]').forEach((btn) => {
    const active = btn.dataset.nav === state.activeTab;
    btn.className = `mobile-nav-item w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
      active ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-white/10'
    }`;
  });

  // Show right panel cleanly on dashboard (and keep accessible on desktop)
  const rightPanel = document.getElementById('rightPanel');
  if (rightPanel) {
    rightPanel.classList.toggle('hidden', state.activeTab !== 'dashboard');
  }
}

function renderRightSidebar() {
  // 1. Program Cards
  const grid = document.getElementById('programCardsGrid');
  if (grid) {
    grid.innerHTML = state.programs
      .map((p) => {
        const pct = Math.min(100, Math.round((p.completed / Math.max(1, p.total)) * 100));
        const cardTheme =
          p.theme === 'indigo'
            ? 'bg-brand-100/75 border-brand-200/70'
            : 'bg-violet-100/80 border-violet-200/70';
        return `
          <button type="button" data-program-id="${escapeHtml(p.id)}" class="program-card-btn card-rings text-left rounded-[20px] border p-4 flex flex-col justify-between min-h-[156px] interactive-card ${cardTheme}">
            <div class="flex items-start justify-between">
              <span class="text-[10px] font-bold uppercase tracking-widest text-slate-600">PROGRAM</span>
              <span class="w-8 h-8 rounded-full bg-white/75 text-slate-800 flex items-center justify-center shadow-sm">
                <i data-lucide="${escapeHtml(p.icon || 'shield-check')}" class="w-4 h-4"></i>
              </span>
            </div>
            <div class="mt-5">
              <h3 class="text-[15px] font-bold text-slate-900 leading-tight">${escapeHtml(p.name)}</h3>
              <div class="mt-3 w-full h-[3px] bg-slate-900/10 rounded-full overflow-hidden">
                <div class="h-full bg-obsidian rounded-full transition-all duration-500" style="width:${pct}%"></div>
              </div>
              <div class="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>${escapeHtml(p.duration)}</span>
                <span class="font-semibold text-slate-700">${p.completed}/${p.total}</span>
              </div>
            </div>
          </button>
        `;
      })
      .join('');
  }

  // 2. Calendar Strip (Base week: Mon Dec 21 - Sun Dec 27, 2026)
  const baseMonday = new Date(2026, 11, 21 + state.calendarWeekOffset * 7);
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const midWeek = new Date(baseMonday);
  midWeek.setDate(baseMonday.getDate() + 3);
  const monthEl = document.getElementById('calendarMonthLabel');
  if (monthEl) monthEl.textContent = `${monthNames[midWeek.getMonth()]} ${midWeek.getFullYear()}`;

  const strip = document.getElementById('calendarDaysStrip');
  if (strip) {
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const isSelected = iso === state.selectedCalendarDate;
      const hasVisit = state.appointments.some((a) => a.date === iso);
      html += `
        <button type="button" data-cal-date="${iso}" class="cal-day-btn flex flex-col items-center justify-center py-2.5 rounded-full transition-all duration-200 ${
          isSelected
            ? 'bg-obsidian text-white shadow-md scale-[1.03]'
            : 'text-slate-700 hover:bg-brand-50'
        }">
          <span class="text-[10px] font-semibold uppercase tracking-wide ${isSelected ? 'text-slate-300' : 'text-slate-400'}">${DAYS[i]}</span>
          <span class="text-[13px] font-bold mt-1.5">${d.getDate()}</span>
          <span class="w-1 h-1 rounded-full mt-1 ${hasVisit ? (isSelected ? 'bg-brand-400' : 'bg-brand-600') : 'bg-transparent'}"></span>
        </button>
      `;
    }
    strip.innerHTML = html;
  }

  // 3. Appointments list under calendar
  const listEl = document.getElementById('rightAppointmentsList');
  const subLabel = document.getElementById('appointmentsSubLabel');
  const toggleBtn = document.getElementById('toggleAllVisitsBtn');
  if (toggleBtn) toggleBtn.textContent = state.showAllVisitsRight ? 'Selected day' : 'Show all';

  if (listEl) {
    const matching = state.showAllVisitsRight
      ? state.appointments.slice(0, 4)
      : state.appointments.filter((a) => a.date === state.selectedCalendarDate);

    if (subLabel) {
      subLabel.textContent = state.showAllVisitsRight
        ? `Upcoming Visits (${state.appointments.length})`
        : `Visits on ${state.selectedCalendarDate}`;
    }

    if (!matching.length) {
      listEl.innerHTML = `
        <div class="rounded-2xl border border-dashed border-slate-200 p-4 text-center">
          <p class="text-xs text-slate-500">No visits scheduled for this day.</p>
          <button type="button" id="emptyDayBookBtn" class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700">+ Book a visit</button>
        </div>
      `;
    } else {
      listEl.innerHTML = matching
        .map(
          (a) => `
        <button type="button" data-apt-detail="${escapeHtml(a.id)}" class="apt-item-btn w-full flex items-center justify-between gap-2.5 p-2 rounded-2xl hover:bg-slate-50 transition text-left group">
          <div class="flex items-center gap-3 min-w-0">
            <img src="${escapeHtml(a.doctorAvatar || AVATARS.emily)}" alt="${escapeHtml(a.doctorName)}" class="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-slate-100" onerror="window.handleImgError(this, 'DR')" />
            <div class="min-w-0">
              <p class="text-[13px] font-bold text-slate-900 truncate group-hover:text-brand-600 transition">${escapeHtml(a.specialty)}</p>
              <p class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(a.timeRange)} &nbsp; ${escapeHtml(a.doctorName)}</p>
            </div>
          </div>
          <span class="shrink-0 px-3 py-1.5 rounded-full border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 group-hover:border-brand-300 group-hover:text-brand-700 transition">${escapeHtml(a.displayTime)}</span>
        </button>
      `
        )
        .join('');
    }
  }
}

/* ============================================================
   6. MAIN VIEWS RENDERERS
============================================================ */
function renderDashboardView() {
  const { metrics, achievedCount, totalGoals } = computeStats();
  const leftMetrics = metrics.slice(0, 3);
  const rightMetrics = metrics.slice(3, 6);

  // Timeline medications (active or filtered)
  const timelineMeds = state.medications
    .filter((m) => (state.medPeriod === 'All' ? true : m.status === 'Active'))
    .slice(0, 5);

  const root = document.getElementById('viewRoot');
  root.innerHTML = `
    <!-- CARD 1: STATISTIC CARD (1:1 Layout with Interactive Chart.js Donut) -->
    <section class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/50 animate-enter delay-1">
      <div class="flex items-center justify-between mb-4">
        <div class="flex items-center gap-2.5">
          <h2 class="text-[18px] font-bold text-slate-900 tracking-tight">Statistic</h2>
          ${
            state.activeStatCategory
              ? `<button type="button" id="clearStatFilterBtn" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-50 text-brand-700 hover:bg-brand-100 transition">Filtered: ${escapeHtml(state.activeStatCategory)} <i data-lucide="x" class="w-3 h-3"></i></button>`
              : ''
          }
        </div>
        <div class="relative">
          <select id="statPeriodSelect" aria-label="Statistic time range" class="appearance-none pl-4 pr-8 py-1.5 rounded-full bg-slate-100/90 hover:bg-slate-200/70 text-[12px] font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/25 cursor-pointer transition">
            <option value="Week" ${state.statPeriod === 'Week' ? 'selected' : ''}>Week</option>
            <option value="Month" ${state.statPeriod === 'Month' ? 'selected' : ''}>Month</option>
            <option value="Year" ${state.statPeriod === 'Year' ? 'selected' : ''}>Year</option>
          </select>
          <i data-lucide="chevron-down" class="w-3.5 h-3.5 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"></i>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <!-- Left 3 Metric Items -->
        <div class="md:col-span-4 space-y-4">
          ${leftMetrics.map((m) => renderMetricRow(m)).join('')}
        </div>

        <!-- Center Interactive Radial Progress Donut Chart -->
        <div class="md:col-span-4 flex flex-col items-center justify-center">
          <div class="relative w-44 h-44 sm:w-48 sm:h-48">
            <canvas id="statisticDonutChart"></canvas>
            <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div class="w-28 h-28 rounded-full bg-slate-50/90 flex flex-col items-center justify-center shadow-inner">
                <span id="goalsCountText" class="text-[24px] font-extrabold text-slate-900 leading-none">${achievedCount}/${totalGoals}</span>
                <span class="text-[11px] font-medium text-slate-500 mt-1">goals achieved</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Right 3 Metric Items -->
        <div class="md:col-span-4 space-y-4">
          ${rightMetrics.map((m) => renderMetricRow(m)).join('')}
        </div>
      </div>
    </section>

    <!-- CARD 2: MEDICATIONS WEEKLY TIMELINE CARD (1:1 Gantt-Style Pills) -->
    <section class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/50 animate-enter delay-2">
      <div class="flex items-center justify-between mb-5">
        <h2 class="text-[18px] font-bold text-slate-900 tracking-tight">Medications</h2>
        <div class="flex items-center gap-2">
          <div class="relative">
            <select id="medPeriodSelect" aria-label="Medications view filter" class="appearance-none pl-4 pr-8 py-1.5 rounded-full bg-slate-100/90 hover:bg-slate-200/70 text-[12px] font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/25 cursor-pointer transition">
              <option value="Week" ${state.medPeriod === 'Week' ? 'selected' : ''}>Week</option>
              <option value="All" ${state.medPeriod === 'All' ? 'selected' : ''}>All Active</option>
            </select>
            <i data-lucide="chevron-down" class="w-3.5 h-3.5 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"></i>
          </div>
          <button id="addMedTimelineBtn" type="button" class="w-9 h-9 rounded-full bg-obsidian text-white hover:bg-brand-600 flex items-center justify-center transition shadow-sm" title="Add medication">
            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>

      <!-- 7-Day Horizontal Timeline -->
      <div class="overflow-x-auto pb-1">
        <div class="min-w-[520px] relative">
          <!-- Day Headers -->
          <div class="grid grid-cols-7 text-center mb-3">
            ${DAYS.map(
              (day, idx) => `
              <button type="button" data-timeline-day="${idx}" class="timeline-day-btn text-[11px] font-bold tracking-wider py-1 rounded-lg transition ${
                idx === state.selectedTimelineDay
                  ? 'text-slate-900 bg-slate-100'
                  : 'text-slate-400 hover:text-slate-700'
              }">${day}</button>
            `
            ).join('')}
          </div>

          <!-- Grid Columns + Vertical Dashed Crosshair + Medication Bars -->
          <div class="relative min-h-[146px] py-2">
            <!-- Background vertical guides -->
            <div class="absolute inset-0 grid grid-cols-7 pointer-events-none">
              ${DAYS.map(
                (_, idx) => `
                <div class="flex justify-center h-full">
                  <div class="h-full ${
                    idx === state.selectedTimelineDay
                      ? 'border-l-2 border-dashed border-slate-400/80'
                      : 'border-l border-slate-100'
                  }"></div>
                </div>
              `
              ).join('')}
            </div>

            <!-- Medication Pill Bars -->
            <div class="relative z-10 space-y-3">
              ${
                timelineMeds.length
                  ? timelineMeds
                      .map((med) => {
                        const start = Math.max(0, Math.min(6, Number(med.startDay) || 0));
                        const end = Math.max(start, Math.min(6, Number(med.endDay) || start));
                        const leftPct = (start / 7) * 100 + 2;
                        const widthPct = Math.max(24, ((end - start + 1) / 7) * 100 - 4);
                        const colorMap = {
                          indigo: 'bg-brand-100 text-brand-900 border-brand-200/80',
                          mint: 'bg-mint-100 text-emerald-950 border-mint-200/80',
                          amber: 'bg-accent-100 text-amber-950 border-amber-200/80',
                        };
                        const pillCls = colorMap[med.color] || colorMap.indigo;
                        const timeIcons = (med.timeOfDay || ['sun'])
                          .map((t) => `<i data-lucide="${t === 'moon' ? 'moon' : 'sun'}" class="w-3.5 h-3.5 opacity-70"></i>`)
                          .join('');
                        return `
                          <div class="relative h-10 flex items-center">
                            <button type="button" data-med-pill="${escapeHtml(med.id)}"
                              class="med-pill absolute h-9 rounded-full border px-2 pr-3.5 flex items-center justify-between gap-2 text-left cursor-pointer ${pillCls}"
                              style="left:${leftPct}%; width:min(${widthPct}%, calc(100% - ${leftPct}%));">
                              <span class="flex items-center gap-2 min-w-0">
                                <span class="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm text-slate-700">
                                  <i data-lucide="${escapeHtml(med.icon || 'pill')}" class="w-3.5 h-3.5"></i>
                                </span>
                                <span class="text-[12px] font-semibold truncate">${escapeHtml(med.name)}</span>
                              </span>
                              <span class="flex items-center gap-1 shrink-0">${timeIcons}</span>
                            </button>
                          </div>
                        `;
                      })
                      .join('')
                  : `<div class="py-10 text-center text-xs text-slate-400">No active medications scheduled. Click the pencil button to add one.</div>`
              }
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- CARD 3: ADHERENCE TREND CHART (Interactive Line/Area + Toggleable Legend) -->
    <section class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/50 animate-enter delay-3">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 class="text-[16px] font-bold text-slate-900">Weekly Adherence & Activity Trend</h2>
          <p class="text-xs text-slate-500">Click legend items to toggle series • Hover for exact figures</p>
        </div>
        <span class="px-3 py-1 rounded-full text-[11px] font-semibold bg-brand-50 text-brand-700">Demo data</span>
      </div>
      <div class="relative h-56">
        <canvas id="adherenceTrendChart"></canvas>
      </div>
    </section>

    <!-- CARD 4: INTERACTIVE MEDICATIONS & HEALTH RECORDS TABLE (Full CRUD + Bulk Actions) -->
    <section id="medTableSection" class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/50 animate-enter delay-4">
      ${renderMedicationsTableHtml()}
    </section>
  `;

  // Render Chart.js visualizations
  initDashboardCharts(metrics, achievedCount, totalGoals);
}

function renderMetricRow(m) {
  const isSelected = state.activeStatCategory === m.key;
  return `
    <button type="button" data-stat-cat="${escapeHtml(m.key)}" class="stat-cat-btn w-full flex items-center gap-3.5 p-2 -m-2 rounded-2xl text-left transition ${
      isSelected ? 'bg-brand-50/90 ring-1 ring-brand-200' : 'hover:bg-slate-50'
    }">
      <span class="w-10 h-10 rounded-full ${m.bg} ${m.text} flex items-center justify-center shrink-0">
        <i data-lucide="${m.icon}" class="w-[18px] h-[18px]"></i>
      </span>
      <div class="min-w-0">
        <p class="text-[12px] font-medium text-slate-500 leading-tight">${escapeHtml(m.label)}</p>
        <p class="text-[14px] font-bold text-slate-900 mt-0.5 truncate">${escapeHtml(m.value)}</p>
      </div>
    </button>
  `;
}

function initDashboardCharts(metrics, achievedCount, totalGoals) {
  // 1. Statistic Radial Progress Donut Chart
  const doneVal = achievedCount;
  const remVal = Math.max(0, totalGoals - achievedCount);
  createChartSafe('statisticDonutChart', {
    type: 'doughnut',
    data: {
      labels: ['Goals Achieved', 'Remaining Goals'],
      datasets: [
        {
          data: [doneVal, remVal],
          backgroundColor: ['#4F46E5', '#EEF2FF'],
          hoverBackgroundColor: ['#4338CA', '#E0E7FF'],
          borderWidth: 0,
          borderRadius: 20,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '82%',
      rotation: -115,
      animation: { duration: 750, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0F172A',
          padding: 10,
          cornerRadius: 10,
          callbacks: {
            label: (ctx) => {
              const pct = Math.round((ctx.raw / Math.max(1, totalGoals)) * 100);
              return ` ${ctx.label}: ${ctx.raw}/${totalGoals} (${pct}%)`;
            },
          },
        },
      },
      onClick: () => {
        state.activeStatCategory = null;
        renderCurrentView();
        showToast(`Showing all ${totalGoals} health goal categories`, 'info');
      },
    },
  });

  // 2. Weekly Adherence & Activity Line/Area Chart
  const avgAdh = state.medications.length
    ? Math.round(state.medications.reduce((s, m) => s + (Number(m.adherence) || 85), 0) / state.medications.length)
    : 85;
  const adhSeries = [
    Math.max(60, avgAdh - 7),
    Math.max(65, avgAdh - 3),
    Math.min(100, avgAdh + 2),
    avgAdh,
    Math.min(100, avgAdh + 4),
    Math.max(68, avgAdh - 2),
    Math.min(100, avgAdh + 3),
  ];
  const actSeries = [74, 80, 78, 88, 92, 85, 90];

  createChartSafe('adherenceTrendChart', {
    type: 'line',
    data: {
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      datasets: [
        {
          label: 'Medication Adherence (%)',
          data: adhSeries,
          borderColor: '#4F46E5',
          backgroundColor: 'rgba(79, 70, 229, 0.12)',
          fill: true,
          tension: 0.42,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#FFFFFF',
          pointBorderColor: '#4F46E5',
          pointBorderWidth: 2,
        },
        {
          label: 'Activity Score (%)',
          data: actSeries,
          borderColor: '#10B981',
          backgroundColor: 'rgba(16, 185, 129, 0.08)',
          fill: true,
          tension: 0.42,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#FFFFFF',
          pointBorderColor: '#10B981',
          pointBorderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { usePointStyle: true, boxWidth: 8, font: { size: 11, family: 'Inter Variable' } },
        },
        tooltip: {
          backgroundColor: '#0F172A',
          padding: 12,
          cornerRadius: 12,
        },
      },
      scales: {
        y: {
          min: 40,
          max: 100,
          grid: { color: 'rgba(148, 163, 184, 0.15)', borderDash: [4, 4] },
          ticks: { font: { size: 11 }, callback: (v) => v + '%' },
        },
        x: {
          grid: { display: false },
          ticks: { font: { size: 11 } },
        },
      },
    },
  });
}

/* ============================================================
   7. INTERACTIVE MEDICATIONS TABLE HTML
============================================================ */
function getFilteredMedications() {
  const ts = tableState.medications;
  let list = state.medications.slice();
  if (state.activeStatCategory && ['Immunity', 'Physiotherapy', 'Dentist', 'Activity'].includes(state.activeStatCategory)) {
    list = list.filter((m) => m.category === state.activeStatCategory);
  }
  if (ts.search.trim()) {
    const q = ts.search.trim().toLowerCase();
    list = list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.prescribedBy.toLowerCase().includes(q)
    );
  }
  if (ts.category !== 'All') list = list.filter((m) => m.category === ts.category);
  if (ts.status !== 'All') list = list.filter((m) => m.status === ts.status);

  list.sort((a, b) => {
    const va = a[ts.sortKey];
    const vb = b[ts.sortKey];
    const cmp = typeof va === 'number' ? va - vb : String(va || '').localeCompare(String(vb || ''));
    return ts.sortDir === 'asc' ? cmp : -cmp;
  });
  return list;
}

function renderMedicationsTableHtml() {
  const ts = tableState.medications;
  const filtered = getFilteredMedications();
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / ts.pageSize));
  if (ts.page > totalPages) ts.page = totalPages;
  const startIdx = (ts.page - 1) * ts.pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + ts.pageSize);
  const allPageSelected = pageItems.length > 0 && pageItems.every((m) => ts.selected.has(m.id));
  const selectedCount = ts.selected.size;

  const statusBadge = (status) => {
    const map = {
      Active: 'bg-mint-100 text-mint-700 border-mint-200',
      Completed: 'bg-brand-100 text-brand-700 border-brand-200',
      Paused: 'bg-accent-100 text-accent-700 border-amber-200',
    };
    return map[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const sortIcon = (key) => {
    if (ts.sortKey !== key) return '<i data-lucide="chevrons-up-down" class="w-3.5 h-3.5 text-slate-300 inline ml-1"></i>';
    return ts.sortDir === 'asc'
      ? '<i data-lucide="chevron-up" class="w-3.5 h-3.5 text-brand-600 inline ml-1"></i>'
      : '<i data-lucide="chevron-down" class="w-3.5 h-3.5 text-brand-600 inline ml-1"></i>';
  };

  return `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
      <div>
        <h2 class="text-[16px] font-bold text-slate-900">Medications & Treatment Log</h2>
        <p class="text-xs text-slate-500">Full CRUD management synced live with your timeline & donut chart</p>
      </div>
      <button type="button" id="openCreateMedBtn" class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition shadow-sm">
        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Medication
      </button>
    </div>

    <!-- Controls Bar -->
    <div class="flex flex-wrap items-center gap-2.5 mb-4">
      <div class="relative flex-1 min-w-[180px]">
        <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
        <input id="medTableSearch" type="text" value="${escapeHtml(ts.search)}" placeholder="Filter medications or doctor..." class="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-brand-500 focus:bg-white transition" />
      </div>
      <select id="medCatFilter" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-brand-500">
        <option value="All" ${ts.category === 'All' ? 'selected' : ''}>All Categories</option>
        <option value="Immunity" ${ts.category === 'Immunity' ? 'selected' : ''}>Immunity</option>
        <option value="Physiotherapy" ${ts.category === 'Physiotherapy' ? 'selected' : ''}>Physiotherapy</option>
        <option value="Dentist" ${ts.category === 'Dentist' ? 'selected' : ''}>Dentist</option>
        <option value="Activity" ${ts.category === 'Activity' ? 'selected' : ''}>Activity</option>
      </select>
      <select id="medStatusFilter" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-brand-500">
        <option value="All" ${ts.status === 'All' ? 'selected' : ''}>All Status</option>
        <option value="Active" ${ts.status === 'Active' ? 'selected' : ''}>Active</option>
        <option value="Completed" ${ts.status === 'Completed' ? 'selected' : ''}>Completed</option>
        <option value="Paused" ${ts.status === 'Paused' ? 'selected' : ''}>Paused</option>
      </select>
    </div>

    <!-- Dynamic Bulk Action Bar -->
    ${
      selectedCount > 0
        ? `
      <div class="mb-3 px-4 py-2.5 rounded-xl bg-brand-50 border border-brand-200 flex flex-wrap items-center justify-between gap-2 animate-enter">
        <span class="text-xs font-semibold text-brand-800">${selectedCount} medication(s) selected</span>
        <div class="flex items-center gap-2">
          <button type="button" id="medBulkCompleteBtn" class="px-3 py-1 rounded-lg bg-white border border-brand-200 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition">Mark Completed</button>
          <button type="button" id="medBulkDeleteBtn" class="px-3 py-1 rounded-lg bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 transition">Delete Selected</button>
        </div>
      </div>
    `
        : ''
    }

    <!-- Table Wrapper -->
    <div class="overflow-x-auto rounded-2xl border border-slate-200/80">
      <table class="w-full text-left border-collapse min-w-[640px]">
        <thead>
          <tr class="bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
            <th class="py-3 px-3 w-10">
              <input id="medSelectAll" type="checkbox" ${allPageSelected ? 'checked' : ''} class="rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer" aria-label="Select all medications" />
            </th>
            <th class="py-3 px-3 cursor-pointer hover:text-slate-900 select-none med-sort" data-sort="name">Medication ${sortIcon('name')}</th>
            <th class="py-3 px-3 cursor-pointer hover:text-slate-900 select-none med-sort" data-sort="category">Category ${sortIcon('category')}</th>
            <th class="py-3 px-3">Schedule</th>
            <th class="py-3 px-3 cursor-pointer hover:text-slate-900 select-none med-sort" data-sort="adherence">Adherence ${sortIcon('adherence')}</th>
            <th class="py-3 px-3 cursor-pointer hover:text-slate-900 select-none med-sort" data-sort="status">Status ${sortIcon('status')}</th>
            <th class="py-3 px-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-[13px]">
          ${
            pageItems.length
              ? pageItems
                  .map(
                    (m) => `
                <tr class="hover:bg-brand-50/35 transition group">
                  <td class="py-3 px-3">
                    <input type="checkbox" class="med-row-check rounded border-slate-300 text-brand-600 cursor-pointer" data-id="${escapeHtml(m.id)}" ${ts.selected.has(m.id) ? 'checked' : ''} aria-label="Select ${escapeHtml(m.name)}" />
                  </td>
                  <td class="py-3 px-3">
                    <button type="button" class="med-view-btn text-left font-semibold text-slate-900 hover:text-brand-600 transition" data-id="${escapeHtml(m.id)}">${escapeHtml(m.name)}</button>
                    <p class="text-[11px] text-slate-400">${escapeHtml(m.prescribedBy)}</p>
                  </td>
                  <td class="py-3 px-3">
                    <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">${escapeHtml(m.category)}</span>
                  </td>
                  <td class="py-3 px-3 text-xs text-slate-600">${DAYS[m.startDay] || 'MO'} – ${DAYS[m.endDay] || 'FR'} · ${escapeHtml(m.frequency)}</td>
                  <td class="py-3 px-3">
                    <div class="flex items-center gap-2">
                      <div class="w-14 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div class="h-full bg-brand-600 rounded-full" style="width:${Math.min(100, Number(m.adherence) || 0)}%"></div>
                      </div>
                      <span class="text-xs font-semibold text-slate-700">${Number(m.adherence) || 0}%</span>
                    </div>
                  </td>
                  <td class="py-3 px-3">
                    <button type="button" class="med-toggle-status px-2.5 py-1 rounded-full border text-[11px] font-semibold transition hover:opacity-80 ${statusBadge(m.status)}" data-id="${escapeHtml(m.id)}" title="Click to cycle status">${escapeHtml(m.status)}</button>
                  </td>
                  <td class="py-3 px-3 text-right">
                    <div class="inline-flex items-center gap-1">
                      <button type="button" class="med-view-btn w-7 h-7 rounded-lg hover:bg-brand-50 text-slate-500 hover:text-brand-600 inline-flex items-center justify-center transition" data-id="${escapeHtml(m.id)}" title="View Details"><i data-lucide="eye" class="w-3.5 h-3.5"></i></button>
                      <button type="button" class="med-edit-btn w-7 h-7 rounded-lg hover:bg-brand-50 text-slate-500 hover:text-brand-600 inline-flex items-center justify-center transition" data-id="${escapeHtml(m.id)}" title="Edit"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                      <button type="button" class="med-del-btn w-7 h-7 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600 inline-flex items-center justify-center transition" data-id="${escapeHtml(m.id)}" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                    </div>
                  </td>
                </tr>
              `
                  )
                  .join('')
              : `
                <tr>
                  <td colspan="7" class="py-10 text-center">
                    <div class="flex flex-col items-center justify-center text-slate-400">
                      <i data-lucide="inbox" class="w-8 h-8 mb-2 opacity-60"></i>
                      <p class="text-sm font-semibold text-slate-700">No matching medications found</p>
                      <p class="text-xs text-slate-500 mt-0.5">Try adjusting your search or filter criteria.</p>
                      <button type="button" id="resetMedFiltersBtn" class="mt-3 px-3.5 py-1.5 rounded-full bg-brand-50 text-brand-700 text-xs font-semibold hover:bg-brand-100 transition">Reset Filter</button>
                    </div>
                  </td>
                </tr>
              `
          }
        </tbody>
      </table>
    </div>

    <!-- Pagination Footer -->
    <div class="mt-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
      <div class="flex items-center gap-2">
        <span>Showing ${total ? startIdx + 1 : 0}–${Math.min(startIdx + ts.pageSize, total)} of ${total} records</span>
        <select id="medPageSize" class="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
          <option value="5" ${ts.pageSize === 5 ? 'selected' : ''}>5 / page</option>
          <option value="10" ${ts.pageSize === 10 ? 'selected' : ''}>10 / page</option>
        </select>
      </div>
      <div class="flex items-center gap-1">
        <button type="button" id="medPrevPage" ${ts.page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 font-medium">Prev</button>
        <span class="px-2.5 py-1 font-semibold text-slate-700">${ts.page} / ${totalPages}</span>
        <button type="button" id="medNextPage" ${ts.page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 font-medium">Next</button>
      </div>
    </div>
  `;
}

/* ============================================================
   8. SCHEDULE / APPOINTMENTS VIEW
============================================================ */
function renderScheduleView() {
  const ts = tableState.appointments;
  let filtered = state.appointments.slice();
  if (ts.search.trim()) {
    const q = ts.search.trim().toLowerCase();
    filtered = filtered.filter(
      (a) =>
        a.specialty.toLowerCase().includes(q) ||
        a.doctorName.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q)
    );
  }
  if (ts.status !== 'All') filtered = filtered.filter((a) => a.status === ts.status);
  filtered.sort((a, b) => {
    const cmp = String(a[ts.sortKey] || '').localeCompare(String(b[ts.sortKey] || ''));
    return ts.sortDir === 'asc' ? cmp : -cmp;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / ts.pageSize));
  if (ts.page > totalPages) ts.page = totalPages;
  const startIdx = (ts.page - 1) * ts.pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + ts.pageSize);
  const allSel = pageItems.length > 0 && pageItems.every((a) => ts.selected.has(a.id));

  const confirmed = state.appointments.filter((a) => a.status === 'Confirmed').length;
  const pending = state.appointments.filter((a) => a.status === 'Pending').length;
  const completed = state.appointments.filter((a) => a.status === 'Completed').length;

  const root = document.getElementById('viewRoot');
  root.innerHTML = `
    <!-- KPI Strip -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-enter delay-1">
      <div class="bg-white rounded-[20px] p-5 shadow-card border border-slate-200/60">
        <p class="text-xs font-semibold text-slate-500">Confirmed Visits</p>
        <p class="text-2xl font-extrabold text-brand-600 mt-1">${confirmed}</p>
      </div>
      <div class="bg-white rounded-[20px] p-5 shadow-card border border-slate-200/60">
        <p class="text-xs font-semibold text-slate-500">Pending Approval</p>
        <p class="text-2xl font-extrabold text-accent-600 mt-1">${pending}</p>
      </div>
      <div class="bg-white rounded-[20px] p-5 shadow-card border border-slate-200/60">
        <p class="text-xs font-semibold text-slate-500">Completed Sessions</p>
        <p class="text-2xl font-extrabold text-mint-600 mt-1">${completed}</p>
      </div>
    </div>

    <!-- Chart -->
    <section class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/60 animate-enter delay-2">
      <h2 class="text-[16px] font-bold text-slate-900 mb-3">Appointments by Specialty</h2>
      <div class="relative h-56">
        <canvas id="scheduleBarChart"></canvas>
      </div>
    </section>

    <!-- Appointments Table -->
    <section class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/60 animate-enter delay-3">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 class="text-[16px] font-bold text-slate-900">All Appointments</h2>
          <p class="text-xs text-slate-500">Book, reschedule, or manage your clinic and telehealth visits</p>
        </div>
        <button type="button" id="openCreateAptBtn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition shadow-sm">
          <i data-lucide="calendar-plus" class="w-3.5 h-3.5"></i> Book Appointment
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2.5 mb-4">
        <div class="relative flex-1 min-w-[180px]">
          <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
          <input id="aptTableSearch" type="text" value="${escapeHtml(ts.search)}" placeholder="Search doctor, specialty, or clinic..." class="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-brand-500 focus:bg-white" />
        </div>
        <select id="aptStatusFilter" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700">
          <option value="All" ${ts.status === 'All' ? 'selected' : ''}>All Status</option>
          <option value="Confirmed" ${ts.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
          <option value="Pending" ${ts.status === 'Pending' ? 'selected' : ''}>Pending</option>
          <option value="Completed" ${ts.status === 'Completed' ? 'selected' : ''}>Completed</option>
        </select>
      </div>

      ${
        ts.selected.size > 0
          ? `<div class="mb-3 px-4 py-2.5 rounded-xl bg-brand-50 border border-brand-200 flex items-center justify-between">
               <span class="text-xs font-semibold text-brand-800">${ts.selected.size} appointment(s) selected</span>
               <button type="button" id="aptBulkDeleteBtn" class="px-3 py-1 rounded-lg bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700">Delete Selected</button>
             </div>`
          : ''
      }

      <div class="overflow-x-auto rounded-2xl border border-slate-200/80">
        <table class="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr class="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
              <th class="py-3 px-3 w-10"><input id="aptSelectAll" type="checkbox" ${allSel ? 'checked' : ''} class="rounded border-slate-300 text-brand-600 cursor-pointer" /></th>
              <th class="py-3 px-3 cursor-pointer apt-sort" data-sort="doctorName">Doctor & Specialty</th>
              <th class="py-3 px-3 cursor-pointer apt-sort" data-sort="date">Date & Time</th>
              <th class="py-3 px-3">Location</th>
              <th class="py-3 px-3 cursor-pointer apt-sort" data-sort="status">Status</th>
              <th class="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-[13px]">
            ${
              pageItems.length
                ? pageItems
                    .map((a) => {
                      const badge =
                        a.status === 'Confirmed'
                          ? 'bg-brand-100 text-brand-700'
                          : a.status === 'Completed'
                          ? 'bg-mint-100 text-mint-700'
                          : 'bg-accent-100 text-accent-700';
                      return `
                        <tr class="hover:bg-brand-50/35 transition">
                          <td class="py-3 px-3"><input type="checkbox" class="apt-row-check rounded border-slate-300 text-brand-600 cursor-pointer" data-id="${escapeHtml(a.id)}" ${ts.selected.has(a.id) ? 'checked' : ''} /></td>
                          <td class="py-3 px-3">
                            <div class="flex items-center gap-2.5">
                              <img src="${escapeHtml(a.doctorAvatar || AVATARS.emily)}" alt="${escapeHtml(a.doctorName)}" class="w-9 h-9 rounded-full object-cover" onerror="window.handleImgError(this, 'DR')" />
                              <div>
                                <p class="font-semibold text-slate-900">${escapeHtml(a.specialty)}</p>
                                <p class="text-[11px] text-slate-500">${escapeHtml(a.doctorName)}</p>
                              </div>
                            </div>
                          </td>
                          <td class="py-3 px-3 text-xs font-medium text-slate-700">${escapeHtml(a.date)}<br><span class="text-slate-400">${escapeHtml(a.displayTime)}</span></td>
                          <td class="py-3 px-3 text-xs text-slate-600">${escapeHtml(a.location)}</td>
                          <td class="py-3 px-3"><button type="button" class="apt-toggle-status px-2.5 py-1 rounded-full text-[11px] font-semibold ${badge}" data-id="${escapeHtml(a.id)}">${escapeHtml(a.status)}</button></td>
                          <td class="py-3 px-3 text-right">
                            <div class="inline-flex items-center gap-1">
                              <button type="button" class="apt-view-btn w-7 h-7 rounded-lg hover:bg-brand-50 text-slate-500 hover:text-brand-600 inline-flex items-center justify-center" data-id="${escapeHtml(a.id)}"><i data-lucide="eye" class="w-3.5 h-3.5"></i></button>
                              <button type="button" class="apt-edit-btn w-7 h-7 rounded-lg hover:bg-brand-50 text-slate-500 hover:text-brand-600 inline-flex items-center justify-center" data-id="${escapeHtml(a.id)}"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                              <button type="button" class="apt-del-btn w-7 h-7 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600 inline-flex items-center justify-center" data-id="${escapeHtml(a.id)}"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                            </div>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
                : `<tr><td colspan="6" class="py-8 text-center text-xs text-slate-500">No appointments match your filter. <button type="button" id="resetAptFiltersBtn" class="text-brand-600 font-semibold underline ml-1">Reset Filter</button></td></tr>`
            }
          </tbody>
        </table>
      </div>

      <div class="mt-3.5 flex items-center justify-between text-xs text-slate-500">
        <span>Showing ${total ? startIdx + 1 : 0}–${Math.min(startIdx + ts.pageSize, total)} of ${total}</span>
        <div class="flex items-center gap-1">
          <button type="button" id="aptPrevPage" ${ts.page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40">Prev</button>
          <span class="px-2 font-semibold text-slate-700">${ts.page} / ${totalPages}</span>
          <button type="button" id="aptNextPage" ${ts.page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40">Next</button>
        </div>
      </div>
    </section>
  `;

  // Bar Chart by specialty
  const counts = {};
  state.appointments.forEach((a) => {
    counts[a.specialty] = (counts[a.specialty] || 0) + 1;
  });
  createChartSafe('scheduleBarChart', {
    type: 'bar',
    data: {
      labels: Object.keys(counts),
      datasets: [
        {
          label: 'Scheduled Visits',
          data: Object.values(counts),
          backgroundColor: ['#4F46E5', '#10B981', '#F59E0B', '#7C3AED'],
          borderRadius: 10,
          maxBarThickness: 48,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1 } },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ============================================================
   9. DOCTORS / SPECIALISTS VIEW
============================================================ */
function renderDoctorsView() {
  const ts = tableState.doctors;
  let filtered = state.doctors.slice();
  if (ts.search.trim()) {
    const q = ts.search.trim().toLowerCase();
    filtered = filtered.filter((d) => d.name.toLowerCase().includes(q) || d.specialty.toLowerCase().includes(q) || d.hospital.toLowerCase().includes(q));
  }
  if (ts.status !== 'All') filtered = filtered.filter((d) => d.availability === ts.status);

  const root = document.getElementById('viewRoot');
  root.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 animate-enter delay-1">
      ${state.doctors
        .map(
          (d) => `
        <div class="bg-white rounded-[22px] p-5 shadow-card border border-slate-200/60 interactive-card flex flex-col justify-between">
          <div class="flex items-center gap-3.5">
            <img src="${escapeHtml(d.avatar || AVATARS.emily)}" alt="${escapeHtml(d.name)}" class="w-14 h-14 rounded-2xl object-cover ring-2 ring-brand-50" onerror="window.handleImgError(this, 'DR')" />
            <div class="min-w-0">
              <h3 class="text-sm font-bold text-slate-900 truncate">${escapeHtml(d.name)}</h3>
              <p class="text-xs font-medium text-brand-600">${escapeHtml(d.specialty)}</p>
              <p class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtml(d.hospital)}</p>
            </div>
          </div>
          <p class="text-xs text-slate-600 mt-3 line-clamp-2">${escapeHtml(d.bio)}</p>
          <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span class="font-bold text-amber-600">★ ${Number(d.rating).toFixed(1)} <span class="text-slate-400 font-normal">(${d.visits} visits)</span></span>
            <button type="button" class="doc-book-btn px-3 py-1.5 rounded-full bg-obsidian text-white hover:bg-brand-600 text-[11px] font-semibold transition" data-doc-name="${escapeHtml(d.name)}" data-doc-spec="${escapeHtml(d.specialty)}" data-doc-avatar="${escapeHtml(d.avatar)}">Book</button>
          </div>
        </div>
      `
        )
        .join('')}
    </div>

    <section class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/60 animate-enter delay-2">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 class="text-[16px] font-bold text-slate-900">Care Team Management</h2>
          <p class="text-xs text-slate-500">Add or edit your preferred healthcare providers</p>
        </div>
        <button type="button" id="openCreateDocBtn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition">
          <i data-lucide="user-plus" class="w-3.5 h-3.5"></i> Add Specialist
        </button>
      </div>

      <div class="flex flex-wrap gap-2.5 mb-4">
        <input id="docTableSearch" type="text" value="${escapeHtml(ts.search)}" placeholder="Search specialists..." class="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
        <select id="docStatusFilter" class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700">
          <option value="All" ${ts.status === 'All' ? 'selected' : ''}>All Availability</option>
          <option value="Available" ${ts.status === 'Available' ? 'selected' : ''}>Available</option>
          <option value="Telehealth" ${ts.status === 'Telehealth' ? 'selected' : ''}>Telehealth</option>
        </select>
      </div>

      <div class="overflow-x-auto rounded-2xl border border-slate-200/80">
        <table class="w-full text-left border-collapse min-w-[600px]">
          <thead>
            <tr class="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
              <th class="py-3 px-3">Specialist</th>
              <th class="py-3 px-3">Clinic</th>
              <th class="py-3 px-3">Phone</th>
              <th class="py-3 px-3">Availability</th>
              <th class="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-[13px]">
            ${
              filtered.length
                ? filtered
                    .map(
                      (d) => `
                  <tr class="hover:bg-brand-50/35 transition">
                    <td class="py-3 px-3 font-semibold text-slate-900">${escapeHtml(d.name)} <span class="block text-[11px] font-normal text-slate-500">${escapeHtml(d.specialty)}</span></td>
                    <td class="py-3 px-3 text-xs text-slate-600">${escapeHtml(d.hospital)}</td>
                    <td class="py-3 px-3 text-xs text-slate-600">${escapeHtml(d.phone)}</td>
                    <td class="py-3 px-3"><span class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${d.availability === 'Available' ? 'bg-mint-100 text-mint-700' : 'bg-brand-100 text-brand-700'}">${escapeHtml(d.availability)}</span></td>
                    <td class="py-3 px-3 text-right">
                      <button type="button" class="doc-edit-btn w-7 h-7 rounded-lg hover:bg-brand-50 text-slate-500 hover:text-brand-600 inline-flex items-center justify-center" data-id="${escapeHtml(d.id)}"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                      <button type="button" class="doc-del-btn w-7 h-7 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600 inline-flex items-center justify-center" data-id="${escapeHtml(d.id)}"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                    </td>
                  </tr>
                `
                    )
                    .join('')
                : `<tr><td colspan="5" class="py-8 text-center text-xs text-slate-500">No specialists found.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
}

/* ============================================================
   10. NOTIFICATIONS VIEW
============================================================ */
function renderNotificationsView() {
  const ts = tableState.notifications;
  let filtered = state.notifications.slice();
  if (ts.status === 'Unread') filtered = filtered.filter((n) => !n.read);
  if (ts.status === 'Read') filtered = filtered.filter((n) => n.read);

  const root = document.getElementById('viewRoot');
  root.innerHTML = `
    <section class="bg-white rounded-[24px] p-5 sm:p-6 shadow-card border border-slate-200/60 animate-enter">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 class="text-[17px] font-bold text-slate-900">Alerts & Reminders</h2>
          <p class="text-xs text-slate-500">Stay on top of medication doses and upcoming appointments</p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" id="notifMarkAllPageBtn" class="px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition">Mark All Read</button>
          <button type="button" id="openCreateNotifBtn" class="px-4 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition">+ Add Reminder</button>
        </div>
      </div>

      <div class="flex items-center gap-2 mb-4">
        ${['All', 'Unread', 'Read']
          .map(
            (f) =>
              `<button type="button" data-notif-filter="${f}" class="notif-filter-btn px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                ts.status === f ? 'bg-obsidian text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }">${f}</button>`
          )
          .join('')}
      </div>

      <div class="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl overflow-hidden">
        ${
          filtered.length
            ? filtered
                .map(
                  (n) => `
              <div class="p-4 flex items-start justify-between gap-3 ${n.read ? 'bg-white' : 'bg-brand-50/40'} hover:bg-slate-50 transition">
                <div class="flex items-start gap-3">
                  <span class="mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${n.read ? 'bg-slate-300' : 'bg-brand-600'}"></span>
                  <div>
                    <div class="flex items-center gap-2">
                      <p class="text-sm font-bold text-slate-900">${escapeHtml(n.title)}</p>
                      <span class="px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-semibold text-slate-600">${escapeHtml(n.category)}</span>
                    </div>
                    <p class="text-xs text-slate-600 mt-1">${escapeHtml(n.message)}</p>
                    <p class="text-[11px] text-slate-400 mt-1">${escapeHtml(n.time)}</p>
                  </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" class="notif-toggle-btn px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-white" data-id="${escapeHtml(n.id)}">${n.read ? 'Mark Unread' : 'Mark Read'}</button>
                  <button type="button" class="notif-del-btn w-7 h-7 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center" data-id="${escapeHtml(n.id)}"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </div>
              </div>
            `
                )
                .join('')
            : `<div class="p-10 text-center text-xs text-slate-400">No notifications in this view.</div>`
        }
      </div>
    </section>
  `;
}

/* ============================================================
   11. SETTINGS & PROFILE VIEW
============================================================ */
function renderSettingsView() {
  const u = state.user;
  const root = document.getElementById('viewRoot');
  root.innerHTML = `
    <section class="bg-white rounded-[24px] p-6 shadow-card border border-slate-200/60 animate-enter max-w-2xl">
      <h2 class="text-[17px] font-bold text-slate-900 mb-1">Personal Health Profile</h2>
      <p class="text-xs text-slate-500 mb-5">Changes stay in this browser. Use sample data only; do not enter personal health information.</p>
      <form id="settingsForm" class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">First Name</label>
            <input name="firstName" type="text" required value="${escapeHtml(u.firstName)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input name="fullName" type="text" required value="${escapeHtml(u.fullName)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <input name="email" type="email" required value="${escapeHtml(u.email)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Monthly Activity Goal (Hours)</label>
            <input name="weeklyGoalHours" type="number" step="0.5" min="1" max="120" required value="${escapeHtml(u.weeklyGoalHours)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Blood Type</label>
            <input name="bloodType" type="text" value="${escapeHtml(u.bloodType)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Weight (kg)</label>
            <input name="weightKg" type="number" value="${escapeHtml(u.weightKg)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500" />
          </div>
        </div>
        <div class="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
          <button type="button" id="settingsResetBtn" class="px-4 py-2.5 rounded-full border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition">Reset Default Data</button>
          <button type="submit" class="px-6 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition shadow-sm">Save Changes</button>
        </div>
      </form>
    </section>
  `;
}

/* ============================================================
   12. MODALS & DRAWERS (CRUD Forms + Confirmation + Detail)
============================================================ */
function openModal(title, bodyHtml) {
  const bd = document.getElementById('modalBackdrop');
  const mt = document.getElementById('modalTitle');
  const mb = document.getElementById('modalBody');
  if (!bd || !mt || !mb) return;
  mt.textContent = title;
  mb.innerHTML = bodyHtml;
  bd.classList.remove('hidden');
  renderIcons();
}

function closeModal() {
  const bd = document.getElementById('modalBackdrop');
  if (bd) bd.classList.add('hidden');
}

function openDrawer(title, bodyHtml) {
  const bd = document.getElementById('detailDrawerBackdrop');
  const dt = document.getElementById('drawerTitle');
  const db = document.getElementById('drawerBody');
  if (!bd || !dt || !db) return;
  dt.textContent = title;
  db.innerHTML = bodyHtml;
  bd.classList.remove('hidden');
  renderIcons();
}

function closeDrawer() {
  const bd = document.getElementById('detailDrawerBackdrop');
  if (bd) bd.classList.add('hidden');
}

function closeAllDropdowns() {
  ['profileDropdown', 'notifDropdown', 'globalSearchDropdown'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
}

function openMedicationModal(existing) {
  const isEdit = Boolean(existing);
  const m = existing || {
    name: '',
    category: 'Immunity',
    dosage: '',
    frequency: 'Morning',
    startDay: 0,
    endDay: 3,
    color: 'indigo',
    status: 'Active',
    adherence: 90,
    prescribedBy: 'Dr. Emily Jonson',
    notes: '',
  };
  openModal(
    isEdit ? 'Edit Medication' : 'Add New Medication',
    `
    <form id="medCrudForm" class="space-y-3.5 text-sm">
      <input type="hidden" name="id" value="${escapeHtml(m.id || '')}" />
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Medication Name *</label>
        <input name="name" type="text" required value="${escapeHtml(m.name)}" placeholder="e.g., Vitamin C 1,000 mg" class="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-500" />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Category</label>
          <select name="category" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            ${['Immunity', 'Physiotherapy', 'Dentist', 'Activity'].map((c) => `<option value="${c}" ${m.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Pill Theme Color</label>
          <select name="color" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            <option value="indigo" ${m.color === 'indigo' ? 'selected' : ''}>Royal Indigo</option>
            <option value="mint" ${m.color === 'mint' ? 'selected' : ''}>Emerald Mint</option>
            <option value="amber" ${m.color === 'amber' ? 'selected' : ''}>Amber Gold</option>
          </select>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Start Day</label>
          <select name="startDay" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            ${DAYS.map((d, i) => `<option value="${i}" ${Number(m.startDay) === i ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">End Day</label>
          <select name="endDay" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            ${DAYS.map((d, i) => `<option value="${i}" ${Number(m.endDay) === i ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Frequency</label>
          <select name="frequency" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            ${['Morning', 'Night', 'Morning & Night'].map((f) => `<option value="${f}" ${m.frequency === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Adherence (%)</label>
          <input name="adherence" type="number" min="0" max="100" value="${Number(m.adherence) || 90}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Prescribed By</label>
          <input name="prescribedBy" type="text" value="${escapeHtml(m.prescribedBy)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Status</label>
          <select name="status" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            ${['Active', 'Completed', 'Paused'].map((s) => `<option value="${s}" ${m.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
        <textarea name="notes" rows="2" class="w-full px-3.5 py-2 rounded-xl border border-slate-200">${escapeHtml(m.notes)}</textarea>
      </div>
      <div class="pt-2 flex justify-end gap-2">
        <button type="button" id="cancelModalBtn" class="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">Cancel</button>
        <button type="submit" class="px-5 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold">${isEdit ? 'Save Changes' : 'Add Medication'}</button>
      </div>
    </form>
  `
  );
}

function openAppointmentModal(existing, prefill) {
  const isEdit = Boolean(existing);
  const a = existing || Object.assign(
    {
      specialty: 'Physiotherapist',
      doctorName: 'Dr. Emily Jonson',
      doctorAvatar: AVATARS.emily,
      date: state.selectedCalendarDate || '2026-12-24',
      timeRange: '10:00 - 11:00',
      displayTime: '10:00 AM',
      location: 'Heroes Wellness Clinic',
      status: 'Confirmed',
      notes: '',
    },
    prefill || {}
  );
  openModal(
    isEdit ? 'Edit Appointment' : 'Book New Appointment',
    `
    <form id="aptCrudForm" class="space-y-3.5 text-sm">
      <input type="hidden" name="id" value="${escapeHtml(a.id || '')}" />
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Specialty *</label>
          <input name="specialty" type="text" required value="${escapeHtml(a.specialty)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Doctor *</label>
          <input name="doctorName" type="text" required value="${escapeHtml(a.doctorName)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
          <input name="date" type="date" required value="${escapeHtml(a.date)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Display Time *</label>
          <input name="displayTime" type="text" required value="${escapeHtml(a.displayTime)}" placeholder="11:30 AM" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Location</label>
          <input name="location" type="text" value="${escapeHtml(a.location)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Status</label>
          <select name="status" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            ${['Confirmed', 'Pending', 'Completed'].map((s) => `<option value="${s}" ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
        <textarea name="notes" rows="2" class="w-full px-3.5 py-2 rounded-xl border border-slate-200">${escapeHtml(a.notes)}</textarea>
      </div>
      <div class="pt-2 flex justify-end gap-2">
        <button type="button" id="cancelModalBtn" class="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">Cancel</button>
        <button type="submit" class="px-5 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold">${isEdit ? 'Update Visit' : 'Confirm Booking'}</button>
      </div>
    </form>
  `
  );
}

function openDoctorModal(existing) {
  const isEdit = Boolean(existing);
  const d = existing || { name: '', specialty: 'Cardiologist', hospital: 'Heroes Medical Center', phone: '+1 (555) 400-1212', availability: 'Available', rating: 4.9, visits: 1, bio: '' };
  openModal(
    isEdit ? 'Edit Specialist' : 'Add Specialist',
    `
    <form id="docCrudForm" class="space-y-3.5 text-sm">
      <input type="hidden" name="id" value="${escapeHtml(d.id || '')}" />
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
          <input name="name" type="text" required value="${escapeHtml(d.name)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Specialty *</label>
          <input name="specialty" type="text" required value="${escapeHtml(d.specialty)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Clinic / Hospital</label>
          <input name="hospital" type="text" value="${escapeHtml(d.hospital)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Availability</label>
          <select name="availability" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            <option value="Available" ${d.availability === 'Available' ? 'selected' : ''}>Available</option>
            <option value="Telehealth" ${d.availability === 'Telehealth' ? 'selected' : ''}>Telehealth</option>
          </select>
        </div>
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
        <input name="phone" type="text" value="${escapeHtml(d.phone)}" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Short Bio</label>
        <textarea name="bio" rows="2" class="w-full px-3.5 py-2 rounded-xl border border-slate-200">${escapeHtml(d.bio)}</textarea>
      </div>
      <div class="pt-2 flex justify-end gap-2">
        <button type="button" id="cancelModalBtn" class="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">Cancel</button>
        <button type="submit" class="px-5 py-2 rounded-full bg-brand-600 text-white text-xs font-semibold">${isEdit ? 'Save Specialist' : 'Add Specialist'}</button>
      </div>
    </form>
  `
  );
}

function openConfirmModal(title, message, onConfirm) {
  openModal(
    title,
    `
    <p class="text-sm text-slate-600 leading-relaxed">${escapeHtml(message)}</p>
    <div class="mt-6 flex justify-end gap-2">
      <button type="button" id="cancelModalBtn" class="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">Cancel</button>
      <button type="button" id="confirmActionBtn" class="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">Confirm</button>
    </div>
  `
  );
  const btn = document.getElementById('confirmActionBtn');
  if (btn) {
    btn.addEventListener('click', () => {
      closeModal();
      onConfirm();
    });
  }
}

function openProgramModal(program) {
  openModal(
    `Program: ${program.name}`,
    `
    <div class="space-y-4">
      <p class="text-sm text-slate-600">${escapeHtml(program.notes)}</p>
      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
        <div class="flex justify-between text-xs font-semibold text-slate-700 mb-2">
          <span>Duration: ${escapeHtml(program.duration)}</span>
          <span>Progress: ${program.completed} / ${program.total} milestones</span>
        </div>
        <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div class="h-full bg-brand-600 rounded-full" style="width:${Math.min(100, Math.round((program.completed / Math.max(1, program.total)) * 100))}%"></div>
        </div>
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" id="cancelModalBtn" class="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">Close</button>
        <button type="button" id="logProgramStepBtn" class="px-5 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold" ${program.completed >= program.total ? 'disabled' : ''}>+ Log Completed Milestone</button>
      </div>
    </div>
  `
  );
  const btn = document.getElementById('logProgramStepBtn');
  if (btn) {
    btn.addEventListener('click', () => {
      if (program.completed < program.total) {
        program.completed += 1;
        saveState(state);
        closeModal();
        renderAll();
        showToast(`Logged milestone for ${program.name} (${program.completed}/${program.total})`, 'success');
      }
    });
  }
}

/* ============================================================
   13. MASTER RENDER & EVENT DELEGATION
============================================================ */
function renderCurrentView() {
  destroyAllCharts();
  if (state.activeTab === 'dashboard') renderDashboardView();
  else if (state.activeTab === 'schedule') renderScheduleView();
  else if (state.activeTab === 'doctors') renderDoctorsView();
  else if (state.activeTab === 'notifications') renderNotificationsView();
  else if (state.activeTab === 'settings') renderSettingsView();
  renderIcons();
}

function renderNotifDropdown() {
  const list = document.getElementById('notifDropdownList');
  if (!list) return;
  list.innerHTML = state.notifications
    .slice(0, 5)
    .map(
      (n) => `
    <button type="button" data-drop-notif="${escapeHtml(n.id)}" class="w-full text-left px-4 py-3 hover:bg-slate-50 transition flex items-start gap-2.5 ${n.read ? 'opacity-70' : 'bg-brand-50/35'}">
      <span class="mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read ? 'bg-slate-300' : 'bg-brand-600'}"></span>
      <div class="min-w-0">
        <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(n.title)}</p>
        <p class="text-[11px] text-slate-600 line-clamp-2 mt-0.5">${escapeHtml(n.message)}</p>
        <p class="text-[10px] text-slate-400 mt-1">${escapeHtml(n.time)}</p>
      </div>
    </button>
  `
    )
    .join('');
}

function renderAll() {
  renderShellMeta();
  renderRightSidebar();
  renderNotifDropdown();
  renderCurrentView();
  renderIcons();
}

// Global Event Delegation
document.addEventListener('click', (e) => {
  const target = e.target;

  // Nav switches
  const navBtn = target.closest('[data-nav]');
  if (navBtn) {
    state.activeTab = navBtn.dataset.nav;
    saveState(state);
    document.getElementById('mobileDrawerBackdrop')?.classList.add('hidden');
    closeAllDropdowns();
    renderAll();
    return;
  }

  // Mobile drawer open/close
  if (target.closest('#mobileMenuBtn')) {
    document.getElementById('mobileDrawerBackdrop')?.classList.remove('hidden');
    return;
  }
  if (target.closest('#closeMobileDrawerBtn') || target === document.getElementById('mobileDrawerBackdrop')) {
    document.getElementById('mobileDrawerBackdrop')?.classList.add('hidden');
    return;
  }

  // Profile dropdown
  if (target.closest('#desktopProfileBtn') || target.closest('#mobileAvatarBtn')) {
    const dd = document.getElementById('profileDropdown');
    const wasHidden = dd.classList.contains('hidden');
    closeAllDropdowns();
    if (wasHidden) dd.classList.remove('hidden');
    return;
  }

  const profAct = target.closest('[data-profile-action]');
  if (profAct) {
    const act = profAct.dataset.profileAction;
    closeAllDropdowns();
    if (act === 'reset') {
      openConfirmModal('Reset Demo Data', 'Restore all medications, appointments, specialists, and profile settings to default values?', () => {
        state = getDefaultState();
        saveState(state);
        renderAll();
        showToast('Default demo data restored', 'info');
      });
    } else {
      state.activeTab = act;
      saveState(state);
      renderAll();
    }
    return;
  }

  // Notification dropdown
  if (target.closest('#topbarNotifBtn') || target.closest('#mobileNotifBtn')) {
    const dd = document.getElementById('notifDropdown');
    const wasHidden = dd.classList.contains('hidden');
    closeAllDropdowns();
    if (wasHidden) dd.classList.remove('hidden');
    return;
  }
  if (target.closest('#markAllReadDropdownBtn') || target.closest('#notifMarkAllPageBtn')) {
    state.notifications.forEach((n) => (n.read = true));
    saveState(state);
    renderAll();
    showToast('All notifications marked as read', 'success');
    return;
  }
  if (target.closest('#viewAllNotifsBtn')) {
    closeAllDropdowns();
    state.activeTab = 'notifications';
    saveState(state);
    renderAll();
    return;
  }
  const dropNotif = target.closest('[data-drop-notif]');
  if (dropNotif) {
    const n = state.notifications.find((x) => x.id === dropNotif.dataset.dropNotif);
    if (n) {
      n.read = true;
      saveState(state);
      renderAll();
    }
    return;
  }

  // Reset buttons
  if (target.closest('#sidebarResetBtn') || target.closest('#mobileResetBtn') || target.closest('#settingsResetBtn')) {
    openConfirmModal('Reset Demo Data', 'Restore all Heroes Health data to its initial default state?', () => {
      state = getDefaultState();
      saveState(state);
      renderAll();
      showToast('Demo data reset successfully', 'info');
    });
    return;
  }

  // Right Sidebar: Program cards
  const progBtn = target.closest('.program-card-btn');
  if (progBtn) {
    const prog = state.programs.find((p) => p.id === progBtn.dataset.programId);
    if (prog) openProgramModal(prog);
    return;
  }

  // Right Sidebar: Calendar nav & day select
  if (target.closest('#calPrevBtn')) {
    state.calendarWeekOffset -= 1;
    renderRightSidebar();
    return;
  }
  if (target.closest('#calNextBtn')) {
    state.calendarWeekOffset += 1;
    renderRightSidebar();
    return;
  }
  const calDay = target.closest('.cal-day-btn');
  if (calDay) {
    state.selectedCalendarDate = calDay.dataset.calDate;
    state.showAllVisitsRight = false;
    renderRightSidebar();
    return;
  }
  if (target.closest('#toggleAllVisitsBtn')) {
    state.showAllVisitsRight = !state.showAllVisitsRight;
    renderRightSidebar();
    return;
  }
  if (target.closest('#quickBookBtn') || target.closest('#emptyDayBookBtn') || target.closest('#openCreateAptBtn')) {
    openAppointmentModal(null);
    return;
  }

  // Right Sidebar: Appointment item detail
  const aptRight = target.closest('.apt-item-btn');
  if (aptRight) {
    const a = state.appointments.find((x) => x.id === aptRight.dataset.aptDetail);
    if (a) {
      openDrawer(
        'Appointment Details',
        `
        <div class="space-y-4">
          <div class="flex items-center gap-3.5">
            <img src="${escapeHtml(a.doctorAvatar || AVATARS.emily)}" alt="${escapeHtml(a.doctorName)}" class="w-14 h-14 rounded-2xl object-cover" onerror="window.handleImgError(this, 'DR')" />
            <div>
              <h4 class="text-base font-bold text-slate-900">${escapeHtml(a.specialty)}</h4>
              <p class="text-xs font-medium text-brand-600">${escapeHtml(a.doctorName)}</p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 text-xs">
            <div class="p-3 rounded-xl bg-slate-50"><span class="text-slate-400 block">Date</span><strong class="text-slate-800">${escapeHtml(a.date)}</strong></div>
            <div class="p-3 rounded-xl bg-slate-50"><span class="text-slate-400 block">Time</span><strong class="text-slate-800">${escapeHtml(a.displayTime)}</strong></div>
            <div class="p-3 rounded-xl bg-slate-50 col-span-2"><span class="text-slate-400 block">Location</span><strong class="text-slate-800">${escapeHtml(a.location)}</strong></div>
          </div>
          <div class="p-3.5 rounded-xl bg-brand-50/50 border border-brand-100 text-xs text-slate-700">${escapeHtml(a.notes || 'No notes recorded.')}</div>
          <div class="flex gap-2 pt-2">
            <button type="button" class="apt-edit-btn flex-1 py-2.5 rounded-full bg-brand-600 text-white text-xs font-semibold" data-id="${escapeHtml(a.id)}">Reschedule / Edit</button>
            <button type="button" class="apt-del-btn px-4 py-2.5 rounded-full bg-rose-50 text-rose-600 text-xs font-semibold" data-id="${escapeHtml(a.id)}">Cancel Visit</button>
          </div>
        </div>
      `
      );
    }
    return;
  }

  // Statistic category cross-filter
  const statBtn = target.closest('.stat-cat-btn');
  if (statBtn) {
    const cat = statBtn.dataset.statCat;
    state.activeStatCategory = state.activeStatCategory === cat ? null : cat;
    tableState.medications.page = 1;
    renderCurrentView();
    return;
  }
  if (target.closest('#clearStatFilterBtn')) {
    state.activeStatCategory = null;
    renderCurrentView();
    return;
  }

  // Timeline day click
  const tlDay = target.closest('.timeline-day-btn');
  if (tlDay) {
    state.selectedTimelineDay = Number(tlDay.dataset.timelineDay);
    renderCurrentView();
    return;
  }

  // Medication pill click -> open detail drawer
  const medPill = target.closest('.med-pill');
  if (medPill) {
    const m = state.medications.find((x) => x.id === medPill.dataset.medPill);
    if (m) openMedDetailDrawer(m);
    return;
  }

  // Medication CRUD triggers
  if (target.closest('#addMedTimelineBtn') || target.closest('#openCreateMedBtn')) {
    openMedicationModal(null);
    return;
  }
  const medView = target.closest('.med-view-btn');
  if (medView) {
    const m = state.medications.find((x) => x.id === medView.dataset.id);
    if (m) openMedDetailDrawer(m);
    return;
  }
  const medEdit = target.closest('.med-edit-btn');
  if (medEdit) {
    closeDrawer();
    const m = state.medications.find((x) => x.id === medEdit.dataset.id);
    if (m) openMedicationModal(m);
    return;
  }
  const medDel = target.closest('.med-del-btn');
  if (medDel) {
    closeDrawer();
    const m = state.medications.find((x) => x.id === medDel.dataset.id);
    if (m) {
      openConfirmModal('Delete Medication', `Remove "${m.name}" from your medication schedule?`, () => {
        state.medications = state.medications.filter((x) => x.id !== m.id);
        tableState.medications.selected.delete(m.id);
        saveState(state);
        renderAll();
        showToast(`Deleted "${m.name}"`, 'warning');
      });
    }
    return;
  }
  const medToggle = target.closest('.med-toggle-status');
  if (medToggle) {
    const m = state.medications.find((x) => x.id === medToggle.dataset.id);
    if (m) {
      const order = ['Active', 'Completed', 'Paused'];
      m.status = order[(order.indexOf(m.status) + 1) % order.length];
      saveState(state);
      renderAll();
      showToast(`${m.name} marked as ${m.status}`, 'info');
    }
    return;
  }
  const medSort = target.closest('.med-sort');
  if (medSort) {
    const key = medSort.dataset.sort;
    if (tableState.medications.sortKey === key) {
      tableState.medications.sortDir = tableState.medications.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      tableState.medications.sortKey = key;
      tableState.medications.sortDir = 'asc';
    }
    renderCurrentView();
    return;
  }
  if (target.closest('#medBulkCompleteBtn')) {
    state.medications.forEach((m) => {
      if (tableState.medications.selected.has(m.id)) m.status = 'Completed';
    });
    tableState.medications.selected.clear();
    saveState(state);
    renderAll();
    showToast('Selected medications marked Completed', 'success');
    return;
  }
  if (target.closest('#medBulkDeleteBtn')) {
    const count = tableState.medications.selected.size;
    openConfirmModal('Bulk Delete Medications', `Permanently delete ${count} selected medication(s)?`, () => {
      state.medications = state.medications.filter((m) => !tableState.medications.selected.has(m.id));
      tableState.medications.selected.clear();
      saveState(state);
      renderAll();
      showToast(`Deleted ${count} medication(s)`, 'warning');
    });
    return;
  }
  if (target.closest('#resetMedFiltersBtn')) {
    tableState.medications.search = '';
    tableState.medications.category = 'All';
    tableState.medications.status = 'All';
    state.activeStatCategory = null;
    renderCurrentView();
    return;
  }
  if (target.closest('#medPrevPage')) {
    tableState.medications.page = Math.max(1, tableState.medications.page - 1);
    renderCurrentView();
    return;
  }
  if (target.closest('#medNextPage')) {
    tableState.medications.page += 1;
    renderCurrentView();
    return;
  }

  // Appointment CRUD triggers
  const aptEdit = target.closest('.apt-edit-btn');
  if (aptEdit) {
    closeDrawer();
    const a = state.appointments.find((x) => x.id === aptEdit.dataset.id);
    if (a) openAppointmentModal(a);
    return;
  }
  const aptView = target.closest('.apt-view-btn');
  if (aptView) {
    const a = state.appointments.find((x) => x.id === aptView.dataset.id);
    if (a) {
      openDrawer('Appointment Details', `<p class="text-sm font-bold text-slate-900">${escapeHtml(a.specialty)} — ${escapeHtml(a.doctorName)}</p><p class="text-xs text-slate-500 mt-1">${escapeHtml(a.date)} at ${escapeHtml(a.displayTime)} · ${escapeHtml(a.location)}</p><p class="text-xs text-slate-700 mt-4 p-3 rounded-xl bg-slate-50">${escapeHtml(a.notes || 'No notes.')}</p>`);
    }
    return;
  }
  const aptDel = target.closest('.apt-del-btn');
  if (aptDel) {
    closeDrawer();
    const a = state.appointments.find((x) => x.id === aptDel.dataset.id);
    if (a) {
      openConfirmModal('Cancel Appointment', `Delete appointment with ${a.doctorName} on ${a.date}?`, () => {
        state.appointments = state.appointments.filter((x) => x.id !== a.id);
        tableState.appointments.selected.delete(a.id);
        saveState(state);
        renderAll();
        showToast('Appointment removed', 'warning');
      });
    }
    return;
  }
  const aptToggle = target.closest('.apt-toggle-status');
  if (aptToggle) {
    const a = state.appointments.find((x) => x.id === aptToggle.dataset.id);
    if (a) {
      const ord = ['Confirmed', 'Pending', 'Completed'];
      a.status = ord[(ord.indexOf(a.status) + 1) % ord.length];
      saveState(state);
      renderAll();
      showToast(`Appointment status updated to ${a.status}`, 'info');
    }
    return;
  }
  if (target.closest('#aptBulkDeleteBtn')) {
    const c = tableState.appointments.selected.size;
    openConfirmModal('Delete Appointments', `Remove ${c} selected appointment(s)?`, () => {
      state.appointments = state.appointments.filter((a) => !tableState.appointments.selected.has(a.id));
      tableState.appointments.selected.clear();
      saveState(state);
      renderAll();
      showToast(`Deleted ${c} appointment(s)`, 'warning');
    });
    return;
  }
  if (target.closest('#resetAptFiltersBtn')) {
    tableState.appointments.search = '';
    tableState.appointments.status = 'All';
    renderCurrentView();
    return;
  }
  if (target.closest('#aptPrevPage')) {
    tableState.appointments.page = Math.max(1, tableState.appointments.page - 1);
    renderCurrentView();
    return;
  }
  if (target.closest('#aptNextPage')) {
    tableState.appointments.page += 1;
    renderCurrentView();
    return;
  }

  // Doctors CRUD triggers
  const docBook = target.closest('.doc-book-btn');
  if (docBook) {
    openAppointmentModal(null, {
      doctorName: docBook.dataset.docName,
      specialty: docBook.dataset.docSpec,
      doctorAvatar: docBook.dataset.docAvatar,
    });
    return;
  }
  if (target.closest('#openCreateDocBtn')) {
    openDoctorModal(null);
    return;
  }
  const docEdit = target.closest('.doc-edit-btn');
  if (docEdit) {
    const d = state.doctors.find((x) => x.id === docEdit.dataset.id);
    if (d) openDoctorModal(d);
    return;
  }
  const docDel = target.closest('.doc-del-btn');
  if (docDel) {
    const d = state.doctors.find((x) => x.id === docDel.dataset.id);
    if (d) {
      openConfirmModal('Remove Specialist', `Remove ${d.name} from your care team?`, () => {
        state.doctors = state.doctors.filter((x) => x.id !== d.id);
        saveState(state);
        renderAll();
        showToast(`${d.name} removed`, 'warning');
      });
    }
    return;
  }

  // Notifications page triggers
  const nfBtn = target.closest('.notif-filter-btn');
  if (nfBtn) {
    tableState.notifications.status = nfBtn.dataset.notifFilter;
    renderCurrentView();
    return;
  }
  const ntBtn = target.closest('.notif-toggle-btn');
  if (ntBtn) {
    const n = state.notifications.find((x) => x.id === ntBtn.dataset.id);
    if (n) {
      n.read = !n.read;
      saveState(state);
      renderAll();
    }
    return;
  }
  const ndBtn = target.closest('.notif-del-btn');
  if (ndBtn) {
    state.notifications = state.notifications.filter((x) => x.id !== ndBtn.dataset.id);
    saveState(state);
    renderAll();
    showToast('Notification deleted', 'info');
    return;
  }
  if (target.closest('#openCreateNotifBtn')) {
    openModal(
      'Add Custom Reminder',
      `
      <form id="notifCrudForm" class="space-y-3.5 text-sm">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
          <input name="title" type="text" required placeholder="e.g., Evening Walk" class="w-full px-3.5 py-2 rounded-xl border border-slate-200" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
          <textarea name="message" rows="2" required placeholder="30 minutes brisk walk" class="w-full px-3.5 py-2 rounded-xl border border-slate-200"></textarea>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Category</label>
          <select name="category" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            <option value="Medication">Medication</option>
            <option value="Appointment">Appointment</option>
            <option value="Program">Program</option>
          </select>
        </div>
        <div class="pt-2 flex justify-end gap-2">
          <button type="button" id="cancelModalBtn" class="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-full bg-brand-600 text-white text-xs font-semibold">Save Reminder</button>
        </div>
      </form>
    `
    );
    return;
  }

  // Global search result click
  const gRes = target.closest('[data-global-jump]');
  if (gRes) {
    state.activeTab = gRes.dataset.globalJump;
    closeAllDropdowns();
    renderAll();
    return;
  }

  // Modal & Drawer close
  if (target.closest('#modalCloseBtn') || target.closest('#cancelModalBtn') || target === document.getElementById('modalBackdrop')) {
    closeModal();
    return;
  }
  if (target.closest('#drawerCloseBtn') || target === document.getElementById('detailDrawerBackdrop')) {
    closeDrawer();
    return;
  }

  // Close dropdowns on outside click
  if (!target.closest('#profileDropdown') && !target.closest('#notifDropdown') && !target.closest('#globalSearchDropdown') && !target.closest('#globalSearchInput')) {
    closeAllDropdowns();
  }
});

function openMedDetailDrawer(m) {
  openDrawer(
    'Medication Details',
    `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <span class="px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-bold">${escapeHtml(m.category)}</span>
        <span class="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">${escapeHtml(m.status)}</span>
      </div>
      <h4 class="text-lg font-extrabold text-slate-900">${escapeHtml(m.name)}</h4>
      <div class="grid grid-cols-2 gap-3 text-xs">
        <div class="p-3 rounded-xl bg-slate-50"><span class="text-slate-400 block">Schedule</span><strong class="text-slate-800">${DAYS[m.startDay]} – ${DAYS[m.endDay]}</strong></div>
        <div class="p-3 rounded-xl bg-slate-50"><span class="text-slate-400 block">Frequency</span><strong class="text-slate-800">${escapeHtml(m.frequency)}</strong></div>
        <div class="p-3 rounded-xl bg-slate-50"><span class="text-slate-400 block">Adherence</span><strong class="text-brand-600">${Number(m.adherence) || 0}%</strong></div>
        <div class="p-3 rounded-xl bg-slate-50"><span class="text-slate-400 block">Prescribed By</span><strong class="text-slate-800">${escapeHtml(m.prescribedBy)}</strong></div>
      </div>
      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 leading-relaxed">
        <strong class="block text-slate-800 mb-1">Clinical Notes</strong>
        ${escapeHtml(m.notes || 'No additional instructions.')}
      </div>
      <div class="flex gap-2 pt-2">
        <button type="button" class="med-edit-btn flex-1 py-2.5 rounded-full bg-brand-600 text-white text-xs font-semibold" data-id="${escapeHtml(m.id)}">Edit Medication</button>
        <button type="button" class="med-del-btn px-4 py-2.5 rounded-full bg-rose-50 text-rose-600 text-xs font-semibold" data-id="${escapeHtml(m.id)}">Delete</button>
      </div>
    </div>
  `
  );
}

// Change & Input Listeners
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'statPeriodSelect') {
    state.statPeriod = t.value;
    saveState(state);
    renderCurrentView();
  } else if (t.id === 'medPeriodSelect') {
    state.medPeriod = t.value;
    saveState(state);
    renderCurrentView();
  } else if (t.id === 'medCatFilter') {
    tableState.medications.category = t.value;
    tableState.medications.page = 1;
    renderCurrentView();
  } else if (t.id === 'medStatusFilter') {
    tableState.medications.status = t.value;
    tableState.medications.page = 1;
    renderCurrentView();
  } else if (t.id === 'medPageSize') {
    tableState.medications.pageSize = Number(t.value) || 5;
    tableState.medications.page = 1;
    renderCurrentView();
  } else if (t.id === 'medSelectAll') {
    const filtered = getFilteredMedications();
    const start = (tableState.medications.page - 1) * tableState.medications.pageSize;
    filtered.slice(start, start + tableState.medications.pageSize).forEach((m) => {
      if (t.checked) tableState.medications.selected.add(m.id);
      else tableState.medications.selected.delete(m.id);
    });
    renderCurrentView();
  } else if (t.classList.contains('med-row-check')) {
    if (t.checked) tableState.medications.selected.add(t.dataset.id);
    else tableState.medications.selected.delete(t.dataset.id);
    renderCurrentView();
  } else if (t.id === 'aptStatusFilter') {
    tableState.appointments.status = t.value;
    tableState.appointments.page = 1;
    renderCurrentView();
  } else if (t.id === 'aptSelectAll') {
    state.appointments.forEach((a) => {
      if (t.checked) tableState.appointments.selected.add(a.id);
      else tableState.appointments.selected.delete(a.id);
    });
    renderCurrentView();
  } else if (t.classList.contains('apt-row-check')) {
    if (t.checked) tableState.appointments.selected.add(t.dataset.id);
    else tableState.appointments.selected.delete(t.dataset.id);
    renderCurrentView();
  } else if (t.id === 'docStatusFilter') {
    tableState.doctors.status = t.value;
    renderCurrentView();
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'medTableSearch') {
    tableState.medications.search = t.value;
    tableState.medications.page = 1;
    renderCurrentView();
    const inp = document.getElementById('medTableSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  } else if (t.id === 'aptTableSearch') {
    tableState.appointments.search = t.value;
    tableState.appointments.page = 1;
    renderCurrentView();
    const inp = document.getElementById('aptTableSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  } else if (t.id === 'docTableSearch') {
    tableState.doctors.search = t.value;
    renderCurrentView();
    const inp = document.getElementById('docTableSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  } else if (t.id === 'globalSearchInput') {
    handleGlobalSearch(t.value);
  }
});

function handleGlobalSearch(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  const dd = document.getElementById('globalSearchDropdown');
  const clearBtn = document.getElementById('clearGlobalSearchBtn');
  if (clearBtn) clearBtn.classList.toggle('hidden', !q);
  if (!dd) return;
  if (!q) {
    dd.classList.add('hidden');
    return;
  }
  const medHits = state.medications.filter((m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)).slice(0, 3);
  const docHits = state.doctors.filter((d) => d.name.toLowerCase().includes(q) || d.specialty.toLowerCase().includes(q)).slice(0, 3);
  const aptHits = state.appointments.filter((a) => a.specialty.toLowerCase().includes(q) || a.doctorName.toLowerCase().includes(q)).slice(0, 3);

  let html = '';
  medHits.forEach((m) => {
    html += `<button type="button" data-global-jump="dashboard" class="w-full text-left px-3.5 py-2 hover:bg-brand-50 flex items-center justify-between text-xs"><span class="font-semibold text-slate-800">${escapeHtml(m.name)}</span><span class="text-[10px] text-brand-600 font-semibold">Medication</span></button>`;
  });
  docHits.forEach((d) => {
    html += `<button type="button" data-global-jump="doctors" class="w-full text-left px-3.5 py-2 hover:bg-brand-50 flex items-center justify-between text-xs"><span class="font-semibold text-slate-800">${escapeHtml(d.name)}</span><span class="text-[10px] text-mint-600 font-semibold">Specialist</span></button>`;
  });
  aptHits.forEach((a) => {
    html += `<button type="button" data-global-jump="schedule" class="w-full text-left px-3.5 py-2 hover:bg-brand-50 flex items-center justify-between text-xs"><span class="font-semibold text-slate-800">${escapeHtml(a.specialty)} · ${escapeHtml(a.date)}</span><span class="text-[10px] text-accent-600 font-semibold">Visit</span></button>`;
  });
  dd.innerHTML = html || `<div class="px-4 py-3 text-xs text-slate-400">No results for "${escapeHtml(rawQuery)}"</div>`;
  dd.classList.remove('hidden');
}

document.getElementById('clearGlobalSearchBtn')?.addEventListener('click', () => {
  const inp = document.getElementById('globalSearchInput');
  if (inp) inp.value = '';
  handleGlobalSearch('');
});

// Form Submissions (CRUD Create & Update)
document.addEventListener('submit', (e) => {
  const form = e.target;
  if (form.id === 'medCrudForm') {
    e.preventDefault();
    const fd = new FormData(form);
    const id = fd.get('id');
    const startDay = Number(fd.get('startDay'));
    const endDay = Math.max(startDay, Number(fd.get('endDay')));
    const freq = String(fd.get('frequency') || 'Morning');
    const payload = {
      id: id || generateId('med'),
      name: String(fd.get('name') || '').trim(),
      category: String(fd.get('category') || 'Immunity'),
      dosage: '',
      frequency: freq,
      timeOfDay: freq === 'Morning & Night' ? ['sun', 'moon'] : freq === 'Night' ? ['moon'] : ['sun'],
      startDay,
      endDay,
      color: String(fd.get('color') || 'indigo'),
      icon: 'pill',
      status: String(fd.get('status') || 'Active'),
      adherence: Math.max(0, Math.min(100, Number(fd.get('adherence')) || 90)),
      prescribedBy: String(fd.get('prescribedBy') || 'Dr. Emily Jonson').trim(),
      notes: String(fd.get('notes') || '').trim(),
    };
    if (!payload.name) return;
    if (id) {
      const idx = state.medications.findIndex((m) => m.id === id);
      if (idx >= 0) state.medications[idx] = payload;
      showToast(`Updated "${payload.name}"`, 'success');
    } else {
      state.medications.unshift(payload);
      showToast(`Added "${payload.name}" to schedule`, 'success');
    }
    saveState(state);
    closeModal();
    renderAll();
  } else if (form.id === 'aptCrudForm') {
    e.preventDefault();
    const fd = new FormData(form);
    const id = fd.get('id');
    const docName = String(fd.get('doctorName') || '').trim();
    const matchedDoc = state.doctors.find((d) => d.name.toLowerCase() === docName.toLowerCase());
    const payload = {
      id: id || generateId('apt'),
      specialty: String(fd.get('specialty') || '').trim(),
      doctorName: docName,
      doctorAvatar: matchedDoc ? matchedDoc.avatar : AVATARS.emily,
      date: String(fd.get('date') || state.selectedCalendarDate),
      timeRange: String(fd.get('displayTime') || '10:00 AM'),
      displayTime: String(fd.get('displayTime') || '10:00 AM'),
      location: String(fd.get('location') || 'Heroes Wellness Clinic').trim(),
      status: String(fd.get('status') || 'Confirmed'),
      notes: String(fd.get('notes') || '').trim(),
    };
    if (id) {
      const idx = state.appointments.findIndex((a) => a.id === id);
      if (idx >= 0) state.appointments[idx] = payload;
      showToast('Appointment updated', 'success');
    } else {
      state.appointments.unshift(payload);
      state.selectedCalendarDate = payload.date;
      showToast(`Appointment booked with ${payload.doctorName}`, 'success');
    }
    saveState(state);
    closeModal();
    renderAll();
  } else if (form.id === 'docCrudForm') {
    e.preventDefault();
    const fd = new FormData(form);
    const id = fd.get('id');
    const payload = {
      id: id || generateId('doc'),
      name: String(fd.get('name') || '').trim(),
      specialty: String(fd.get('specialty') || '').trim(),
      hospital: String(fd.get('hospital') || '').trim(),
      availability: String(fd.get('availability') || 'Available'),
      phone: String(fd.get('phone') || '').trim(),
      bio: String(fd.get('bio') || '').trim(),
      rating: 4.9,
      visits: 1,
      avatar: AVATARS.hannah,
    };
    if (id) {
      const idx = state.doctors.findIndex((d) => d.id === id);
      if (idx >= 0) state.doctors[idx] = Object.assign(state.doctors[idx], payload);
      showToast(`Updated ${payload.name}`, 'success');
    } else {
      state.doctors.push(payload);
      showToast(`Added ${payload.name} to specialists`, 'success');
    }
    saveState(state);
    closeModal();
    renderAll();
  } else if (form.id === 'notifCrudForm') {
    e.preventDefault();
    const fd = new FormData(form);
    state.notifications.unshift({
      id: generateId('not'),
      title: String(fd.get('title') || '').trim(),
      message: String(fd.get('message') || '').trim(),
      category: String(fd.get('category') || 'Medication'),
      time: 'Just now',
      read: false,
    });
    saveState(state);
    closeModal();
    renderAll();
    showToast('Reminder added', 'success');
  } else if (form.id === 'settingsForm') {
    e.preventDefault();
    const fd = new FormData(form);
    state.user.firstName = String(fd.get('firstName') || 'Clara').trim();
    state.user.fullName = String(fd.get('fullName') || 'Clara Dawson').trim();
    state.user.email = String(fd.get('email') || '').trim();
    state.user.weeklyGoalHours = Math.max(1, Number(fd.get('weeklyGoalHours')) || 16.5);
    state.user.bloodType = String(fd.get('bloodType') || 'O+').trim();
    state.user.weightKg = Number(fd.get('weightKg')) || 61;
    saveState(state);
    renderAll();
    showToast('Health profile updated', 'success');
  }
});

// Hover tooltip for Medication Timeline Pills
const medTooltip = document.getElementById('medTooltip');
document.addEventListener('mouseover', (e) => {
  const pill = e.target.closest('.med-pill');
  if (!pill || !medTooltip) return;
  const m = state.medications.find((x) => x.id === pill.dataset.medPill);
  if (!m) return;
  medTooltip.innerHTML = `
    <p class="font-bold text-white">${escapeHtml(m.name)}</p>
    <p class="text-slate-300 mt-0.5">${DAYS[m.startDay]}–${DAYS[m.endDay]} · ${escapeHtml(m.frequency)}</p>
    <p class="text-brand-300 mt-1">Adherence: ${Number(m.adherence) || 0}% · Click to inspect</p>
  `;
  const rect = pill.getBoundingClientRect();
  medTooltip.style.left = Math.min(window.innerWidth - 240, Math.max(12, rect.left + rect.width / 2 - 110)) + 'px';
  medTooltip.style.top = Math.max(12, rect.top - 74) + 'px';
  medTooltip.classList.remove('hidden');
});
document.addEventListener('mouseout', (e) => {
  if (e.target.closest('.med-pill') && medTooltip) {
    medTooltip.classList.add('hidden');
  }
});

// ESC key closes all modals, drawers, and dropdowns
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal();
    closeDrawer();
    closeAllDropdowns();
    document.getElementById('mobileDrawerBackdrop')?.classList.add('hidden');
  }
});

// Initial Mount
renderAll();
