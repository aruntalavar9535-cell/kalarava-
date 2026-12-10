import Razorpay from "razorpay";

const isPlaceholder = (val) =>
  !val ||
  /your_test_key|your_razorpay_|your_key|your_webhook|replace_with/i.test(val.trim());

export const isRazorpayConfigured = () =>
  !isPlaceholder(process.env.RAZORPAY_KEY_ID) &&
  !isPlaceholder(process.env.RAZORPAY_KEY_SECRET);

export const getRazorpayInstance = () => {
  if (!isRazorpayConfigured()) {
    return null;
  }

  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID.trim(),
    key_secret: process.env.RAZORPAY_KEY_SECRET.trim(),
  });
};
