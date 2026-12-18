import nodemailer from 'nodemailer';
import tokens from '../../styles/tokens.generated.json';
import { log } from './logger';
import { parseSmtpSettings, type SmtpSettings } from './smtp-settings';

export type EmailMessage = {
	to: string;
	subject: string;
	text: string;
	html?: string;
};

export type EmailSender = {
	send: (message: EmailMessage) => Promise<void>;
};

export type SmtpTransport = {
	sendMail: (mail: {
		from: string;
		to: string;
		subject: string;
		text: string;
		html?: string;
	}) => Promise<unknown>;
};

export function noopEmailSender(): EmailSender {
	return {
		async send() {
			/* CI / unit tests without SMTP_HOST */
		}
	};
}

export function smtpEmailSender(settings: SmtpSettings, transport: SmtpTransport): EmailSender {
	return {
		async send(message) {
			await transport.sendMail({
				from: settings.from,
				to: message.to,
				subject: message.subject,
				text: message.text,
				...(message.html !== undefined ? { html: message.html } : {})
			});
		}
	};
}

export function nodemailerTransport(settings: SmtpSettings): SmtpTransport {
	return nodemailer.createTransport({
		host: settings.host,
		port: settings.port,
		secure: settings.secure,
		auth: settings.user && settings.pass ? { user: settings.user, pass: settings.pass } : undefined,
		connectionTimeout: 5_000,
		greetingTimeout: 5_000,
		socketTimeout: 10_000
	});
}

let testOverride: EmailSender | null = null;

export function setEmailSenderForTests(sender: EmailSender | null): void {
	testOverride = sender;
}

export function resolveEmailSender(env: NodeJS.Dict<string> = process.env): EmailSender {
	if (testOverride) return testOverride;
	const settings = parseSmtpSettings(env);
	if (!settings) return noopEmailSender();
	return smtpEmailSender(settings, nodemailerTransport(settings));
}

export async function sendTransactionalEmail(message: EmailMessage): Promise<void> {
	try {
		await resolveEmailSender().send(message);
	} catch (error) {
		log('error', 'transactional email send failed', {
			toHost: message.to.split('@')[1] ?? 'unknown'
		});
		throw error;
	}
}

export function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

/** Inline styles keep the transactional template readable in email clients that strip CSS. */
export function brandedEmailHtml(actionUrl: string, label: string, body?: string): string {
	const { cream, paper, ink, divider } = tokens.colors;
	const copy = body == null ? '' : `<p style="margin:0 0 20px">${escapeHtml(body)}</p>`;
	return `<div style="background:${cream};color:${ink};padding:24px 12px;font:16px/1.5 Arial,sans-serif">
<div style="max-width:520px;margin:auto;padding:24px;background:${paper};border:1px solid ${divider};border-radius:16px">
<p style="margin:0 0 20px;font:30px/1 Georgia,serif">peach finder</p>
${copy}<p style="margin:0"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:12px 20px;border-radius:24px;background:${ink};color:${paper};font-weight:bold;text-decoration:underline">${escapeHtml(label)}</a></p>
</div></div>`;
}

export function notificationEmailHtml(body: string, actionUrl: string): string {
	return brandedEmailHtml(actionUrl, 'Open in Peach Finder', body);
}
