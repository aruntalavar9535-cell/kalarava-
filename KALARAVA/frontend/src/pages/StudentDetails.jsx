import React, { useEffect, useState } from 'react';
import { Search, Pencil, Check, X } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function StudentDetails() {
  const { notify } = useAuth();
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingUsnId, setEditingUsnId] = useState(null);
  const [usnDraft, setUsnDraft] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/admin/students', { params: { search } })
      .then((res) => setStudents(Array.isArray(res.data) ? res.data : []))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [search]);

  const toggleActive = async (id) => {
    try {
      const { data } = await api.put(`/admin/students/${id}/toggle`);
      notify(data.message, 'success');
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Action failed.', 'error');
    }
  };

  const saveUsn = async (id) => {
    try {
      const { data } = await api.put(`/admin/students/${id}/usn`, { usn: usnDraft });
      notify(data.message, 'success');
      setEditingUsnId(null);
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not update USN.', 'error');
    }
  };

  return (
    <Sidebar title="Student Details">
      <div className="dash-title">
        <div>
          <h1>Registered Students</h1>
          <p>View student profiles, USN, department, semester, and account status</p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <h2>Students ({students.length})</h2>
          <div className="search-box compact-search">
            <Search size={15} />
            <input placeholder="Search name, USN, email..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <Loading text="Loading students…" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>USN</th>
                  <th>Department &amp; Sem</th>
                  <th>Email &amp; Phone</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s._id}>
                    <td><strong>{s.fullName}</strong></td>
                    <td>
                      {editingUsnId === s._id ? (
                        <div className="table-actions">
                          <input
                            value={usnDraft}
                            onChange={(e) => setUsnDraft(e.target.value.toUpperCase())}
                            style={{ height: 28, width: 120, padding: '0 8px', borderRadius: 5, border: '1px solid #c2bee3', fontSize: 11 }}
                          />
                          <button type="button" className="icon-btn" onClick={() => saveUsn(s._id)} title="Save USN">
                            <Check size={13} />
                          </button>
                          <button type="button" className="icon-btn danger" onClick={() => setEditingUsnId(null)} title="Cancel">
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="table-actions">
                          <span>{s.usn || '—'}</span>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => { setEditingUsnId(s._id); setUsnDraft(s.usn || ''); }}
                            title="Change USN"
                          >
                            <Pencil size={12} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td>{s.department || '—'} · Sem {s.semester || '—'}</td>
                    <td>
                      {s.email}
                      <small className="table-sub">{s.phone}</small>
                    </td>
                    <td>
                      <span className={`status ${s.isActive ? '' : 'cancelled'}`}>
                        {s.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      <button type="button" className="mini-link btn-like" onClick={() => toggleActive(s._id)}>
                        {s.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!students.length && <div className="table-empty">No students registered yet.</div>}
          </div>
        )}
      </section>
    </Sidebar>
  );
}
