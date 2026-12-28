# 01_spec: say what the feature must do

One job: turn an idea into a spec that can be tested.

## Inputs
- Working (this run): `features/{feature}/CONTEXT.md`
- Reference (every run): `docs/plan/overview.md`
- Reference (every run): `docs/plan/features.md`
- Reference (every run): `docs/plan/match-model.md`
- Reference (every run): `docs/plan/open-questions.md`

Do NOT load: `system-design.md`, prototype HTML, or other features' folders.

## Process
1. If the feature's goal is missing, stop and ask for it.
2. Fill in `01_spec.md`, using the words in the match model.
3. Mark anything the maintainer hasn't chosen as proposed.
4. List what isn't settled under Open questions. Link to a question that's
   already in the plan instead of copying it.

## Outputs
- `01_spec.md` -> `features/{feature}/`

## Check
A person reads the spec and confirms there are no open questions and that every
acceptance criterion could pass or fail. They then set `status: ux`.
