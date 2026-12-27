# Security

pagetour has no dependencies and makes no network requests. It shows `title` and `text` as plain text, so HTML in them never runs. Elements in `content` are added as they are, so do not build them from texts of strangers.

`startOnce` saves one entry in `localStorage`. Nothing else is stored.

Please report vulnerabilities through [GitHub's private vulnerability reporting](https://github.com/ckgiri/pagetour/security/advisories/new), and not in a public issue.
