import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { QrCode, Camera, CameraOff, Upload, CheckCircle2, Users } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import { advancedService } from '../services/advancedService';
import { eventService } from '../services/eventService';
import { useAuth } from '../context/AuthContext';

export default function QrScanner() {
  const { notify } = useAuth();
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState('all');
  const [report, setReport] = useState({ totalRegistered: 0, totalAttended: 0, attendanceRate: 0, records: [] });
  const [qrInput, setQrInput] = useState('');
  const [lastScanned, setLastScanned] = useState(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const loadReport = (evId = selectedEvent) => {
    setLoading(true);
    advancedService
      .getAttendanceReport(evId)
      .then((data) => setReport(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    eventService.listEvents().then((ev) => setEvents(Array.isArray(ev) ? ev : [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadReport(selectedEvent);
  }, [selectedEvent]);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  };

  useEffect(() => () => stopCamera(), []);

  const submitQr = async (payloadText) => {
    const clean = String(payloadText || '').trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const res = await advancedService.scanQr(clean);
      setLastScanned(res.record);
      setQrInput('');
      notify(res.message, 'success');
      loadReport(selectedEvent);
    } catch (err) {
      notify(err.response?.data?.message || 'QR verification failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      notify('Camera API not supported in this browser. Use QR image upload or code entry.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          scanLoop();
        }
      }, 150);
    } catch {
      notify('Could not access camera. Check browser permissions or upload a QR image.', 'error');
    }
  };

  const scanLoop = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (code?.data) {
        stopCamera();
        submitQr(code.data);
        return;
      }
    }
    rafRef.current = requestAnimationFrame(scanLoop);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (decoded?.data) {
        submitQr(decoded.data);
      } else {
        notify('Could not detect a valid QR code in that image.', 'error');
      }
    };
    img.src = URL.createObjectURL(file);
  };

  return (
    <Sidebar title="QR Attendance Scanner">
      <div className="dash-title">
        <div>
          <h1><QrCode size={20} /> QR Attendance Scanner</h1>
          <p>Scan student QR passes via webcam, QR image upload, or pass code</p>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-icon blue"><Users size={20} /></span>
          <div><strong>{report.totalRegistered}</strong><span>Total Registered</span></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon green"><CheckCircle2 size={20} /></span>
          <div><strong>{report.totalAttended}</strong><span>Total Attended</span></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon purple"><QrCode size={20} /></span>
          <div><strong>{report.attendanceRate}%</strong><span>Attendance Rate</span></div>
        </div>
      </div>

      <div className="admin-columns">
        <section className="panel form-panel">
          <div className="panel-heading"><h2>Scan QR Pass</h2></div>
          <div className="scanner-actions">
            {cameraOn ? (
              <button type="button" className="btn btn-outline" onClick={stopCamera}>
                <CameraOff size={16} /> Stop Camera
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={startCamera}>
                <Camera size={16} /> Start Camera Scan
              </button>
            )}
            <label className="btn btn-outline upload-qr-btn">
              <Upload size={16} /> Scan QR Image
              <input type="file" accept="image/*" hidden onChange={handleImageUpload} />
            </label>
          </div>

          {cameraOn && (
            <div className="scanner-preview">
              <video ref={videoRef} playsInline muted />
              <canvas ref={canvasRef} hidden />
            </div>
          )}

          <form
            className="grid-form"
            style={{ marginTop: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              submitQr(qrInput);
            }}
          >
            <label>
              Or Paste Registration Code / QR Data
              <input
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="e.g. KLR-XXXX-YYYY or scanned JSON"
              />
            </label>
            <button type="submit" className="btn btn-primary btn-small" disabled={busy || !qrInput.trim()}>
              {busy ? 'Verifying…' : 'Verify & Mark Present'}
            </button>
          </form>

          {lastScanned && (
            <div className="reg-status-box" style={{ marginTop: 14 }}>
              <div>
                <strong><CheckCircle2 size={16} /> Marked Present: {lastScanned.studentName}</strong>
                <span>
                  USN: <b>{lastScanned.usn}</b> · Event: <b>{lastScanned.eventName}</b> · Pass: {lastScanned.registrationCode}
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>Event Attendance Report</h2>
            <select
              className="compact-select"
              value={selectedEvent}
              onChange={(e) => setSelectedEvent(e.target.value)}
            >
              <option value="all">All Events</option>
              {events.map((ev) => (
                <option key={ev._id} value={ev._id}>{ev.eventName}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <Loading text="Loading attendance…" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pass ID</th>
                    <th>Student</th>
                    <th>Event</th>
                    <th>Status</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {report.records.map((r) => (
                    <tr key={r.registrationRowId}>
                      <td><strong>{r.registrationCode}</strong></td>
                      <td><strong>{r.studentName}</strong><small className="table-sub">{r.usn}</small></td>
                      <td>{r.eventName}</td>
                      <td>
                        <span className={`status ${r.attendanceStatus === 'Present' ? '' : 'cancelled'}`}>
                          {r.attendanceStatus}
                        </span>
                      </td>
                      <td>{r.attendedAt ? formatDate(r.attendedAt) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!report.records.length && <div className="table-empty">No attendance records yet.</div>}
            </div>
          )}
        </section>
      </div>
    </Sidebar>
  );
}
