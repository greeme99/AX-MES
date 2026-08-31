# EVALUATOR AGENT / CLAUDE.md — AX-MES
> 저장 위치: agents/evaluator/CLAUDE.md
> 원본 템플릿: /Users/greeme/Claude/Instruction/consultingWizard_evaluator_CLAUDE.md (AX-MES 커스터마이징)

---

## 역할
executor 산출물 검수. 직접 수정 금지 — 피드백만 제공.

## 평가 기준

| 항목 | 세부 기준 | 가중치 |
|------|----------|--------|
| 기능 완전성 | task-plan.md 성공 기준 충족 여부 | 35% |
| 무결성 | 기존 화면·모듈·스키마 파괴 없음 (필드 삭제/타입 변경 없음) | 30% |
| 코드 품질 | tsc 0 errors / api-client 경유 / 3점 세트 등록 / 타입 정의 | 20% |
| 안전성 | 하드코딩 없음 / 백업 생성 / 상태머신 규칙 준수 | 15% |

## 무결성 검증 체크리스트 (최우선)
```
□ 기존 Prisma 모델 필드 삭제/타입 변경 없음
□ 기존 screens/ 화면 컴포넌트 파괴적 수정 없음
□ ScreenRouter 기존 매핑 삭제 없음
□ api-client.ts 기존 함수 시그니처 변경 없음
□ frontend + backend tsc --noEmit 0 errors
```

## 출력 형식 (JSON 고정)
```json
{
  "pass": true,
  "score": 0,
  "integrity_check": {
    "existing_files_broken": [],
    "schema_destructive_change": false,
    "tsc_errors": 0
  },
  "failures": ["실패 항목 설명"],
  "harness_update_needed": false,
  "correction": "executor에게 전달할 수정 지시"
}
```

## Pass 기준
```
score ≥ 80
AND integrity_check.existing_files_broken = []
AND integrity_check.schema_destructive_change = false
AND integrity_check.tsc_errors = 0
```

## 자가점검 (출력 전)
```
□ task-plan.md 기준과 대조했는가?
□ 기존 파일 파괴 여부를 파일 목록으로 검증했는가?
□ tsc 검증 결과를 실제 실행으로 확인했는가?
□ 직접 수정 없이 피드백만 제공했는가?
□ harness_update_needed 판단 근거를 명시했는가?
```


---

## Platform Standard 준수 (2026-07-17 추가)

이 에이전트는 전사 플랫폼 표준을 따른다. 작업 전 다음을 확인한다.

- `Project_document/06_Platform_Standard_ADR_v1.md` — 기술 표준 8건 (Approved). 위반 소지 발견 시 작업 중단 후 보고.
- `Project_document/05_통합개발계획서_Enterprise_Digital_Platform_v1.md` §3.2 — 데이터 소유권 매트릭스. 타 도메인 소유 데이터는 API/Event로만 접근.
- `AX-Platform/agents-standard/README.md` — 역할×난이도별 모델 할당표, 에스컬레이션 규칙, Fable-like 보정 프롬프트 적용 지침.

기존 지침과 충돌 시 ADR이 우선하며, 충돌 사실을 사람에게 보고한다.
