# Hermes Cowork 설정 가이드
## Cowork 환경을 성장형 에이전트로 만들기

---

## 개요: Hermes 폐쇄형 학습 루프란?

NousResearch의 Hermes Agent는 **"The agent that grows with you"**를 슬로건으로 하는 자기개선형 AI 에이전트다.
핵심은 5개 레이어로 구성된 폐쇄형 학습 루프:

```
┌─────────────────────────────────────────────────────────┐
│              Hermes 폐쇄형 학습 루프                      │
│                                                          │
│  대화/태스크 실행                                          │
│       ↓                                                  │
│  [Curator] 백그라운드 리뷰 (매 ~10턴)                      │
│       ├── MEMORY.md 업데이트 (에이전트 노트)               │
│       ├── USER.md 업데이트 (유저 프로파일)                 │
│       ├── Skills 자동 생성/개선                           │
│       ├── SESSION_LOG 기록                               │
│       └── 스킬 lifecycle 관리 (active→stale→archive)     │
│                                                          │
│  다음 세션: frozen snapshot으로 메모리 주입                 │
│       → 에이전트가 점점 더 유저를 이해                      │
└─────────────────────────────────────────────────────────┘
```

---

## Cowork 구현 아키텍처

Hermes는 백그라운드 Python 포크로 Curator를 실행하지만,
Cowork에서는 CLAUDE.md 지침 + 파일 시스템으로 동일 패턴을 근사 구현한다.

```
hermes-cowork/
├── MEMORY.md          ← 에이전트 노트 (2,200자 한도, § 구분자)
├── USER.md            ← 유저 프로파일 (1,375자 한도, § 구분자)
├── SESSION_LOG.md     ← 세션 이력 (append-only, 최신 우선)
├── SKILLS_USAGE.json  ← 스킬 사용 추적 + 턴 카운터
├── curator/
│   └── SKILL.md       ← Curator 스킬 정의
└── SETUP_GUIDE.md     ← 이 파일
```

**CLAUDE.md Hermes Addon** (`CLAUDE_HERMES_ADDON.md`) → 기존 CLAUDE.md에 추가

---

## 설치 방법

### Step 1: 파일 폴더 설정

이 `hermes-cowork/` 폴더를 Cowork에서 항상 접근 가능한 위치에 복사:
- 추천: 홈 디렉터리 `~/hermes-cowork/`
- 또는 Cowork 워크스페이스 폴더 내

### Step 2: CLAUDE.md에 학습 루프 추가

1. Claude Cowork → Settings → Capabilities → CLAUDE.md 편집
2. `CLAUDE_HERMES_ADDON.md` 파일 전체 내용을 기존 CLAUDE.md **하단에 추가**
3. 파일 경로가 실제 위치와 맞는지 확인

### Step 3: 폴더 연결

Cowork에서 "Select Folder" → `hermes-cowork/` 폴더 선택
(또는 각 세션에서 Claude에게 폴더 경로 알려주기)

### Step 4: 첫 번째 확인

새 대화에서:
```
/curator status
```
→ 메모리 상태, 스킬 현황, 턴 카운터 출력되면 정상 작동

---

## 주요 기능

### 1. 자동 메모리 저장

유저가 "Python보다 TypeScript 선호" 언급 → Claude가 자동으로 USER.md에 저장
```
💾 User preference saved: TypeScript preferred over Python
```

### 2. 스킬 자동 생성

복잡한 태스크(예: LangGraph 멀티에이전트 설계) 완료 후:
```
💾 New skill created: ax-consulting:langgraph-multiagent-design
   This pattern has been saved for future use.
```

### 3. Curator 자동 실행

10턴마다:
```
💾 Curator Run #3 | 메모리: 847/2200 (38%) | 스킬: 5 active/1 stale | 세션 기록됨
```

### 4. 세션 검색

"지난번에 RAG 파이프라인 어떻게 설계했었지?" → SESSION_LOG.md 검색 후 요약

---

## Hermes vs Cowork 기능 대응표

| Hermes 기능 | Cowork 구현 | 차이점 |
|-------------|-------------|--------|
| MEMORY.md (2,200자) | MEMORY.md (동일) | ✅ 동일 |
| USER.md (1,375자) | USER.md (동일) | ✅ 동일 |
| Session Search (FTS5 SQLite) | SESSION_LOG.md 파일 검색 | ⚠️ 파일 기반 (느림) |
| Curator (백그라운드 포크) | CLAUDE.md 지침 + 10턴 트리거 | ⚠️ 포그라운드 실행 |
| Skill self-improvement | 동일 (수동 승인) | ✅ 동일 |
| Skills Hub (agentskills.io) | Cowork Skills 마켓플레이스 | ⚠️ 별도 생태계 |
| `hermes curator run` CLI | `/curator` 슬래시 커맨드 | ✅ 기능 동일 |
| Honcho dialectic user modeling | USER.md 수동 업데이트 | ❌ 미구현 (향후 확장) |
| FTS5 전체 세션 검색 | SESSION_LOG.md grep | ⚠️ 부분 구현 |

---

## 슬래시 커맨드 레퍼런스

```
/curator               Curator 즉시 실행 (Phase 1: prune only)
/curator --consolidate Curator + LLM 통합 분석 (Phase 2)
/curator status        메모리/스킬 현황 대시보드
/memory                MEMORY.md 현재 내용 출력
/user                  USER.md 현재 내용 출력
/sessions              최근 5개 세션 요약
/skills list           활성 스킬 목록 + 마지막 사용일
```

---

## 문제 해결

**메모리가 업데이트되지 않는 경우:**
→ CLAUDE.md에 Hermes Addon이 추가되어 있는지 확인
→ 파일 경로가 맞는지 확인 (`/curator status`로 체크)

**스킬이 자동 생성되지 않는 경우:**
→ 태스크가 충분히 복잡한지 확인 (단순 질답은 트리거 안됨)
→ "이 접근법을 스킬로 저장해줘"로 명시적 요청

**세션 로그가 쌓이지 않는 경우:**
→ `/curator`를 세션 종료 전에 수동 실행
→ 세션 종료 시 "오늘 세션 로그에 기록해줘" 요청

---

## 확장 로드맵

| 단계 | 기능 | 방법 |
|------|------|------|
| v1.0 (현재) | 파일 기반 메모리 + 수동 Curator | CLAUDE.md 지침 |
| v1.1 | 스케줄 태스크로 자동 Curator | Cowork 스케줄러 |
| v1.2 | Notion/Google Drive 메모리 백업 | MCP 연동 |
| v2.0 | Honcho 스타일 벡터 기반 유저 모델링 | 외부 메모리 Provider |

---

## 참고 자료

- [Hermes Agent GitHub](https://github.com/nousresearch/hermes-agent)
- [Hermes 공식 문서](https://hermes-agent.nousresearch.com/docs/)
- [Skills System](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills)
- [Persistent Memory](https://hermes-agent.nousresearch.com/docs/user-guide/features/memory)
- [Curator](https://hermes-agent.nousresearch.com/docs/user-guide/features/curator)
- [agentskills.io](https://agentskills.io) — Skills Hub

---
*Hermes Cowork v1.0 | Built by 그리메 | 2026-06-22*
