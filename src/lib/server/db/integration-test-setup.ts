import { noopEmailSender, setEmailSenderForTests } from '../shared/mailer';

/** Testcontainers suites should not depend on a local SMTP sink unless they opt into one. */
setEmailSenderForTests(noopEmailSender());
