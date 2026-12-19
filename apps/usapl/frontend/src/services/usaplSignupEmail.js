import { BACKEND_URL } from '@shared/config/config.js';
import { getBackendAuthHeaders } from '@shared/utils/utils/backendAuthHeaders.js';

export async function sendUsaplSignupEmail({ to, subject, message }) {
  const response = await fetch(`${BACKEND_URL}/api/admin/send-email`, {
    method: 'POST',
    headers: await getBackendAuthHeaders(),
    body: JSON.stringify({
      emailType: 'usapl-signup',
      recipientEmail: to,
      subject,
      message,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success || !result.emailsSent) {
    throw new Error(result.message || result.results?.[0] || 'Could not send that email.');
  }
  return result;
}
