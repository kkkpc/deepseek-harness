# SIWC phase 1 state

Baseline: upstream tag dsh-v0.3.0-rc.5, commit 42235f1263a2e7bd2e07617d27f498dcbb77a261.

This branch contains a loopback-only mock adapter and synthetic tests for model discovery, text and tool request projection, and a subset of Responses stream events. The mock adapter can be registered with the DSH LLM service in tests. It cannot contact a real provider and is not a production SIWC provider.

External event validation, complete SSE and tool semantics, production transport, OAuth, credential storage, live model discovery, and automated collaboration remain unimplemented. Check GitHub Actions for the actual build and regression status.

No real OAuth authorization, live inference, or account credentials are used.
