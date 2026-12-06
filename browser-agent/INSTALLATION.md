# Installation verification

The pinned release is `browser-use==1.0.9`, verified as published on PyPI on 2026-11-26. The GitHub Actions workflow installs the CLI and a local Chromium browser, then runs `browser-use --doctor` and a browser smoke test. This is an ephemeral CI validation, not a persistent browser host.
