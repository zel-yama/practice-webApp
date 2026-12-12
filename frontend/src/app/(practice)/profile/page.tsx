"use client";

import {
  type ChangeEvent,
  type FormEvent,
  useState,
  useSyncExternalStore,
} from "react";
import { usePracticeUser } from "@/components/PracticeShell";
import {
  ENGLISH_LEVELS,
  INTEREST_OPTIONS,
  type PasswordUpdatePayload,
  type ProfileUpdatePayload,
  updateUserPassword,
  updateUserProfile,
} from "@/lib/profile";
import {
  getActiveTheme,
  setTheme,
  subscribeTheme,
  type Theme,
} from "@/lib/theme";

const INPUT_CLASS =
  "w-full rounded-lg border border-line bg-input px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none";

const INITIAL_PASSWORD_FORM: PasswordUpdatePayload = {
  current_password: "",
  new_password: "",
  confirm_new_password: "",
};

function getServerThemeSnapshot(): Theme | null {
  return null;
}

export default function ProfilePage() {
  const { user, token, updateUser } = usePracticeUser();

  const theme = useSyncExternalStore<Theme | null>(
    subscribeTheme,
    getActiveTheme,
    getServerThemeSnapshot
  );

  // Profile settings form state
  const [profileForm, setProfileForm] = useState<ProfileUpdatePayload>({
    first_name: user.first_name,
    last_name: user.last_name,
    english_level: user.english_level,
    interests: user.interests,
  });
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Password form state
  const [passwordForm, setPasswordForm] = useState<PasswordUpdatePayload>(
    INITIAL_PASSWORD_FORM
  );
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const initials = `${user.first_name.charAt(0)}${user.last_name.charAt(0)}`.toUpperCase();
  const memberSince = new Date(user.created_at).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  function handleProfileChange(
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = event.target;
    setProfileForm((prev) => ({ ...prev, [name]: value }));
    setProfileSuccess(null);
  }

  function toggleInterest(topic: string) {
    setProfileForm((prev) => {
      const exists = prev.interests.includes(topic);
      const interests = exists
        ? prev.interests.filter((item) => item !== topic)
        : [...prev.interests, topic];
      return { ...prev, interests };
    });
    setProfileSuccess(null);
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    if (!profileForm.first_name.trim() || !profileForm.last_name.trim()) {
      setProfileError("First name and last name cannot be empty.");
      return;
    }

    if (profileForm.interests.length === 0) {
      setProfileError("Please select at least one interest for your News tab.");
      return;
    }

    setIsSavingProfile(true);
    try {
      const updatedUser = await updateUserProfile(token, {
        first_name: profileForm.first_name.trim(),
        last_name: profileForm.last_name.trim(),
        english_level: profileForm.english_level,
        interests: profileForm.interests,
      });
      updateUser(updatedUser);
      setProfileForm({
        first_name: updatedUser.first_name,
        last_name: updatedUser.last_name,
        english_level: updatedUser.english_level,
        interests: updatedUser.interests,
      });
      setProfileSuccess("Profile settings saved.");
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Could not save profile settings."
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  function handlePasswordChange(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setPasswordForm((prev) => ({ ...prev, [name]: value }));
    setPasswordSuccess(null);
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (passwordForm.new_password.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }

    if (passwordForm.new_password !== passwordForm.confirm_new_password) {
      setPasswordError("New passwords do not match.");
      return;
    }

    if (passwordForm.new_password === passwordForm.current_password) {
      setPasswordError(
        "New password must be different from your current password."
      );
      return;
    }

    setIsSavingPassword(true);
    try {
      const result = await updateUserPassword(token, passwordForm);
      setPasswordForm(INITIAL_PASSWORD_FORM);
      setPasswordSuccess(result.message);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : "Could not update password."
      );
    } finally {
      setIsSavingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header & Profile Overview Card */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <p className="inline-block rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium uppercase tracking-widest text-fg-secondary">
          Profile &amp; Settings
        </p>

        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-accent-fg">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-fg">
                {user.first_name} {user.last_name}
              </h1>
              <p className="truncate text-sm text-fg-muted">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-fg">
              CEFR {user.english_level}
            </span>
            <span className="rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs text-fg-subtle">
              Joined {memberSince}
            </span>
          </div>
        </div>
      </section>

      {/* Appearance / Dark Mode Setting */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-fg">Appearance</h2>
            <p className="mt-1 text-sm text-fg-muted">
              Choose how Practice WebApp looks. Your preference is saved in this
              browser.
            </p>
          </div>

          <div
            role="group"
            aria-label="Theme preference"
            className="inline-flex rounded-lg border border-line bg-surface-subtle p-1"
          >
            <button
              type="button"
              onClick={() => setTheme("light")}
              aria-pressed={theme === "light"}
              className={`rounded-md px-4 py-2 text-xs font-medium transition ${
                theme === "light"
                  ? "bg-accent text-accent-fg"
                  : "text-fg-secondary hover:text-fg"
              }`}
            >
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              aria-pressed={theme === "dark"}
              className={`rounded-md px-4 py-2 text-xs font-medium transition ${
                theme === "dark"
                  ? "bg-accent text-accent-fg"
                  : "text-fg-secondary hover:text-fg"
              }`}
            >
              Dark Mode
            </button>
          </div>
        </div>
      </section>

      {/* Profile Settings Form */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-base font-semibold text-fg">Profile Settings</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Update your name, English level, and reading interests.
        </p>

        <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
          {profileError && (
            <div
              role="alert"
              className="rounded-lg border border-danger-line bg-danger-subtle px-3.5 py-2.5 text-sm text-danger-fg-strong"
            >
              {profileError}
            </div>
          )}

          {profileSuccess && (
            <div
              role="status"
              className="rounded-lg border border-line-strong bg-surface-muted px-3.5 py-2.5 text-sm text-fg"
            >
              {profileSuccess}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="first_name"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-secondary"
              >
                First Name
              </label>
              <input
                id="first_name"
                name="first_name"
                type="text"
                required
                maxLength={100}
                value={profileForm.first_name}
                onChange={handleProfileChange}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="last_name"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-secondary"
              >
                Last Name
              </label>
              <input
                id="last_name"
                name="last_name"
                type="text"
                required
                maxLength={100}
                value={profileForm.last_name}
                onChange={handleProfileChange}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-secondary"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                value={user.email}
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-line-subtle bg-surface-muted px-3.5 py-2.5 text-sm text-fg-subtle"
              />
            </div>

            <div>
              <label
                htmlFor="english_level"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-secondary"
              >
                English Level
              </label>
              <select
                id="english_level"
                name="english_level"
                value={profileForm.english_level}
                onChange={handleProfileChange}
                className={INPUT_CLASS}
              >
                {ENGLISH_LEVELS.map((level) => (
                  <option key={level.value} value={level.value}>
                    {level.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="mb-1 block text-xs font-medium uppercase tracking-wide text-fg-secondary">
              News Interests
            </legend>
            <p className="mb-2.5 text-xs text-fg-subtle">
              Pick at least one topic to personalize your Reading feed.
            </p>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((topic) => {
                const isSelected = profileForm.interests.includes(topic.value);
                return (
                  <button
                    key={topic.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleInterest(topic.value)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      isSelected
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-line bg-input text-fg-secondary hover:border-line-hover hover:text-fg"
                    }`}
                  >
                    {topic.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-disabled-solid"
            >
              {isSavingProfile ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </section>

      {/* Change Password Form */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-base font-semibold text-fg">Change Password</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Keep your account secure with a strong password (at least 8
          characters).
        </p>

        <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
          {passwordError && (
            <div
              role="alert"
              className="rounded-lg border border-danger-line bg-danger-subtle px-3.5 py-2.5 text-sm text-danger-fg-strong"
            >
              {passwordError}
            </div>
          )}

          {passwordSuccess && (
            <div
              role="status"
              className="rounded-lg border border-line-strong bg-surface-muted px-3.5 py-2.5 text-sm text-fg"
            >
              {passwordSuccess}
            </div>
          )}

          <div>
            <label
              htmlFor="current_password"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-secondary"
            >
              Current Password
            </label>
            <input
              id="current_password"
              name="current_password"
              type="password"
              required
              autoComplete="current-password"
              value={passwordForm.current_password}
              onChange={handlePasswordChange}
              placeholder="Enter your current password"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new_password"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-secondary"
              >
                New Password
              </label>
              <input
                id="new_password"
                name="new_password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={passwordForm.new_password}
                onChange={handlePasswordChange}
                placeholder="At least 8 characters"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="confirm_new_password"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-secondary"
              >
                Confirm New Password
              </label>
              <input
                id="confirm_new_password"
                name="confirm_new_password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={passwordForm.confirm_new_password}
                onChange={handlePasswordChange}
                placeholder="Re-enter new password"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSavingPassword}
              className="rounded-lg border border-line-strong bg-surface px-5 py-2.5 text-sm font-medium text-fg transition hover:bg-accent hover:text-accent-fg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSavingPassword ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
