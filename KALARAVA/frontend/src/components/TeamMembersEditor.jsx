import React from 'react';
import { Plus, Trash2, Users } from 'lucide-react';

export default function TeamMembersEditor({
  members = [],
  onChange,
  leaderName = 'You',
  leaderUsn = '',
  minMembers = 2,
  maxMembers = 15,
}) {
  const effectiveMin = Math.max(2, Number(minMembers || 2));
  const effectiveMax = Math.max(effectiveMin, Number(maxMembers || 15));
  const canAddMore = 1 + (members?.length || 0) < effectiveMax;

  const addMember = () => {
    if (!canAddMore) return;
    onChange([...(members || []), { name: '', usn: '', department: '' }]);
  };

  const updateMember = (idx, field, value) => {
    const next = (members || []).map((m, i) =>
      i === idx ? { ...m, [field]: field === 'usn' ? value.toUpperCase() : value } : m
    );
    onChange(next);
  };

  const removeMember = (idx) => {
    onChange((members || []).filter((_, i) => i !== idx));
  };

  const validCount = (members || []).filter((m) => String(m?.name || '').trim()).length;

  return (
    <div
      style={{
        border: '1px solid #d9dce6',
        borderRadius: 10,
        padding: 12,
        background: '#fafbff',
        marginTop: 8,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 8,
        }}
      >
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
          <Users size={15} /> Team Member List ({1 + validCount} / {effectiveMax} · Min {effectiveMin})
        </strong>
        <button
          type="button"
          className="btn btn-outline btn-small"
          onClick={addMember}
          disabled={!canAddMore}
        >
          <Plus size={14} /> {canAddMore ? 'Add Member' : `Max ${effectiveMax} Reached`}
        </button>
      </div>

      <div
        style={{
          fontSize: 12,
          color: '#4b5563',
          marginBottom: 8,
          background: '#eef2ff',
          padding: '6px 10px',
          borderRadius: 6,
        }}
      >
        Team Leader: <b>{leaderName}</b>
        {leaderUsn ? ` (${leaderUsn})` : ''} · Requires <b>{effectiveMin - 1}–{effectiveMax - 1}</b> additional teammates.
      </div>

      {(!members || members.length === 0) && (
        <p className="muted-note" style={{ margin: '6px 0' }}>
          No teammates added yet. Teams cannot be solo — click <strong>+ Add Member</strong> to add teammates.
        </p>
      )}

      {(members || []).map((m, idx) => (
        <div
          key={idx}
          style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 1fr 0.9fr auto',
            gap: 8,
            alignItems: 'center',
            marginBottom: 8,
          }}
        >
          <input
            required
            placeholder={`Teammate ${idx + 1} Name`}
            value={m.name || ''}
            onChange={(e) => updateMember(idx, 'name', e.target.value)}
          />
          <input
            required
            placeholder="USN / Roll No"
            value={m.usn || ''}
            onChange={(e) => updateMember(idx, 'usn', e.target.value)}
          />
          <input
            placeholder="Dept (optional)"
            value={m.department || ''}
            onChange={(e) => updateMember(idx, 'department', e.target.value)}
          />
          <button
            type="button"
            className="icon-btn danger"
            title="Remove Teammate"
            onClick={() => removeMember(idx)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
