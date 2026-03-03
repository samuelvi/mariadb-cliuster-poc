# Project Skills

Este archivo define las skills recomendadas para trabajar en `MariaDbCluster`.

## Local Skill (Project-specific)

### `project-context-maintainer`
- Ruta: `.skills/project-context-maintainer/SKILL.md`
- Uso: siempre que cambie comportamiento, arquitectura, scripts, tests o docs.
- Regla de proyecto: tras cada petición que altere el sistema, actualizar `PROJECT_CONTEXT.md` en el mismo turno.

## Recommended Global Skills

### `skill-creator`
- Ruta: `.skills/skill-creator/SKILL.md`
- Uso: crear o mejorar skills reutilizables.

### `writing-skills`
- Ruta: `.skills/writing-skills/SKILL.md`
- Uso: diseñar skills con enfoque práctico y validable.

### `test-driven-development`
- Ruta: `.skills/test-driven-development/SKILL.md`
- Uso: cambios funcionales con ciclo red-green-refactor.

### `verification-before-completion`
- Ruta: `.skills/verification-before-completion/SKILL.md`
- Uso: no declarar éxito sin evidencia ejecutada.

### `systematic-debugging`
- Ruta: `.skills/systematic-debugging/SKILL.md`
- Uso: cuando haya fallos inesperados en API, cluster o tests.

### `requesting-code-review`
- Ruta: `.skills/requesting-code-review/SKILL.md`
- Uso: antes de cerrar cambios de alcance medio/alto.

## Practical Sequence for This Repo
1. `test-driven-development`
2. Skill técnica específica (si aplica)
3. `verification-before-completion`
4. `project-context-maintainer`

## Documentation Coupling Rule
Si se toca cualquiera de estos directorios, revisar impacto en `PROJECT_CONTEXT.md`:
- `src/`
- `docker/`
- `tests/`
- `docs/`

## Compatibility
- `.codex` es un enlace simbólico a `.skills`.
- Cualquier referencia heredada a `.codex/...` sigue resolviendo al mismo contenido.
