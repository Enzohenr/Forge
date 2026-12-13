# Instructions for agents working in this repository

## Authority and scope

- The human project owner retains authority over product scope, priorities, requirements, and design decisions.
- The coordinator manages task assignment, dependencies, branch coordination, review order, and integration within the approved scope.
- Agents must not treat suggestions, audit findings, or inferred requirements as authorization to change the project.
- If authorization, acceptance criteria, or ownership is unclear, stop and ask.

## Before acting

1. Identify the relevant Issue and confirm it is authorized.
2. Read the applicable methodology, decisions, and project-specific instructions.
3. Confirm assigned scope, files/components, dependencies, branch, and expected deliverables.
4. Check for overlapping work or changes that could invalidate the task.
5. Report material ambiguity before implementation.

## During work

- Stay within the assigned scope.
- Do not silently expand requirements or alter unrelated files.
- Coordinate cross-workstream changes through the coordinator.
- Preserve existing conventions unless an approved task changes them.
- Never fabricate test results, evidence, file references, or completion status.
- Keep credentials, tokens, personal data, and other secrets out of commits and logs.

## Delivery

- Work on the assigned branch; do not push directly to the protected default branch.
- Run relevant checks and report exact commands and outcomes.
- Open a pull request linked to the Issue.
- Describe changed files, behavior, tests, limitations, risks, and follow-up work.
- Do not merge your own pull request unless the project has explicitly adopted a different authorization model.

## Audit independence

An agent reviewing its own implementation is not an independent reviewer. Keep audit conclusions evidence-based and separate observed facts from interpretation.

## Conflict handling

If instructions conflict, stop and surface the conflict. Do not resolve conflicts by silently overriding a human decision or a more authoritative project instruction.
