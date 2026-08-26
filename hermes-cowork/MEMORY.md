<!-- MEMORY.md — Agent personal notes [Hermes-style] -->
<!-- Limit: 2,200 chars (~800 tokens). Entries separated by § -->
<!-- Claude reads this at session start. Updates persist to disk immediately. -->
<!-- Usage: 0% — 0/2,200 chars | Last updated: 2026-06-22 -->

# MEMORY

§
그리메(Greeme)는 AX 컨설턴트이자 AI 서비스 개발자. 경영/기획/전략부터 제조/SCM/물류까지 다기능 실무 경험 보유. 최근 3년은 생성형 AI·Agentic AI 전문. Cowork에서 Hermes 스타일 폐쇄형 학습 루프 구현 프로젝트 시작 (2026-06-22).
§
Cowork 메모리 시스템 파일 위치:
- MEMORY.md → /hermes-cowork/MEMORY.md (에이전트 노트, 2200자 한도)
- USER.md → /hermes-cowork/USER.md (유저 프로파일, 1375자 한도)
- SESSION_LOG.md → /hermes-cowork/SESSION_LOG.md (세션 이력)
- SKILLS_USAGE.json → /hermes-cowork/SKILLS_USAGE.json (스킬 사용 추적)
§
스킬 자동 생성 트리거: 복잡한 멀티스텝 태스크 완료 후, 동일 패턴 2회 이상 반복 시, 유저가 "기억해줘"/"저장해줘" 요청 시.
§
Curator 주기: 매 10턴마다 자동 리뷰. 30일 미사용 스킬 → stale. 90일 → archive 제안.
§
AX-MES 프로젝트 (workspace/AX-MES): 구 폴더(Documents/5. AX-Demo/AX-MES-Portal) 이관 완료·삭제 검증됨 (2026-07-07, 소스 전량 신규가 최신). 유일 작업 폴더 = workspace/AX-MES. 하네스 서브에이전트 3종(agents/planner|executor|evaluator CLAUDE.md) + Hermes 루프(CLAUDE.md 하단 addon + hermes-cowork/ 스냅샷) 적용 완료 (2026-07-07). 구현 상태: Step 1~3 + 4-A 완료. /Users/greeme/Claude 루트는 보호 경로로 마운트 불가 → 하위 폴더 단위 연결.
