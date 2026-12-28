# 02_ux: make it clickable

One job: show how the feature works before any real code exists.

## Inputs
- Working (this run): `features/{feature}/01_spec.md`
- Reference (every run): `docs/plan/system-design.md`
- Reference (every run): `ux/scorer-prototype/README.md`

Do NOT load: the plan stage, or `ux/scorer-prototype/index.html` unless this
feature changes the scorer.

## Process
1. If the spec still has open questions, stop and list them.
2. Find which person and device the feature is for in the system design.
3. Build one self-contained page with made-up data, and label it as made up.
4. If the feature has no screen, write `02_ux.md` instead, with an example
   request and response.

## Outputs
- `02_ux.html` or `02_ux.md` -> `features/{feature}/`

## Check
A person completes each acceptance criterion in the prototype on the device it's
meant for. They then set `status: plan`.
