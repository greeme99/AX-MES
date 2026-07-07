---
name: hermes-cowork:curator
description: >
  Background skill maintenance and learning loop review.
  Run after every ~10 turns, or when user says /curator.
  Reviews skill usage, proposes consolidations, updates memory,
  logs session, and manages stale/archived skills.
user-invocable: true
trigger_phrases:
  - /curator
  - 스킬 정리해줘
  - 메모리 점검해줘
  - 학습 루프 실행
---

# Curator — Hermes Cowork Learning Loop

The curator maintains the closed learning loop. It runs automatically every ~10 agent turns,
or on demand via `/curator`. It has two phases: **deterministic prune** (always) + **LLM consolidation** (on demand).

---

## Phase 1: Automatic Review (Every 10 Turns)

### Step 1 — Load State

Read the following files:
```
hermes-cowork/MEMORY.md
hermes-cowork/USER.md
hermes-cowork/SKILLS_USAGE.json
```

Increment `turn_counter` in SKILLS_USAGE.json. If `turn_counter >= next_review_at_turn`, proceed. Set `next_review_at_turn = turn_counter + 10`.

### Step 2 — Memory Review

Check MEMORY.md:
- Is it above 80% capacity (1,760/2,200 chars)? If yes → consolidate entries before adding new ones.
- Are any entries stale (project completed, no longer relevant)? → Remove them.
- Did this session produce learnings worth saving? → Add compact entry.

Check USER.md:
- Did the user express a new preference? → Update.
- Is it above 80% (1,100/1,375 chars)? → Consolidate.

**Memory write rules (strict):**
- **Add**: New fact, preference, lesson learned, environment detail
- **Replace**: Update existing entry (use unique substring match)
- **Remove**: Stale, superseded, or trivially re-discoverable info
- **Never exceed** the char limit — consolidate first, then add

### Step 3 — Skill Lifecycle Check

Read SKILLS_USAGE.json. For each skill:
```
last_used_at > 30 days ago AND state == "active"  → mark state: "stale"
last_used_at > 90 days ago AND state == "stale"   → propose archive to user
pinned == true                                      → skip all transitions
```

Output a brief report:
```
💾 Curator Run #N | 2026-MM-DD
  Memory: X/2200 chars (Y%) — Z entries updated
  User:   X/1375 chars (Y%) — Z entries updated  
  Skills: N active | M stale | K archived
  New skills created: [list or none]
```

### Step 4 — Session Log

Append to SESSION_LOG.md:
```markdown
## YYYY-MM-DD | [brief topic] | [skills_created: none/name] | [memory: updated/unchanged]

**주제:** ...
**핵심 인사이트:** ...
**다음 세션 액션:** ...
```

---

## Phase 2: LLM Consolidation (On-Demand: `/curator --consolidate`)

Run only when explicitly requested. Survey all agent-created skills:

1. **Identify overlaps** — skills covering the same domain with minor variation
2. **Propose merges** — "skill-A + skill-B → umbrella-skill-C"
3. **Propose archives** — skills never used after creation
4. **Present to user** — always confirm before mutating

```
Claude: 다음 스킬 정리를 제안합니다:
  - [merge] ax-strategy-v1 + ax-framework-v2 → ax-strategy (umbrella)
  - [archive] quick-report-v1 (30일 미사용)
  진행할까요? (y/n)
```

---

## Skill Auto-Creation Triggers

Claude should proactively create a new skill when:

| Trigger | Action |
|---------|--------|
| Complex multi-step task completed | Codify approach as SKILL.md |
| Same pattern repeated ≥2 times | Abstract into reusable skill |
| User says "기억해줘" / "저장해줘" | Save as memory entry OR skill |
| Novel problem solved with research | Create skill with the solution |

**Skill creation template:**
```markdown
---
name: [domain]:[task-name]
description: [one-line trigger description]
created_by: agent
created_at: YYYY-MM-DD
use_count: 0
---

# [Skill Name]

## When to Use
[trigger conditions]

## Approach
[step-by-step procedure]

## Key Learnings
[what worked, what to avoid]

## Example
[concrete input → output example]
```

---

## Skill Self-Improvement (During Use)

When Claude uses a skill and encounters a better approach:
1. Note the improvement at end of turn
2. Propose patch to user: "이 스킬에 개선사항을 추가할까요?"
3. On approval: update the skill's SKILL.md
4. Increment `patch_count` in SKILLS_USAGE.json

---

## Curator Status Command

When user says `/curator status`:
```
📊 Curator Status | 2026-MM-DD
  Last run: [date] | Turn: [N]/[next_at]
  Memory: X/2200 chars | User: X/1375 chars
  Skills: [N active] [M stale] [K archived]
  Pinned: [list]
  Session count: [N]
  Last session: [date + topic]
```

---

## Error Handling

- Memory full → consolidate before adding, never drop silently
- Skill file not found → log to SESSION_LOG, skip gracefully
- User rejects memory write → respect, do not retry same session
