# Dart league: the feature pipeline

Say what it does, try it, plan it, build it.

| Status | Stage | Job |
| --- | --- | --- |
| `spec` | [01_spec](stages/01_spec/CONTEXT.md) | Say what the feature must do |
| `ux` | [02_ux](stages/02_ux/CONTEXT.md) | Make it clickable |
| `plan` | [03_plan](stages/03_plan/CONTEXT.md) | Decide how to build it |
| `build` | [04_build](stages/04_build/CONTEXT.md) | Write and test the code |
| `done` | none | Working and accepted |

`status:` names the stage a feature is in now. If a later stage shows the spec
is wrong, a person sets it back to `spec`.

- **Stable, every feature:** `docs/plan/` and `_templates/`
- **New for each feature:** `features/{name}/`

## Where this differs from standard ICM

- **Outputs sit in `features/{name}/`, not in each stage's `output/`.** Several
  features can be in progress, and each one's files should stay together.
- **Shared reference is `docs/plan/`, not `_shared/`.** It's where a person
  looks for it in a code repository.
- **Code isn't kept in the feature folder.** It lives where the plan says, and
  that folder gets its own `CONTEXT.md` when it's first created.
