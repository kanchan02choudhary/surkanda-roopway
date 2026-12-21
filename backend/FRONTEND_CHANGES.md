# Frontend changes (frontend source was not in the uploaded ZIP)

1. Booking form submit: keep the fields. After `POST /api/bookings`, the response has
   `{ bookingId, accessToken, payment }`. Go to `/booking/{bookingId}?t={accessToken}` and, if
   `payment` is not null, open Razorpay with `payment.keyId / orderId / amount / currency`
   (your existing Pay handler). In its success handler call `/verify-payment` as before.
2. Retry button: `POST /api/bookings/:id/pay` (same response fields as `payment`).
3. Tracker: steps = Booking Submitted, Payment, E-ticket (`payment_pending` = step 2, `paid` = step 3).
4. Remove "Pending Verification" badge, verification messages and the status polling interval.
   Keep only a refetch after payment.
5. Optional: show `paymentFailure` from `GET /api/bookings/:id` above the retry button.
