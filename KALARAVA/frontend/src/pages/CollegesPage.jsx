import React, { useEffect, useState } from 'react';
import { Building2, Plus, UserPlus } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { advancedService } from '../services/advancedService';
import { useAuth } from '../context/AuthContext';

export default function CollegesPage() {
  const { notify } = useAuth();
  const [colleges, setColleges] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [collegeForm, setCollegeForm] = useState({
    collegeCode: '',
    collegeName: '',
    city: '',
    address: '',
    contactEmail: '',
    contactPhone: '',
  });
  const [logoFile, setLogoFile] = useState(null);

  const [adminForm, setAdminForm] = useState({
    collegeId: '',
    fullName: '',
    email: '',
    password: 'gecr',
    phone: '',
  });

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      advancedService.listColleges().catch(() => []),
      advancedService.listCollegeAdmins().catch(() => []),
    ])
      .then(([cols, adms]) => {
        setColleges(cols);
        setAdmins(adms);
        if (cols.length && !adminForm.collegeId) {
          setAdminForm((p) => ({ ...p, collegeId: String(cols[0].id) }));
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateCollege = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(collegeForm).forEach(([k, v]) => fd.append(k, v));
      if (logoFile) fd.append('logo', logoFile);

      const res = await advancedService.createCollege(fd);
      notify(res.message, 'success');
      setCollegeForm({ collegeCode: '', collegeName: '', city: '', address: '', contactEmail: '', contactPhone: '' });
      setLogoFile(null);
      loadAll();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not register college.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!adminForm.collegeId) return;
    setBusy(true);
    try {
      const res = await advancedService.createCollegeAdmin(adminForm.collegeId, adminForm);
      notify(res.message, 'success');
      setAdminForm((p) => ({ ...p, fullName: '', email: '', phone: '' }));
      loadAll();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not create college admin.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleCollege = async (c) => {
    try {
      await advancedService.updateCollege(c.id, { isActive: !c.isActive });
      notify(`Updated ${c.collegeCode}`, 'success');
      loadAll();
    } catch (err) {
      notify(err.response?.data?.message || 'Update failed.', 'error');
    }
  };

  return (
    <Sidebar title="Colleges & Admins">
      <div className="dash-title">
        <div>
          <h1><Building2 size={20} /> Multi-College &amp; Super Admin Management</h1>
          <p>Register colleges, assign college admins, and inspect isolated campus metrics</p>
        </div>
      </div>

      <div className="admin-columns">
        <section className="panel form-panel">
          <div className="panel-heading"><h2><Plus size={16} /> Register New College</h2></div>
          <form className="grid-form" onSubmit={handleCreateCollege}>
            <div className="form-row">
              <label>
                College Code
                <input
                  required
                  value={collegeForm.collegeCode}
                  onChange={(e) => setCollegeForm((p) => ({ ...p, collegeCode: e.target.value.toUpperCase() }))}
                  placeholder="e.g. RVCE"
                />
              </label>
              <label>
                City
                <input
                  value={collegeForm.city}
                  onChange={(e) => setCollegeForm((p) => ({ ...p, city: e.target.value }))}
                  placeholder="Bengaluru"
                />
              </label>
            </div>
            <label>
              College Name
              <input
                required
                value={collegeForm.collegeName}
                onChange={(e) => setCollegeForm((p) => ({ ...p, collegeName: e.target.value }))}
                placeholder="Full College Name"
              />
            </label>
            <div className="form-row">
              <label>
                Contact Email
                <input
                  type="email"
                  value={collegeForm.contactEmail}
                  onChange={(e) => setCollegeForm((p) => ({ ...p, contactEmail: e.target.value }))}
                  placeholder="info@college.edu"
                />
              </label>
              <label>
                College Logo (optional)
                <input type="file" accept="image/*" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} />
              </label>
            </div>
            <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
              Register College
            </button>
          </form>
        </section>

        <section className="panel form-panel">
          <div className="panel-heading"><h2><UserPlus size={16} /> Create College Admin</h2></div>
          <form className="grid-form" onSubmit={handleCreateAdmin}>
            <label>
              Assign College
              <select
                required
                value={adminForm.collegeId}
                onChange={(e) => setAdminForm((p) => ({ ...p, collegeId: e.target.value }))}
              >
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>{c.collegeName} ({c.collegeCode})</option>
                ))}
              </select>
            </label>
            <div className="form-row">
              <label>
                Admin Full Name
                <input
                  required
                  value={adminForm.fullName}
                  onChange={(e) => setAdminForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="Prof. Coordinator"
                />
              </label>
              <label>
                Admin Email
                <input
                  type="email"
                  required
                  value={adminForm.email}
                  onChange={(e) => setAdminForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="admin@college.edu"
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                Password
                <input
                  required
                  minLength={4}
                  value={adminForm.password}
                  onChange={(e) => setAdminForm((p) => ({ ...p, password: e.target.value }))}
                />
              </label>
              <label>
                Phone
                <input
                  value={adminForm.phone}
                  onChange={(e) => setAdminForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="9876543210"
                />
              </label>
            </div>
            <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
              Create College Admin
            </button>
          </form>
        </section>
      </div>

      {loading ? (
        <Loading text="Loading colleges…" />
      ) : (
        <>
          <section className="panel">
            <div className="panel-heading"><h2>Registered Colleges ({colleges.length})</h2></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>College Name</th>
                    <th>Students</th>
                    <th>Admins</th>
                    <th>Events</th>
                    <th>Revenue</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {colleges.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.collegeCode}</strong></td>
                      <td><strong>{c.collegeName}</strong><small className="table-sub">{c.city}</small></td>
                      <td>{c.studentsCount}</td>
                      <td>{c.adminsCount}</td>
                      <td>{c.eventsCount}</td>
                      <td>₹{c.totalRevenue}</td>
                      <td><span className={`status ${c.isActive ? '' : 'cancelled'}`}>{c.isActive ? 'Active' : 'Inactive'}</span></td>
                      <td>
                        <button type="button" className="mini-link btn-like" onClick={() => toggleCollege(c)}>
                          {c.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading"><h2>College Administrators ({admins.length})</h2></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>College</th></tr></thead>
                <tbody>
                  {admins.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.fullName}</strong></td>
                      <td>{a.email}</td>
                      <td><span className="role-badge">{a.role}</span></td>
                      <td>{a.collegeName || 'All Colleges'} ({a.collegeCode || 'ROOT'})</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </Sidebar>
  );
}
