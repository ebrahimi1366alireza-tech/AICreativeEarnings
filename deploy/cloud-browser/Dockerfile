FROM mcr.microsoft.com/playwright:v1.65.2-noble

USER root
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init curl \
  && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 10001 browser \
  && mkdir -p /home/browser/profile \
  && chown -R browser:browser /home/browser
USER browser
WORKDIR /home/browser

ENV HOME=/home/browser
ENV CHROME_PROFILE=/home/browser/profile
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl --fail --silent http://127.0.0.1:9222/json/version >/dev/null || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["bash", "-lc", "CHROME_BIN=$(find /ms-playwright -type f -name chrome -perm /111 -print -quit); test -n \"$CHROME_BIN\"; exec \"$CHROME_BIN\" --headless=new --no-sandbox --disable-dev-shm-usage --no-first-run --no-default-browser-check --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir=\"$CHROME_PROFILE\" about:blank"]
