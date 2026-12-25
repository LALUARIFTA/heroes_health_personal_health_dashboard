import { getDefaultState } from './demo.js';

// GitHub Pages projects under one account share an origin.
const STORAGE_KEY = `heroes_health_dashboard_v1:${new URL('.', location.href).pathname}`;

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.medications) || !Array.isArray(parsed.appointments)) {
      return getDefaultState();
    }
    return Object.assign(getDefaultState(), parsed);
  } catch (e) {
    return getDefaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // ignore quota/sandbox errors
  }
}
