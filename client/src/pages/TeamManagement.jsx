import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { authService } from '../services/authService.js';
import { extractApiError } from '../services/api.js';

export default function TeamManagement() {
  const { user: currentUser } = useAuth();
  const [members, setMembers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'accountant',
    jobTitle: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [membersRes, logsRes] = await Promise.all([
        authService.listMembers(),
        authService.getAuditLogs({ limit: 10 }),
      ]);
      setMembers(membersRes.data.members);
      setLogs(logsRes.data.logs);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load team data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddMember = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await authService.addMember(form);
      setSuccess(`Added ${form.name} as ${form.role}.`);
      setForm({ name: '', email: '', password: '', role: 'accountant', jobTitle: '' });
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(extractApiError(err, 'Could not add team member.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (member) => {
    setError('');
    setSuccess('');
    try {
      await authService.updateMember(member.id, { isActive: !member.isActive });
      setSuccess(`${member.name} has been ${member.isActive ? 'deactivated' : 'reactivated'}.`);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleRoleChange = async (member, newRole) => {
    setError('');
    setSuccess('');
    try {
      await authService.updateMember(member.id, { role: newRole });
      setSuccess(`Updated ${member.name}'s role to ${newRole}.`);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Team Management &amp; Audit Trail
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Invite team members and manage role-based permissions within your organization.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex w-fit items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
        >
          <UserPlus className="h-4 w-4" />
          Add Team Member
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleAddMember}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
            New Organization Member
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input
              required
              placeholder="Full Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              type="email"
              placeholder="Work Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              type="password"
              placeholder="Temp Password (Aa1, 8+ chars)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {currentUser?.role === 'owner' && <option value="admin">Admin</option>}
              <option value="accountant">Accountant</option>
              <option value="analyst">Financial Analyst</option>
            </select>
            <input
              placeholder="Job Title (optional)"
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Members Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <Users className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Organization Members ({members.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading team...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3">Member</th>
                  <th className="px-6 py-3">Role</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {members.map((member) => {
                  const isSelf = member.id === currentUser?.id;
                  const canEdit =
                    !isSelf && (currentUser?.role === 'owner' || member.role !== 'owner');
                  return (
                    <tr key={member.id}>
                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {member.name} {isSelf && <span className="text-xs text-slate-400">(You)</span>}
                        </p>
                        <p className="text-xs text-slate-500">{member.email}</p>
                      </td>
                      <td className="px-6 py-4">
                        {canEdit && currentUser?.role === 'owner' ? (
                          <select
                            value={member.role}
                            onChange={(e) => handleRoleChange(member, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium capitalize dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          >
                            <option value="owner">Owner</option>
                            <option value="admin">Admin</option>
                            <option value="accountant">Accountant</option>
                            <option value="analyst">Financial Analyst</option>
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <Shield className="h-3 w-3" />
                            {member.roleLabel || member.role}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            member.isActive
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {member.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {canEdit && member.role !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(member)}
                            className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                          >
                            {member.isActive ? 'Deactivate' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Log Preview */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Security &amp; Audit Activity
          </h2>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {logs.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No audit events recorded yet.</p>
          ) : (
            logs.map((log) => (
              <div key={log._id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-xs">
                <div>
                  <span className="font-mono font-medium text-slate-900 dark:text-white">
                    {log.action}
                  </span>
                  <span className="ml-2 text-slate-500">
                    by {log.userId?.name || 'System'} ({log.resourceType})
                  </span>
                </div>
                <span className="text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
