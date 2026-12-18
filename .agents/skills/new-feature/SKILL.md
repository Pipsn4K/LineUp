---
name: new-feature
description: Clarifies and confirms the requirements for a new LineUp feature before implementation. Use when the user requests new app behavior and needs to agree on the scope, acceptance criteria, or critical decisions before coding.
---

# Clarify a new LineUp feature

## Understand the request

- Read the feature request and inspect the relevant code, tests, and existing user flow. Resolve factual questions from the repository first. Keep this phase read-only.
- Summarize the problem, who the feature is for, the expected behavior, and the proposed scope. Write concrete acceptance criteria that a user or reviewer can check.

## Resolve decisions before implementation

- Ask focused questions where the answer would change behavior, scope, or risk. Group related questions and explain the consequences of each meaningful option. Keep routine, reversible implementation choices as stated assumptions.
- Surface critical decisions early when they apply. In LineUp, these may include which roles can view or change data, what happens to existing teams or events, whether stored data needs a migration or backfill, and how the feature affects current clients or recurring events. For destructive or hard-to-reverse changes, establish what happens to existing data and how recovery would work.
- Present the agreed behavior, scope boundaries, acceptance criteria, assumptions, and decisions in a concise recap. Ask the user to confirm that the recap matches their intent. Start implementation only once the user confirms the scope and the critical decisions are resolved. An explicit confirmation of the same scope and decisions already given in the conversation satisfies this step.
- If investigation later reveals a new critical decision or a material scope change, pause the affected work and confirm the revised behavior before proceeding.
