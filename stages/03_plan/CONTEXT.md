# 03_plan: decide how to build it

One job: turn the spec and prototype into a build plan.

## Inputs
- Working (this run): `features/{feature}/01_spec.md`
- Working (this run): `features/{feature}/02_ux.html`
- Reference (every run): `docs/plan/system-design.md`
- Reference (every run): `docs/plan/match-model.md`

Do NOT load: other features' plans, unless the spec names one it depends on.

## Process
1. If the prototype and spec disagree, stop and say where.
2. Fill in `03_plan.md`: approach, data changes, files and tests.
3. Give every acceptance criterion at least one test.
4. If the feature changes a rule in the match model, say so in the plan.

## Outputs
- `03_plan.md` -> `features/{feature}/`

## Check
A person confirms that every acceptance criterion has a test and that the data
changes can be undone. They then set `status: build`.
