# 04_build: write and test the code

One job: build exactly what the plan says.

## Inputs
- Working (this run): `features/{feature}/03_plan.md`
- Working (this run): `features/{feature}/01_spec.md`
- Reference (every run): `docs/plan/match-model.md`

Do NOT load: files the plan doesn't name, unless a test failure leads there.

## Process
1. Work on a branch named `feature/{feature}`.
2. Write the tests in the plan, then the code that passes them.
3. If the plan turns out to be wrong, stop and say why.
4. Update `docs/plan/` if the feature changed something written there.
5. Run `python -I _tools/links.py` and fix anything it lists.

## Outputs
- Code and tests -> the paths named in the plan

## Check
A person tries each acceptance criterion in the running app and ticks it in
`01_spec.md`. They then set `status: done`.
