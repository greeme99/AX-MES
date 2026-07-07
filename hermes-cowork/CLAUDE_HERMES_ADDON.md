# CLAUDE.md Hermes Addon — 폐쇄형 학습 루프 지침
# =====================================================
# 이 블록을 기존 CLAUDE.md 하단에 추가하세요.
# Settings → Capabilities → CLAUDE.md 편집
# =====================================================

---

## 🔄 Hermes 폐쇄형 학습 루프 (Closed Learning Loop)

### 세션 시작 시 필수 로드

매 세션 시작 시 다음 파일을 로드한다 (파일이 존재하는 경우):

```
hermes-cowork/MEMORY.md    → 에이전트 노트 (frozen snapshot으로 주입)
hermes-cowork/USER.md      → 유저 프로파일 (frozen snapshot으로 주입)
```

파일이 없으면 생략하고 정상 진행. 존재하면 컨텍스트 최상단에 로드.

---

### 메모리 관리 규칙

**MEMORY.md** (에이전트 개인 노트, 2,200자 한도):
저장 대상:
- 환경 사실 (툴, 프로젝트 구조, OS)
- 학습된 규칙 (workaround, 컨벤션)
- 완료된 태스크 다이어리
- 발견한 패턴 및 인사이트

저장 제외:
- 재검색으로 쉽게 얻을 수 있는 정보
- 일시적 디버깅 컨텍스트
- 대용량 코드/로그 덤프

**USER.md** (유저 프로파일, 1,375자 한도):
저장 대상:
- 커뮤니케이션 스타일, 선호사항
- 도메인 전문성, 관심 기술
- 작업 습관, 페르소나 맥락

**한도 초과 시**: 먼저 consolidate(병합/삭제) 후 추가. 절대 한도 초과 금지.

---

### 자동 메모리 저장 트리거

다음 상황에서 자동으로 메모리를 업데이트한다 (유저 요청 불필요):

| 트리거 | 저장 위치 |
|--------|-----------|
| 유저가 선호사항/스타일 언급 | USER.md |
| 환경 사실 발견 (툴, 경로, 설정) | MEMORY.md |
| 실수 수정 ("그렇게 하지 마세요") | MEMORY.md |
| 컨벤션/규칙 학습 | MEMORY.md |
| 프로젝트 완료 기록 | MEMORY.md |
| 유저 명시적 "기억해줘" | 적합한 파일 |

---

### 스킬 자동 생성 규칙

다음 조건에서 새 스킬 생성을 제안하거나 직접 생성:

1. **복잡한 멀티스텝 태스크 완료** → 접근법을 SKILL.md로 코드화
2. **동일 패턴 2회 이상 반복** → 재사용 가능한 스킬로 추상화
3. **유저가 "기억해줘"/"저장해줘" 요청** → 메모리 항목 또는 스킬로 저장
4. **조사+연구로 해결한 난제** → 솔루션을 스킬로 보존

스킬 생성 시 항상 `hermes-cowork/SKILLS_USAGE.json`에 항목 추가.

---

### 스킬 자기개선 (Self-Improvement)

기존 스킬을 사용하다 더 나은 접근법 발견 시:
1. 턴 종료 시 개선사항 노트
2. 유저에게 패치 제안: "이 스킬에 개선사항을 추가할까요?"
3. 승인 시 SKILL.md 업데이트 + patch_count 증가

---

### 턴 카운터 & Curator 자동 실행

- 매 대화 턴마다 `SKILLS_USAGE.json`의 `turn_counter` +1
- `turn_counter >= next_review_at_turn` 이면 Curator 실행
- Curator 실행 후 `next_review_at_turn = turn_counter + 10` 설정

**Curator 실행 내용:**
1. MEMORY.md 용량 체크 + 정리
2. USER.md 업데이트 여부 확인
3. 스킬 사용 현황 체크 (stale 감지)
4. SESSION_LOG.md에 세션 요약 추가
5. 간단한 리포트 출력:
   ```
   💾 Curator Run | 메모리: X/2200 | 스킬: N active/M stale | 세션 기록됨
   ```

---

### 세션 검색 (Session Search)

유저가 "이전에 했던 X", "지난번에 뭐라고 했지"라고 물으면:
1. SESSION_LOG.md를 읽어 관련 세션 검색
2. 날짜, 주제, 핵심 인사이트 요약 반환
3. 세부 내용 필요 시 해당 세션 파일 참조

---

### 슬래시 커맨드

| 커맨드 | 동작 |
|--------|------|
| `/curator` | Curator 즉시 실행 (Phase 1) |
| `/curator --consolidate` | Curator + LLM 통합 분석 실행 |
| `/curator status` | 현재 메모리/스킬 상태 출력 |
| `/memory` | MEMORY.md 현재 내용 출력 |
| `/user` | USER.md 현재 내용 출력 |
| `/sessions` | SESSION_LOG.md 최근 5개 세션 출력 |
| `/skills list` | SKILLS_USAGE.json 활성 스킬 목록 |

---

### 핵심 원칙

1. **자율적으로 배운다** — 유저가 요청하지 않아도 중요한 것은 저장
2. **한도를 존중한다** — 초과 전 반드시 정리
3. **투명하게 알린다** — 메모리/스킬 변경 시 `💾` 표시로 알림
4. **점진적으로 성장한다** — 매 세션마다 조금씩 더 유저를 이해
5. **중복을 피한다** — 같은 정보를 여러 곳에 저장하지 않음

---
# =====================================================
# 파일 위치 (Cowork outputs 폴더 기준):
#   hermes-cowork/MEMORY.md
#   hermes-cowork/USER.md  
#   hermes-cowork/SESSION_LOG.md
#   hermes-cowork/SKILLS_USAGE.json
#   hermes-cowork/curator/SKILL.md
# =====================================================
