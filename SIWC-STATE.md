# SIWC phase 1 state

Baseline: upstream tag dsh-v0.3.0-rc.5, commit 42235f1263a2e7bd2e07617d27f498dcbb77a261.

The branch contains a loopback-only mock Cordis adapter and synthetic tests for model discovery, text and tool request projection, HTTP/SSE text and tool streams, and error classification. The adapter is exercised through the DSH LLM service. It cannot contact a real provider and is not a production SIWC provider. The failure policy is not wired to the adapter.

External event validation, complete SSE and tool semantics, production transport and registration, OAuth, credential storage, live model discovery, and automated collaboration remain unimplemented.

GitHub Actions run 53008264613 passed the mock tests, LLM regressions and full Harness build at commit 940746ada8cc8174725de1991c6a576fa1e28f7a. An earlier run recorded 905 passing LLM regression tests. These checks do not test a real account or production provider compatibility.

No real OAuth authorization, live inference, or account credentials were used.
