import axios from 'axios';

// Resend's HTTPS API rather than SMTP: Render's free plan blocks SMTP ports.
// https://resend.com/docs/api-reference/emails/send-email
const RESEND_URL = 'https://api.resend.com/emails';

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Sends an email. Returns false (after logging why) instead of throwing. */
export const sendEmail = async ({ to, subject, html, text }: EmailOptions): Promise<boolean> => {
  const { RESEND_API_KEY, EMAIL_FROM, NODE_ENV } = process.env;

  if (!RESEND_API_KEY || !EMAIL_FROM) {
    // Local development works without an email account: print the message so
    // its link can be clicked. Never in production, since links hold secrets.
    if (NODE_ENV === 'development') {
      console.log(`[email not configured] Would send "${subject}" to ${to}:\n${text}`);
      return true;
    }
    console.error('Email configuration missing. Please set RESEND_API_KEY and EMAIL_FROM');
    return false;
  }

  try {
    const response = await axios.post<{ id: string }>(
      RESEND_URL,
      { from: EMAIL_FROM, to, subject, html, text },
      {
        headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
        timeout: 8000, // below the frontend's 15s request timeout
      }
    );
    console.log('Email sent successfully:', response.data.id);
    return true;
  } catch (error) {
    // Log selected fields only: the full axios error contains the API key.
    const err = error as { message?: string; response?: { status: number; data: unknown } };
    console.error('Error sending email:', {
      subject,
      error: err.message,
      status: err.response?.status,
      details: err.response?.data,
    });
    return false;
  }
};
