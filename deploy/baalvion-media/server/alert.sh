#!/usr/bin/env bash
# Emails one alert through Amazon SES, using a throwaway container so it works when the service is down.
#   alert.sh "subject" "text"
set -euo pipefail
ENV_FILE=${ENV_FILE:-/opt/baalvion/stack/media.env}
ALERT_TO=${ALERT_TO:-admin@baalvion.com}
docker run --rm --env-file "$ENV_FILE" -e A_TO="$ALERT_TO" -e A_SUBJECT="$1" -e A_TEXT="$2" -w /app baalvion-media-service node -e '
const { createEmailService } = require("@baalvion/email");
const text = process.env.A_TEXT;
createEmailService({ logger: { info() {}, warn() {}, error() {} } })
  .sendRaw({ to: process.env.A_TO, subject: process.env.A_SUBJECT, text, html: "<pre>" + text.replace(/[<>&]/g, " ") + "</pre>", category: "notifications", template: "baalvion-media-alert" })
  .then((r) => { console.log("alert " + r.status); process.exit(r.status === "sent" ? 0 : 1); });
'
