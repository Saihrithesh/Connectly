import { apiRequest } from './api.js';

let cachedUser = null;

export async function getCurrentUser(forceRefresh = false) {
  if (cachedUser && !forceRefresh) {
    return cachedUser;
  }
  try {
    const res = await apiRequest('/auth/me');
    cachedUser = res.user || null;
    return cachedUser;
  } catch {
    cachedUser = null;
    return null;
  }
}

export function setCachedUser(user) {
  cachedUser = user;
}

export async function requireAuth() {
  const user = await getCurrentUser(true);
  if (!user) {
    window.location.href = '/login.html';
    return null;
  }
  return user;
}

export async function redirectIfAuthenticated() {
  const user = await getCurrentUser(true);
  if (user) {
    window.location.href = '/feed.html';
    return true;
  }
  return false;
}

export async function logoutUser() {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch {
    // Ignore errors on logout cleanup
  }
  cachedUser = null;
  window.location.href = '/login.html';
}
