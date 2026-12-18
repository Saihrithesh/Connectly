import { apiRequest } from '../api.js';
import { requireAuth, setCachedUser, logoutUser } from '../auth.js';
import { renderAppShell } from '../layout.js';
import { showToast, confirmAction } from '../utils.js';

let currentUser = null;

function populateProfileForm(user) {
  document.getElementById('set-name').value = user.name || '';
  document.getElementById('set-username').value = user.username || '';
  document.getElementById('set-bio').value = user.bio || '';
  document.getElementById('set-location').value = user.location || '';
  document.getElementById('set-website').value = user.website || '';
}

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  renderAppShell({ currentUser, activeNav: 'settings' });
  populateProfileForm(currentUser);

  // Edit Profile form
  const profileForm = document.getElementById('settings-profile-form');
  const saveProfileBtn = document.getElementById('save-profile-btn');

  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('name', profileForm.name.value.trim());
    fd.append('username', profileForm.username.value.trim());
    fd.append('bio', profileForm.bio.value.trim());
    fd.append('location', profileForm.location.value.trim());
    fd.append('website', profileForm.website.value.trim());

    if (profileForm.profilePicture.files[0]) {
      fd.append('profilePicture', profileForm.profilePicture.files[0]);
    }
    if (profileForm.coverImage.files[0]) {
      fd.append('coverImage', profileForm.coverImage.files[0]);
    }

    saveProfileBtn.disabled = true;
    saveProfileBtn.textContent = 'Saving...';

    try {
      const res = await apiRequest('/users/profile', { method: 'PUT', body: fd });
      setCachedUser(res.user);
      currentUser = res.user;
      showToast('Profile saved successfully!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveProfileBtn.disabled = false;
      saveProfileBtn.textContent = 'Save Profile Changes';
    }
  });

  // Change Password form
  const passwordForm = document.getElementById('settings-password-form');
  const savePasswordBtn = document.getElementById('save-password-btn');

  passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = passwordForm.currentPassword.value;
    const newPassword = passwordForm.newPassword.value;
    const confirmPassword = passwordForm.confirmPassword.value;

    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }

    savePasswordBtn.disabled = true;
    savePasswordBtn.textContent = 'Updating...';

    try {
      await apiRequest('/users/password', {
        method: 'PUT',
        body: { currentPassword, newPassword, confirmPassword }
      });
      passwordForm.reset();
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      savePasswordBtn.disabled = false;
      savePasswordBtn.textContent = 'Update Password';
    }
  });

  // Logout
  document.getElementById('settings-logout-btn').addEventListener('click', logoutUser);

  // Delete Account
  const deleteForm = document.getElementById('delete-account-form');
  const deleteBtn = document.getElementById('delete-account-btn');

  deleteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = deleteForm.password.value;
    if (!password) {
      showToast('Please enter your password to confirm.', 'error');
      return;
    }

    const confirmed = await confirmAction({
      title: 'Delete Account Permanently',
      message:
        'This will permanently delete your profile, posts, comments, likes, followers, and notifications. Are you completely sure?',
      confirmText: 'Yes, delete my account',
      danger: true
    });
    if (!confirmed) return;

    deleteBtn.disabled = true;
    deleteBtn.textContent = 'Deleting...';

    try {
      await apiRequest('/users/account', {
        method: 'DELETE',
        body: { password }
      });
      setCachedUser(null);
      window.location.href = '/register.html';
    } catch (err) {
      showToast(err.message, 'error');
      deleteBtn.disabled = false;
      deleteBtn.textContent = 'Delete Account Permanently';
    }
  });
}

init();
