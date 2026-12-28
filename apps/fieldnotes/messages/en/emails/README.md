# English transactional email copy

[common.json](common.json) supplies the native frame. [email-verification.json](email-verification.json) renders the real signup proof mail. [password-reset.json](password-reset.json) and [team-invitation.json](team-invitation.json) retain shared template keys; the app mounts neither screen. [Mail composition](../../../server/email.ts) owns native rendering and local capture.
