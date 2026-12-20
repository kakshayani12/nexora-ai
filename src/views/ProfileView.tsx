import { useState, type FormEvent } from 'react';
import { KeyRound, LogOut, Save } from 'lucide-react';
import { AppAppearancePanel } from '../components/AppAppearancePanel';
import { requestPasswordReset } from '../lib/firebase';
import type { AppAppearanceConfig, UserProfile } from '../types/nexora';

interface ProfileViewProps {
  profile: UserProfile;
  appearance: AppAppearanceConfig;
  projectCount: number;
  datasetCount: number;
  dashboardCount: number;
  conversationCount: number;
  onSaveProfile: (patch: {
    displayName: string;
    avatarUrl: string;
    jobTitle: string;
    company: string;
  }) => Promise<void>;
  onChangeAppearance: (next: AppAppearanceConfig) => void;
  onSignOut: () => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ProfileView({
  profile,
  appearance,
  projectCount,
  datasetCount,
  dashboardCount,
  conversationCount,
  onSaveProfile,
  onChangeAppearance,
  onSignOut,
  onToast,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [jobTitle, setJobTitle] = useState(profile.jobTitle);
  const [company, setCompany] = useState(profile.company);
  const [saving, setSaving] = useState(false);

  const initials = (displayName || profile.email || 'N')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        avatarUrl: avatarUrl.trim(),
        jobTitle: jobTitle.trim(),
        company: company.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!profile.email) return;
    try {
      await requestPasswordReset(profile.email);
      onToast(`Password recovery link sent to ${profile.email}.`, 'success');
    } catch {
      onToast('Password recovery is available for email/password accounts.', 'info');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-100">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName || 'Profile picture'}
              className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <span className="w-16 h-16 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-display text-xl font-bold inline-flex items-center justify-center shrink-0">
              {initials}
            </span>
          )}
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              {displayName || 'Your Profile'}
            </h2>
            <p className="text-sm text-slate-500">{profile.email}</p>
            {(jobTitle || company) && (
              <p className="text-xs text-slate-500 mt-0.5">
                {[jobTitle, company].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Role / Job Title
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Operations Analyst"
                className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Company / Team
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Northwind Retail"
                className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Profile Picture URL
              </label>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://…"
                className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : 'Save profile'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleResetPassword()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Password recovery
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-rose-200 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Private Workspace Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-x divide-y sm:divide-y-0 divide-slate-100">
        {[
          { label: 'Projects', value: projectCount },
          { label: 'Saved Datasets', value: datasetCount },
          { label: 'Dashboards', value: dashboardCount },
          { label: 'Saved Chats', value: conversationCount },
        ].map((item) => (
          <div key={item.label} className="p-5 text-center">
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
              {item.value}
            </div>
            <div className="text-xs text-slate-500 mt-1">{item.label}</div>
          </div>
        ))}
      </div>

      {/* Appearance & Dark Mode Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <AppAppearancePanel appearance={appearance} onChange={onChangeAppearance} />
      </div>
    </div>
  );
}
