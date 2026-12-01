import ForgotPassword from './ForgotPassword';

/** Opened from the link inside the reset email: jumps straight to the code step. */
export default function ResetPassword() {
  return <ForgotPassword startAtCode />;
}
