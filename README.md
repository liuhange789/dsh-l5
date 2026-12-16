# L5 Ready — pass the publish contract before a registry tells you that you did not

Most DSH plugins that fail review fail on the same handful of contract details: a bundle patch that is not in `files`, an engines range that does not include the current dsh, a missing locale file, a README the index site cannot parse. L5 Ready runs 18 checks against one plugin directory, offline, and gives a fix per failed check.

## Install

```bash
dsh plugin --profile web add dsh-l5
```

Then just ask in plain language, or run the slash command:

- `/l5`  check the current workspace
- or ask in words and let the model pick the tool

## What it gives you

- 18 checks: name, version, description length, keywords, license, `dsh.bundle.patch`, main entry, files allow-list, engines, locale, both READMEs, provenance, repository, lib presence and credential-shaped strings.
- Runs offline against the directory: no install, no publish, no network.
- `l5_fix_plan` turns failures into an ordered list of edits.
- `l5_readme_block` prints the install block index sites expect.

## Tools the model can call

| Tool | What it does | Risk |
| --- | --- | --- |
| `l5_check` | run the 18 checks against a plugin directory | R0 read-only |
| `l5_fix_plan` | ordered fixes for the failed checks | R1 local write |
| `l5_readme_block` | the README block registries expect | R1 local write |

## Commands you can type

| Command | What it does |
| --- | --- |
| `/l5` | check the current workspace |
| `/l5-fix` | print the fix plan |

## What you actually see

```text
@liuhange/dsh-doctor: 18/18 checks passed

| code | check | result | found |
| --- | --- | --- | --- |
| L007 | dsh.bundle.patch | pass | ./cordis.patch.yml |
| L010 | engines.dsh | pass | >=0.2.2-rc.5 <0.3.0 |
| L013 | README.md | pass | present |
| L018 | lib/ | pass | no credential-shaped strings |
```

## Compatibility

- `dsh` >= 0.2.2-rc.5 < 0.3.0, tested on 0.2.2-rc.5. Node >= 20.
- Ships as a DSH bundle (`dsh.bundle.patch` + `cordis.patch.yml`), so `--dump-config` shows a `# == dsh-l5` layer.
- MIT. No account, no telemetry, no backend, and no API key of its own: it uses the model DSH already has.

## Safety and data

Read-only over the directory you point it at. No install, no publish, no network.

## Limits

It checks the contract, not the behaviour: a plugin can pass all 18 checks and still be useless, which is why the last step is a real install in a clean profile. The checks follow the current dsh release; when the contract changes, the check list changes with it.

---

[中文说明](./README.zh.md)
