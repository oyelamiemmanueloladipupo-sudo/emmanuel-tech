import { clearGmailAccessToken, getGmailAccessToken } from './firebase';

export interface SendGmailPayload {
  to: string;
  subject: string;
  body: string;
  fromName?: string;
  fromEmail?: string;
}

export interface SendGmailResult {
  ok: true;
  messageId: string;
}

function stripHeaderBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeUtf8Base64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeaderWord(value: string): string {
  const clean = stripHeaderBreaks(value);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export async function sendGmailMessage(payload: SendGmailPayload): Promise<SendGmailResult> {
  const accessToken = getGmailAccessToken();
  if (!accessToken) {
    throw new Error('GMAIL_AUTH_REQUIRED');
  }

  const to = stripHeaderBreaks(payload.to);
  if (!to || !to.includes('@')) {
    throw new Error('Recipient email address is invalid.');
  }

  const subject = encodeMimeHeaderWord(payload.subject.slice(0, 200));
  const headers: string[] = [];
  if (payload.fromEmail) {
    const safeEmail = stripHeaderBreaks(payload.fromEmail);
    const safeName = payload.fromName ? encodeMimeHeaderWord(payload.fromName) : 'Emmanuel Tech';
    headers.push(`From: ${safeName} <${safeEmail}>`);
  }
  headers.push(`To: ${to}`);
  headers.push(`Subject: ${subject}`);
  headers.push('MIME-Version: 1.0');
  headers.push('Content-Type: text/plain; charset="UTF-8"');
  headers.push('Content-Transfer-Encoding: 8bit');

  const rawMessage = `${headers.join('\r\n')}\r\n\r\n${payload.body.replace(/\r?\n/g, '\r\n')}`;
  const raw = encodeUtf8Base64Url(rawMessage);

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (response.status === 401) {
    clearGmailAccessToken();
    throw new Error('GMAIL_AUTH_REQUIRED');
  }

  if (response.status === 403) {
    clearGmailAccessToken();
    throw new Error(
      'Gmail did not grant send permission for this session. Please reconnect Gmail and allow sending email.'
    );
  }

  if (!response.ok) {
    let detail = 'Gmail failed to send the message.';
    try {
      const errJson = (await response.json()) as { error?: { message?: string } };
      if (errJson.error?.message) detail = errJson.error.message;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }

  const data = (await response.json()) as { id?: string };
  return { ok: true, messageId: data.id ?? '' };
}

export function buildApprovalEmailDraft(appName: string, version: string, developerName: string): {
  subject: string;
  body: string;
} {
  return {
    subject: `Your app "${appName}" has been approved on Emmanuel Tech`,
    body: [
      `Hi ${developerName},`,
      '',
      `Great news! Your app submission "${appName}" (v${version}) has been reviewed and approved by the Emmanuel Tech team.`,
      '',
      `Its status has been updated from Pending to Approved, and users can now discover and download your APK directly on Emmanuel Tech.`,
      '',
      'Thank you for building with us.',
      '',
      'Best regards,',
      'Emmanuel Tech App Store',
    ].join('\n'),
  };
}

export function buildRejectionEmailDraft(
  appName: string,
  version: string,
  developerName: string,
  reason: string
): {
  subject: string;
  body: string;
} {
  return {
    subject: `Update on your "${appName}" submission on Emmanuel Tech`,
    body: [
      `Hi ${developerName},`,
      '',
      `Thank you for submitting "${appName}" (v${version}) to Emmanuel Tech.`,
      '',
      `After reviewing your submission, we cannot approve it yet. Reviewer feedback:`,
      reason || 'Please review your app details and APK package and resubmit.',
      '',
      `You can edit your app and resubmit it for review anytime from your Developer Hub.`,
      '',
      'Best regards,',
      'Emmanuel Tech App Store',
    ].join('\n'),
  };
}
