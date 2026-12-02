import React, { useEffect, useState } from 'react';
import { Lock, Server, User, UserPlus } from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { api, EngineerUser } from '../services/api.ts';

export function SettingsPage() {
  const { engineer, updateEngineerProfile } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(engineer?.name || '');
  const [title, setTitle] = useState(engineer?.title || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [iceStatus, setIceStatus] = useState<{
    stunCount: number;
    hasTurnConfigured: boolean;
  } | null>(null);

  const [team, setTeam] = useState<Array<EngineerUser & { isActive: boolean }>>([]);
  const [newEngName, setNewEngName] = useState('');
  const [newEngEmail, setNewEngEmail] = useState('');
  const [newEngPassword, setNewEngPassword] = useState('');
  const [newEngRole, setNewEngRole] = useState<'engineer' | 'admin'>('engineer');
  const [creatingEng, setCreatingEng] = useState(false);

  useEffect(() => {
    api.webrtc
      .iceConfig()
      .then((res) => {
        setIceStatus({
          stunCount: res.iceServers.length,
          hasTurnConfigured: res.hasTurnConfigured,
        });
      })
      .catch(() => {});

    if (engineer?.role === 'admin') {
      api.auth
        .listEngineers()
        .then((res) => setTeam(res.engineers))
        .catch(() => {});
    }
  }, [engineer?.role]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.auth.updateProfile({
        name: name.trim(),
        title: title.trim(),
      });
      updateEngineerProfile(res.user);
      addToast({ variant: 'success', title: 'Profile updated' });
    } catch (err: any) {
      addToast({
        variant: 'error',
        title: 'Unable to update profile',
        description: err?.message,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await api.auth.updatePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      addToast({ variant: 'success', title: 'Password updated successfully' });
    } catch (err: any) {
      addToast({
        variant: 'error',
        title: 'Password update failed',
        description: err?.message,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleCreateEngineer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingEng(true);
    try {
      await api.auth.createEngineer({
        name: newEngName.trim(),
        email: newEngEmail.trim(),
        password: newEngPassword,
        role: newEngRole,
      });
      setNewEngName('');
      setNewEngEmail('');
      setNewEngPassword('');
      const refreshed = await api.auth.listEngineers();
      setTeam(refreshed.engineers);
      addToast({ variant: 'success', title: 'Support engineer added' });
    } catch (err: any) {
      addToast({
        variant: 'error',
        title: 'Unable to add team member',
        description: err?.message,
      });
    } finally {
      setCreatingEng(false);
    }
  };

  return (
    <DashboardLayout title="Account & Platform Settings" breadcrumb="Dashboard / Settings">
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Profile Settings */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <User className="h-4 w-4 text-indigo-600" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Engineer Profile
              </h2>
            </div>

            <Input
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label="Title / Role Display"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <Input label="Email Address" value={engineer?.email || ''} disabled />

            <div className="pt-2">
              <Button type="submit" variant="primary" loading={savingProfile}>
                Save Profile
              </Button>
            </div>
          </form>

          {/* Security & Password */}
          <form
            onSubmit={handleUpdatePassword}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Lock className="h-4 w-4 text-indigo-600" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Change Password
              </h2>
            </div>

            <Input
              label="Current Password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <Input
              label="New Password"
              type="password"
              placeholder="Minimum 8 characters"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />

            <div className="pt-2">
              <Button type="submit" variant="secondary" loading={savingPassword}>
                Update Password
              </Button>
            </div>
          </form>
        </div>

        {/* WebRTC ICE / TURN Infrastructure Status */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Server className="h-4 w-4 text-indigo-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              WebRTC NAT Traversal (STUN & TURN)
            </h2>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">STUN Discovery</p>
              <p className="mt-1 font-semibold text-slate-900">
                {iceStatus ? `${iceStatus.stunCount} ICE group(s) active` : 'Checking...'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Configured via server environment variable STUN_URLS.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">TURN Relay Server</p>
              <p className="mt-1 font-semibold text-slate-900">
                {iceStatus?.hasTurnConfigured
                  ? 'Configured & Active'
                  : 'Not Configured (STUN Direct Mode)'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Set TURN_URL, TURN_USERNAME, and TURN_CREDENTIAL in server environment for
                strict corporate firewalls.
              </p>
            </div>
          </div>
        </section>

        {/* Admin Team Provisioning */}
        {engineer?.role === 'admin' && (
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Support Team Accounts
              </h2>
            </div>

            <form
              onSubmit={handleCreateEngineer}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
            >
              <Input
                label="Name"
                placeholder="Jordan Lee"
                value={newEngName}
                onChange={(e) => setNewEngName(e.target.value)}
                required
              />
              <Input
                label="Email"
                type="email"
                placeholder="jordan@company.com"
                value={newEngEmail}
                onChange={(e) => setNewEngEmail(e.target.value)}
                required
              />
              <Input
                label="Temporary Password"
                type="password"
                minLength={8}
                placeholder="Min 8 chars"
                value={newEngPassword}
                onChange={(e) => setNewEngPassword(e.target.value)}
                required
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Role</label>
                <select
                  value={newEngRole}
                  onChange={(e) => setNewEngRole(e.target.value as 'engineer' | 'admin')}
                  className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="engineer">Engineer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <Button type="submit" variant="primary" loading={creatingEng} className="h-[44px]">
                Add Engineer
              </Button>
            </form>

            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {team.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">{member.name}</p>
                    <p className="text-xs text-slate-500">
                      {member.email} · {member.title}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-600 capitalize">
                    {member.role}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}
