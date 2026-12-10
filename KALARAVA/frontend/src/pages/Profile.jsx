import React, { useState } from 'react';
import Sidebar from '../components/Sidebar';
import TeamMembersEditor from '../components/TeamMembersEditor';
import { authService } from '../services/authService';
import { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Profile() {
  const { user, updateUser, notify } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [usn, setUsn] = useState(user?.usn || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [semester, setSemester] = useState(String(user?.semester || '5'));
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [teamName, setTeamName] = useState(user?.teamName || '');
  const [teamLogoFile, setTeamLogoFile] = useState(null);
  const [removeTeamLogo, setRemoveTeamLogo] = useState(false);
  const [teamMembers, setTeamMembers] = useState(
    Array.isArray(user?.teamMembers) ? user.teamMembers : []
  );
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedMembers = (teamMembers || []).filter(
      (m) => String(m?.name || '').trim() || String(m?.usn || '').trim()
    );
    if (
      user?.role === 'student' &&
      (teamName.trim() || teamLogoFile || (user?.teamLogo && !removeTeamLogo) || cleanedMembers.length > 0)
    ) {
      if (!teamName.trim()) {
        notify('Please enter a Team Name when setting up your team.', 'error');
        return;
      }
      if (cleanedMembers.length < 1) {
        notify('Solo teams are not allowed. Add at least 1 additional team member.', 'error');
        return;
      }
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('fullName', fullName);
      if (user?.role === 'student') {
        fd.append('usn', usn);
        fd.append('department', department);
        fd.append('semester', semester);
        fd.append('teamName', teamName);
        fd.append('teamMembers', JSON.stringify(cleanedMembers));
        if (teamLogoFile) fd.append('teamLogo', teamLogoFile);
        if (removeTeamLogo) fd.append('removeTeamLogo', 'true');
      } else {
        fd.append('department', department);
      }
      fd.append('phone', phone);
      if (newPassword) {
        fd.append('currentPassword', currentPassword);
        fd.append('newPassword', newPassword);
      }
      if (imageFile) fd.append('profileImage', imageFile);

      const res = await authService.updateProfile(fd);
      updateUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setImageFile(null);
      setTeamLogoFile(null);
      setRemoveTeamLogo(false);
      notify(res.message || 'Profile updated!', 'success');
    } catch (err) {
      notify(err.response?.data?.message || 'Could not update profile.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sidebar title="My Profile">
      <div className="dash-title">
        <div>
          <h1>My Profile</h1>
          <p>Manage your account details, profile photo, and password</p>
        </div>
      </div>

      <section className="panel profile-panel">
        {user?.profileImage ? (
          <img
            src={resolveAssetUrl(user.profileImage)}
            alt={user.fullName}
            className="profile-photo"
          />
        ) : (
          <div className="profile-avatar">{user?.fullName?.[0] || 'U'}</div>
        )}
        <h3>{user?.fullName}</h3>
        <p>{user?.email} {user?.usn ? `· ${user.usn}` : ''}</p>
        <span className="role-badge">{user?.role}</span>

        <form className="profile-form" onSubmit={handleSubmit}>
          <label>
            Full Name
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          {user?.role === 'student' && (
            <label>
              USN
              <input
                required
                minLength={4}
                value={usn}
                onChange={(e) => setUsn(e.target.value.toUpperCase())}
                placeholder="e.g. GECR24CS001"
              />
            </label>
          )}
          <div className="form-row">
            <label>
              Department
              <input value={department} onChange={(e) => setDepartment(e.target.value)} />
            </label>
            {user?.role === 'student' && (
              <label>
                Semester
                <select value={semester} onChange={(e) => setSemester(e.target.value)}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={String(s)}>Semester {s}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label>
            Phone Number
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            Profile Picture (optional)
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setImageFile(e.target.files?.[0] || null)} />
          </label>
          {user?.role === 'student' && (
            <>
              <div className="form-row">
                <label>
                  Team Name (optional, min 2 members — not solo)
                  <input
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. ByteBuilders"
                  />
                </label>
                <label>
                  Team Logo (optional, PNG/JPG/WEBP)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      setTeamLogoFile(e.target.files?.[0] || null);
                      setRemoveTeamLogo(false);
                    }}
                  />
                  {user?.teamLogo && !removeTeamLogo && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                      <img
                        src={resolveAssetUrl(user.teamLogo)}
                        alt="Team Logo"
                        style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, border: '1px solid #d9dce6' }}
                      />
                      <button
                        type="button"
                        className="btn btn-outline btn-small"
                        onClick={() => {
                          setTeamLogoFile(null);
                          setRemoveTeamLogo(true);
                        }}
                      >
                        Remove Logo
                      </button>
                    </div>
                  )}
                </label>
              </div>
              <TeamMembersEditor
                members={teamMembers}
                onChange={setTeamMembers}
                leaderName={fullName || user?.fullName}
                leaderUsn={usn || user?.usn}
              />
            </>
          )}
          <div className="form-row">
            <label>
              Current Password <small>(to change password)</small>
              <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </label>
            <label>
              New Password
              <input type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </label>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      </section>
    </Sidebar>
  );
}
