# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately through GitHub: [open a security advisory](https://github.com/KerdanetYvan/limitc/security/advisories/new). You will get an answer within 7 days. Once a fix is released, the advisory is published with credit to you, unless you prefer otherwise.

## Supported versions

Only the latest release receives fixes. A faulty release is fixed by a newer version.

## Scope

LimitC is designed to:

- never read, store or send Claude credentials or tokens;
- keep usage data on your computer (`%LOCALAPPDATA%\LimitC`);
- connect to the network only to check for and download its own updates from GitHub, with signed update artifacts.

Anything that breaks one of these promises is a vulnerability.
