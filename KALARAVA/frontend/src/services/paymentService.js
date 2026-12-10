import api from './api';

export const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

export const paymentService = {
  getSettings: (collegeId) =>
    api.get('/payments/settings', { params: collegeId ? { collegeId } : undefined }).then((r) => r.data),
  updateSettings: (payload) => api.put('/payments/settings', payload).then((r) => r.data),
  createOrder: (payload) => api.post('/payments/create-order', payload).then((r) => r.data),
  createUpiIntent: (payload) => api.post('/payments/upi-intent', payload).then((r) => r.data),
  verifyPayment: (payload) => api.post('/payments/verify', payload).then((r) => r.data),
  submitUpiPayment: (payload) =>
    payload instanceof FormData
      ? api
          .post('/payments/submit-upi', payload, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
          .then((r) => r.data)
      : api.post('/payments/submit-upi', payload).then((r) => r.data),
  verifyManualPayment: (id, action) =>
    api.put(`/payments/${id}/verify-manual`, { action }).then((r) => r.data),
  refundPayment: (id) => api.put(`/payments/${id}/refund`).then((r) => r.data),
  getHistory: () => api.get('/payments/history').then((r) => r.data),
  getPaymentStatus: (paymentId) => api.get(`/payments/status/${paymentId}`).then((r) => r.data),
  getAdminTransactions: (params) =>
    api.get('/payments/admin/transactions', { params }).then((r) => r.data),
  downloadReceiptPdf: async (paymentId, filename = `KALARAVA-Receipt-${paymentId}.pdf`) => {
    const res = await api.get(`/payments/receipt/${paymentId}`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
};

export async function openRazorpayCheckout({
  orderPayload,
  prefill = {},
  description = 'KALARAVA Fee Payment',
  onVerified,
  onFailed,
  onDismiss,
  onNotConfigured,
  onError,
}) {
  const loaded = await loadRazorpayScript();
  if (!loaded) {
    const msg = 'Unable to load Razorpay Checkout SDK. Check your internet connection.';
    onError?.(msg);
    return { ok: false, reason: 'sdk_load_failed' };
  }

  let order;
  try {
    order = await paymentService.createOrder(orderPayload);
  } catch (err) {
    const data = err.response?.data;
    if (err.response?.status === 503 || data?.code === 'RAZORPAY_NOT_CONFIGURED') {
      onNotConfigured?.(data);
      return { ok: false, reason: 'not_configured' };
    }
    onError?.(data?.message || 'Could not initiate payment order.');
    return { ok: false, reason: 'order_failed' };
  }

  const rzp = new window.Razorpay({
    key: order.keyId,
    amount: order.amount,
    currency: order.currency || 'INR',
    name: 'KALARAVA',
    description: order.eventName || description,
    order_id: order.orderId,
    prefill: {
      name: prefill.name || '',
      email: prefill.email || '',
      contact: prefill.contact || '',
    },
    theme: { color: '#ff6b35' },
    modal: {
      ondismiss: () => onDismiss?.(order),
    },
    handler: async (resp) => {
      try {
        const verified = await paymentService.verifyPayment({
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature,
        });
        onVerified?.(verified);
      } catch (verifyErr) {
        const pid = verifyErr.response?.data?.paymentId || order.paymentId;
        const msg = verifyErr.response?.data?.message || 'Payment verification failed.';
        onFailed?.(pid, msg);
      }
    },
  });

  rzp.on('payment.failed', (failResp) => {
    onFailed?.(
      order.paymentId,
      failResp?.error?.description || failResp?.error?.reason || 'Payment failed at gateway.'
    );
  });

  rzp.open();
  return { ok: true, order };
}
