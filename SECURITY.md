# Security policy

## Supported versions

This is an experimental project. No release has been independently security-audited. Report issues against the latest main branch and include the revision identifier.

## Reporting

Please use GitHub private vulnerability reporting if the maintainer has enabled it. Otherwise use an established private maintainer contact channel. Do not publish credentials, pairing secrets or live device identifiers in an issue. If a secret is exposed, revoke and replace it promptly.

## Known risks and release gates

- The legacy public MQTT broker does not enforce private device authorization. Restrict that interface to simulation.
- Verify the newer firmware and browser use the same authenticated broker with verified TLS and separate least-privilege access policies.
- Replace placeholder passwords and the example pairing PIN. A device identifier alone is not a secret. Do not save real credentials in the repository.
- Review session ownership, replay and retained-message behavior, and broker topic authorization. Do not assume the existence of code is proof that all attacks are prevented.
- Reconnection scheduling does not guarantee that network library calls are non-blocking. Verify safety timing with controlled fault injection.
- Validate emergency stop, disconnect handling and disarming independently of the browser. A physical cutoff and supervised stationary tests are necessary before physical use.
- Never test against other people's devices or public topics.

No security warranty or safety certification is provided.
