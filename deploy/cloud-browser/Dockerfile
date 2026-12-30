FROM mcr.microsoft.com/playwright:v1.65.2-noble

USER root
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home --uid 10001 --shell /usr/sbin/nologin browser \
  && install -d -o browser -g browser -m 0700 /var/lib/ai-creative-browser \
  && install -d -o browser -g browser -m 0700 /dev/shm/ai-creative-browser-runtime

WORKDIR /app
COPY deploy/cloud-browser/package.json ./package.json
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN npm install --omit=dev --no-audit --no-fund

COPY --chown=browser:browser browser-agent/self-hosted-relay-server.mjs ./browser-agent/self-hosted-relay-server.mjs
COPY --chown=browser:browser browser-agent/session-vault-browser-runner.mjs ./browser-agent/session-vault-browser-runner.mjs
COPY --chown=browser:browser lib/cloud-browser-session-vault.mjs ./lib/cloud-browser-session-vault.mjs
COPY --chown=browser:browser supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs ./supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs

ENV HOME=/home/browser
ENV NODE_ENV=production
USER 10001:10001

EXPOSE 8443
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD-SHELL test "$(curl --insecure --silent --output /dev/null --write-out '%{http_code}' https://127.0.0.1:8443/v1/execute)" = "405"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "browser-agent/self-hosted-relay-server.mjs"]
