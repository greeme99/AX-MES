# 화면정의서(UI/UX) v1.0

**프로젝트명:** MES Portal Prototype  
**대상 시스템:*기반 MES Portal  
**작성 목적:** 제공 이미지 분석 내용을 기반으로 Claude Cowork / Vibe Coding 환경에서 MES Portal 프로토타입을 개발하기 위한 화면 구조, 메뉴체계, UI/UX 기준, 주요 화면 요구사항을 정의합니다.  
**작성 기준:** 이미지 기반 분석 결과. 일부 세부 메뉴명은 사진 해상도상 판독 가능한 범위에서 정리하였으며, 실제 개발 전 현업 확인이 필요합니다.

---

## 1. 문서 개요

### 1.1 목적

본 문서는 MES Portal의 화면 구조와 사용자 경험을 정의하여, Claude Cowork 또는 기타 바이브 코딩 도구가 일관된 기준으로 화면을 구현할 수 있도록 하는 개발 입력 문서입니다.

MES Portal은 생산, 제조품질, 설비, 물류, 품질분석, MRM 기준정보를 하나의 포털에서 탐색하고 운영할 수 있는 제조 운영 통합 시스템입니다.

### 1.2 개발 방향

본 프로토타입은 실제 MES 전체 기능을 완전 구현하는 것이 아니라, 다음 목적에 집중합니다.

1. MES Portal의 전체 메뉴체계를 한눈에 이해할 수 있는 포털형 메인 화면 구현
2. 대분류별 메뉴 탐색 UX 구현
3. 생산/품질/설비/물류/MRM 기준정보의 업무 구조를 시각적으로 표현
4. 향후 AI/AX 기능 확장을 고려한 카드형 대시보드와 Quick Search 구조 반영
5. 제조 현장 사용자가 빠르게 원하는 메뉴에 접근할 수 있는 실무형 UX 구현

---

## 2. 전체 정보구조 IA

### 2.1 최상위 메뉴

MES Portal의 최상위 메뉴는 다음과 같이 구성합니다.

| 순번 | 최상위 메뉴 | 설명 | 우선 구현 여부 |
|---:|---|---|---|
| 1 | 제조설계 | 제품/공정/BOM 설계 관련 기준 및 설계 업무 영역 | 2차 |
| 2 | 생산 | 생산계획, 생산준비, 공정관리, 생산이력 관리 | 1차 |
| 3 | 제조품질 | 공정품질, 출하품질, 품질개선, 품질 운영정보 | 1차 |
| 4 | 설비 | 설비 준비, 보전, 가동효율, 설비정보 관리 | 1차 |
| 5 | 물류 | 이동지시, 출하계획, 출하실적, 물류기기, 예측관리 | 1차 |
| 6 | 품질분석 | 품질 모니터링, 이상감지, 시장품질, 품질이슈 분석 | 1차 |
| 7 | MRM | 인력, 설비, 자재, 방법, 시스템 기준정보 관리 | 1차 |
| 8 | WorkPlace | 업무 협업/포털 영역 | 2차 |

### 2.2 전체 메뉴 트리

```text
MES Portal
├─ 제조설계
├─ 생산
│  ├─ 자원점검
│  ├─ 생산계획
│  ├─ 생산준비
│  ├─ 공정관리
│  ├─ 공정분석
│  └─ 운영정보
├─ 제조품질
│  ├─ 공정품질
│  ├─ 출하품질
│  ├─ 품질개선
│  └─ 제조품질 운영정보
├─ 설비
│  ├─ 준비/보전
│  ├─ 효율/이상감지
│  ├─ GAMMA+
│  └─ 설비정보
├─ 물류
│  ├─ 이동지시 계획/실행
│  ├─ 운반관리 운영정보
│  ├─ 출하계획
│  ├─ 출하실적
│  ├─ 출하실행
│  ├─ 물류기기 실행 분석
│  ├─ 물류 인력
│  └─ 예측 관리
├─ 품질분석
│  ├─ Global 품질 모니터링
│  ├─ 공정품질 모니터링
│  ├─ 공정품질 이상감지
│  ├─ 출하검사 운영
│  ├─ 시장품질 분석
│  ├─ 품질이슈 관리
│  └─ 기준정보
├─ MRM
│  ├─ 인력
│  ├─ 설비
│  ├─ 자재
│  ├─ 방법
│  └─ 시스템
└─ WorkPlace
```

---

## 3. UI/UX 설계 원칙

### 3.1 핵심 UX 원칙

| 원칙 | 설명 |
|---|---|
| 빠른 탐색 | 사용자는 2클릭 이내에 주요 메뉴에 접근할 수 있어야 합니다. |
| 업무 중심 구조 | 메뉴는 기술 구조가 아니라 생산/품질/설비/물류 업무 흐름 기준으로 배치합니다. |
| 높은 정보 밀도 | 제조 현장 사용자는 많은 메뉴를 빠르게 훑어야 하므로 카드형 다단 컬럼 구조를 사용합니다. |
| 명확한 현재 위치 | 선택된 최상위 메뉴는 파란색 강조 탭으로 표시합니다. |
| 검색 우선 | 메뉴명, 화면ID, Quick View, Tag 검색을 상단에 고정 배치합니다. |
| 확장 가능성 | 향후 AI 추천, 이상감지, 업무 알림, KPI 카드 확장을 고려합니다. |

### 3.2 디자인 톤앤매너

| 항목 | 정의 |
|---|---|
| 스타일 | Enterprise Manufacturing Portal, Clean Dashboard, Dense Navigation |
| 분위기 | 전문적, 안정적, 실무적, 신뢰감 |
| 기본 배경 | Light Gray / White |
| 강조 색상 | Deep Navy + Samsung Blue 계열 |
| 폰트 | Noto Sans KR, Pretendard, Arial fallback |
| 카드 스타일 | 얇은 구분선, 넓은 여백, 미세한 그림자 최소화 |
| 아이콘 스타일 | 단순 Line Icon, 메뉴 접기/즐겨찾기/검색 중심 |

---

## 4. 공통 레이아웃 정의

### 4.1 전체 화면 구조

```text
┌──────────────────────────────────────────────────────────────┐
│ Header: Logo / System Name / User / Notification / Search    │
├──────────────────────────────────────────────────────────────┤
│ Global Navigation: 제조설계 | 생산 | 제조품질 | 설비 | 물류 ... │
├──────────────────────────────────────────────────────────────┤
│ Utility Bar: Home / MY / QuickView 메뉴 펼치기 / Breadcrumb   │
├──────────────────────────────────────────────────────────────┤
│ Content Area: Menu Mega Panel or 업무별 Dashboard             │
│ ┌─────────┬─────────┬─────────┬─────────┬─────────┐          │
│ │ Column1 │ Column2 │ Column3 │ Column4 │ Column5 │          │
│ └─────────┴─────────┴─────────┴─────────┴─────────┘          │
└──────────────────────────────────────────────────────────────┘
```

### 4.2 Header 영역

| 요소 | 설명 | 기능 |
|---|---|---|
| Logo | G-MES 4.0 또는 MES Portal | 클릭 시 메인으로 이동 |
| 시스템 배지 | MES HQ | 현재 시스템/법인 구분 |
| 알림 아이콘 | 알림 수 표시 | 미확인 알림 목록 표시 |
| 사용자 메뉴 | 사용자명/권한 | 내 정보, 로그아웃, 권한 보기 |
| 통합 검색 | 메뉴명, 화면ID, Quick View, Tag 검색 | 메뉴 바로가기, 최근 검색 표시 |

### 4.3 Global Navigation 영역

| 상태 | 표현 방식 |
|---|---|
| 기본 | Navy 배경, 흰색 텍스트 |
| Hover | 밝은 Navy 또는 Blue Gray |
| Active | Bright Blue 배경, Bold 텍스트 |
| Disabled | Gray 텍스트, 클릭 불가 |

### 4.4 Utility Bar 영역

| 요소 | 기능 |
|---|---|
| Home Icon | 전체 메인으로 이동 |
| MY | 즐겨찾기 메뉴 목록 표시 |
| QuickView 메뉴 펼치기 | 체크 시 현재 대분류의 전체 메뉴 패널 펼침 |
| Breadcrumb | 현재 위치 표시. 예: 생산 > 공정관리 > 생산이력관리 |

---

## 5. 화면 목록

| 화면 ID | 화면명 | 설명 | 우선순위 |
|---|---|---|---|
| SCR-000 | Portal Main | 전체 메뉴와 KPI 요약을 보여주는 첫 화면 | High |
| SCR-001 | Mega Menu View | 선택된 대분류 메뉴의 다단 컬럼 메뉴 패널 | High |
| SCR-010 | 생산 Dashboard | 생산계획/실적/공정상태 요약 | High |
| SCR-020 | 제조품질 Dashboard | 공정품질/출하품질/품질개선 요약 | High |
| SCR-030 | 설비 Dashboard | 설비가동/보전/Spare Parts 요약 | High |
| SCR-040 | 물류 Dashboard | 이동지시/출하/물류기기/예측 요약 | High |
| SCR-050 | 품질분석 Dashboard | 이상감지/시장품질/품질이슈 요약 | High |
| SCR-060 | MRM Dashboard | 기준정보 관리 현황 요약 | High |
| SCR-070 | Search Result | 통합 검색 결과 화면 | Medium |
| SCR-080 | Favorite / MY Menu | 즐겨찾기 메뉴 관리 화면 | Medium |
| SCR-090 | Detail Placeholder | 각 메뉴 클릭 시 표시되는 공통 상세 화면 템플릿 | High |

---

## 6. 화면별 상세 정의

## 6.1 SCR-000 Portal Main

### 화면 목적

사용자가 MES Portal에 진입했을 때 전체 업무 영역과 주요 운영 상태를 빠르게 파악할 수 있도록 합니다.

### 주요 구성

| 영역 | 구성 요소 |
|---|---|
| 상단 | Header, Global Navigation, Search |
| 중앙 상단 | 오늘의 생산/품질/설비/물류 KPI 카드 |
| 중앙 | 최상위 메뉴 카드 |
| 하단 | 최근 접속 메뉴, 즐겨찾기, 알림/공지 |

### KPI 카드 예시

| 카드명 | 표시 항목 |
|---|---|
| 생산 현황 | 계획대비 실적률, 생산지연 건수, Line Stop 건수 |
| 품질 현황 | 공정불량률, 출하검사 대기, 품질이슈 건수 |
| 설비 현황 | 설비가동률, PM 예정, BM 발생 건수 |
| 물류 현황 | 출하 진행률, 이동지시 미처리, 물류기기 가동률 |

### UX 요구사항

- 사용자는 최상위 메뉴 카드를 클릭하여 해당 대분류 Mega Menu View로 이동할 수 있어야 합니다.
- KPI 카드는 숫자 중심으로 표시하되, 클릭 시 관련 대시보드로 이동합니다.
- 검색창은 항상 상단에 유지합니다.

---

## 6.2 SCR-001 Mega Menu View

### 화면 목적

이미지에서 확인된 MES Portal의 핵심 화면입니다. 선택된 대분류 메뉴에 속한 중분류/하위 메뉴를 다단 컬럼으로 보여줍니다.

### 레이아웃

```text
[Header]
[Global Navigation - Active Menu]
[QuickView 메뉴 펼치기]

Column 1        Column 2        Column 3        Column 4        Column 5
중분류명         중분류명         중분류명         중분류명         중분류명
- 메뉴명         - 메뉴명         - 메뉴명         - 메뉴명         - 메뉴명
  하위메뉴         하위메뉴         하위메뉴         하위메뉴         하위메뉴
```

### 메뉴 카드 구성

| 요소 | 설명 |
|---|---|
| Section Title | 중분류 제목. 예: 공정품질, 출하품질, 생산계획 |
| Divider | 섹션 하단 구분선 |
| Primary Menu | 굵은 글씨 또는 Bullet 표시 |
| Sub Menu | 작은 글씨, 들여쓰기 |
| Quick Icon | 오른쪽 작은 아이콘. 메뉴 바로가기/즐겨찾기/상세 액션 |

### UX 요구사항

- 최상위 메뉴 클릭 시 해당 Mega Menu가 즉시 갱신되어야 합니다.
- 메뉴 항목 Hover 시 배경을 연한 Blue Gray로 표시합니다.
- 하위 메뉴 클릭 시 Detail Placeholder 화면으로 이동합니다.
- QuickView 메뉴 펼치기 체크 시 전체 메뉴가 펼쳐진 상태로 유지됩니다.
- 메뉴가 많을 경우 우측 하단 Floating Scroll Button을 제공합니다.

---

## 6.3 SCR-010 생산 Dashboard

### 화면 목적

생산 영역의 생산계획, 생산준비, 공정관리, 공정분석, 운영정보를 요약합니다.

### 주요 메뉴 그룹

| 그룹 | 주요 메뉴 |
|---|---|
| 자원점검 | Resource Plan Simulator, Resource Plan Master, Plan Control, Problem List |
| 생산계획 | 생산계획 조회, 부품생산계획 |
| 생산준비 | Tact Time 관리, Tact Time 실적분석 |
| 공정관리 | 실적분석, 장치/성능 관리, 유실 관리, Line Stop 현황, 생산이력관리 |
| 공정분석 | LOB 분석, Lead Time 분석, 생산성 저조인지 분석 |
| 운영정보 | 카테고리 기준정보, 생산 제약 관리, 생산 공통 코드 관리 |

### 주요 KPI

| KPI | 설명 |
|---|---|
| 계획대비 생산실적률 | 생산계획 대비 완료율 |
| Line Stop 건수 | 라인 중단 발생 건수 |
| Tact Time 편차 | 표준 대비 실적 T/T 편차 |
| 생산지연 이력 | 계획시간 내 미완료 건수 |
| 미결 PO | 마감되지 않은 PO 건수 |

### 주요 기능

- 생산계획 조회 카드
- 공정별 실적 분석 카드
- Tact Time 실적분석 차트
- Line Stop 현황 테이블
- 생산이력 Tracking 바로가기

---

## 6.4 SCR-020 제조품질 Dashboard

### 화면 목적

공정품질, 출하품질, 품질개선, 제조품질 운영정보를 관리합니다.

### 주요 메뉴 그룹

| 그룹 | 주요 메뉴 |
|---|---|
| 공정품질 | 공정검사, 공정품질 현황, 총공정 불량률, LCM 총불량률, 통계적 공정관리, Foolproof 현황 |
| 출하품질 | 출하검사 실시, Lot 구성/판정, Lot 검사결과 조회, 재작업 의뢰, 출하 중지/해제 관리, IBI 실시 |
| 품질개선 | 라인 Audit, PL 개선과제, 클린룸 운영관리, 불량입력 정합성 관리, 개선활동 관리 |
| 제조품질 운영정보 | 공정품질 운영정보, 출하품질 운영정보 |

### 주요 KPI

| KPI | 설명 |
|---|---|
| 공정불량률 | 공정별 불량 발생률 |
| 출하검사 대기 Lot | 검사 대기 Lot 수 |
| 재작업 의뢰 건수 | 재작업 요청 현황 |
| Warning 발생 건수 | 기준 초과 경고 건수 |
| 품질개선 과제 수 | 진행 중 개선활동 건수 |

### 주요 기능

- 공정불량 현황 차트
- 출하검사 Lot 상태 테이블
- 품질개선 과제 카드
- CTQ 관리 바로가기
- Warning 기준정보 바로가기

---

## 6.5 SCR-030 설비 Dashboard

### 화면 목적

설비 준비, 예방보전, 고장수리, Spare Parts, 가동효율, 설비 종합 모니터링을 제공합니다.

### 주요 메뉴 그룹

| 그룹 | 주요 메뉴 |
|---|---|
| 준비/보전 | SMD Tool, PM 관리, 설비 MFM, BM 관리 |
| Spare Parts | Spare Parts 재고, 운영현황, 사용현황 |
| 효율/이상감지 | 모니터링, 가동효율 분석, 유실 등록/분석 |
| GAMMA+ | 품질 현황, AOI 불량 분석, Mounter 누점 분석, 가동 현황, Mounter 효율 분석 |
| Traceability | 원자재 이력 조회 |
| Monitoring | 설비 PGM Version, Reflow |
| 설비정보 | 설비 기준정보 관리, Global 설비 관리 |

### 주요 KPI

| KPI | 설명 |
|---|---|
| 설비가동률 | 전체 설비 가동률 |
| PM 예정 건수 | 예방보전 예정 설비 수 |
| BM 발생 건수 | 고장수리 발생 건수 |
| Spare Parts 부족 | 안전재고 미달 부품 수 |
| AOI 불량 건수 | AOI 검사 불량 현황 |

---

## 6.6 SCR-040 물류 Dashboard

### 화면 목적

이동지시, 출하계획, 출하실적, 물류기기 실행분석, 물류인력, 반제품 재고 예측을 관리합니다.

### 주요 메뉴 그룹

| 그룹 | 주요 메뉴 |
|---|---|
| 이동지시 | 이동지시 계획, 이동지시처리 현황, 이동지시 입출고 현황, 이동전표/물류표 이력조회 |
| 운반관리 운영정보 | 이동지시 속성 등록, 물류 자동화 관리 대상, 물류기기 상태 정보 |
| 출하계획/실적 | 출하 계획 조회, 출하 계획대비 진행 현황, 출하 실적 조회, 생산 대비 출하실적 조회 |
| EDF 생성/전송 | EDF 데이터 조회, NPC Tracking Data, NPC Asset Tag 데이터 조회 |
| 출하실행 | 완제품 재고현황, Set List 조회, Pallet Tracking, 출하지연 Set Tracking |
| 물류기기 | 물류 자동화 적용 현황, 물류 자동화율 Report, 물류기기 가동률, 이동지시 준수율 |
| 물류 인력 | 물류 인력 관리, 월별 물류인력 현황, 물류도급인력관리 |
| 예측 관리 | 반제품 재고 통합 관리, 반제품 재고 예측 관리 |

### 주요 KPI

| KPI | 설명 |
|---|---|
| 출하 계획대비 진행률 | 계획 대비 출하 완료율 |
| 이동지시 미처리 | 미처리 이동지시 건수 |
| 물류 자동화율 | 자동화 대상 대비 자동 처리율 |
| 물류기기 가동률 | 물류기기 운영 효율 |
| 반제품 재고 위험 | 예측 기준 부족/과잉 재고 |

---

## 6.7 SCR-050 품질분석 Dashboard

### 화면 목적

품질 모니터링, 이상감지, 시장품질 분석, 품질이슈 개선 현황을 제공합니다.

### 주요 메뉴 그룹

| 그룹 | 주요 메뉴 |
|---|---|
| 품질 모니터링 | Global 품질 모니터링, 공정품질 현황 모니터링, 공정품질 비교 모니터링 |
| 이상감지 | 제조공정 계측 이상감지, 공정 산포 분석/이상감지, 계측 유의차 이상감지 |
| 생산 계통 | 모델별 생산 계통도 |
| 출하검사 운영 | 도착검사 등록/판정, 도착검사 결과, 검사제품 매칭검사 |
| 품질 Gate Keeper | 출하 Gate Keeper |
| 시장품질 | 시장품질 현황, 시장불량 유형 상세 분석, 생산/부품별 시장품질 |
| 품질이슈 | 나의 품질이슈, 품질이슈 개선 현황 |
| 기준정보 | 검사항목 Mapping 정보, TSI 기준정보, CTQ Sampling 기준정보 |

### 주요 KPI

| KPI | 설명 |
|---|---|
| 이상감지 발생 건수 | 공정/계측 이상 감지 건수 |
| 시장불량률 | 시장품질 불량률 |
| 품질이슈 Open 건수 | 미해결 품질이슈 |
| CTQ 관리 대상 | 핵심 품질특성 관리 대상 수 |
| Data Quality Index | 품질 데이터 정합성 지수 |

---

## 6.8 SCR-060 MRM Dashboard

### 화면 목적

MES 운영의 기준정보를 관리합니다. MRM은 MES Portal의 마스터 데이터 관리 영역으로, 인력·설비·자재·방법·시스템 정보를 관리합니다.

### 주요 메뉴 그룹

| 그룹 | 주요 메뉴 |
|---|---|
| 인력 | 공통조직, 로컬조직, GHRP I/F 정보, 다능공관리 |
| 설비 | 장비, Jig 정보, 설비부품, 설비관리 |
| 자재 | 자재정보, 자재분류정보, 업체정보, 자재조립, Identity No 관리 |
| 방법 | 작업달력, 공정정보, BOM 정보, 작업표준시간 |
| 시스템 | 시스템 운영, 기준정보 운영, 자원 운영, BCR Port 정보 |

### 주요 KPI

| KPI | 설명 |
|---|---|
| 기준정보 미등록 | 필수 마스터 누락 건수 |
| 기준정보 변경 | 최근 7일 변경 건수 |
| 코드 정합성 오류 | 공통코드/주기코드 오류 수 |
| BOM 미등록 | 제조BOM 미등록 모델 수 |
| 설비 기준정보 오류 | 설비/장비 기준정보 오류 수 |

---

## 6.9 SCR-070 Search Result

### 화면 목적

상단 통합 검색창에서 메뉴명, 화면ID, 태그, 업무 키워드를 검색했을 때 결과를 제공합니다.

### 검색 대상

| 대상 | 예시 |
|---|---|
| 메뉴명 | 공정불량 현황, Tact Time 관리 |
| 화면ID | SCR-010, QMS-001 |
| Tag | 품질, 설비, 출하, 기준정보 |
| 업무 키워드 | 불량, 출하, 이동지시, 재고, BOM |

### 검색 결과 카드

| 항목 | 설명 |
|---|---|
| 메뉴명 | 클릭 가능한 메뉴명 |
| 경로 | 예: 제조품질 > 공정품질 > 공정불량 현황 |
| 설명 | 메뉴의 업무 목적 |
| 즐겨찾기 | MY 메뉴에 추가 |
| 최근 접속 | 최근 사용 여부 표시 |

---

## 6.10 SCR-080 Favorite / MY Menu

### 화면 목적

사용자가 자주 사용하는 메뉴를 개인별로 저장하고 빠르게 접근하도록 합니다.

### 주요 기능

| 기능 | 설명 |
|---|---|
| 즐겨찾기 추가 | 각 메뉴 우측 Quick Icon 클릭 시 추가 |
| 즐겨찾기 삭제 | MY 화면에서 삭제 |
| 순서 변경 | Drag & Drop 방식으로 정렬 |
| 그룹 관리 | 생산, 품질, 설비 등 개인 그룹 생성 |
| 최근 메뉴 | 최근 접속한 메뉴 자동 표시 |

---

## 6.11 SCR-090 Detail Placeholder

### 화면 목적

실제 상세 업무 화면 개발 전, 각 메뉴 클릭 시 공통 상세 템플릿을 제공합니다.

### 화면 구성

```text
[Header / Navigation]
[Breadcrumb]
[Page Title]
[Filter Panel]
[Action Button Group]
[Data Table or Chart Area]
[Detail Drawer / Modal]
```

### 공통 요소

| 요소 | 설명 |
|---|---|
| Page Title | 선택된 메뉴명 표시 |
| Description | 메뉴 목적 간단 설명 |
| Filter Panel | 기간, Plant, Line, Model, 품번 등 검색 조건 |
| Action Button | 조회, 초기화, 엑셀다운로드, 저장, 등록 |
| Data Table | 결과 목록 표시 |
| Chart Area | 분석형 메뉴의 경우 차트 표시 |
| Detail Drawer | 행 클릭 시 상세 정보 표시 |

---

## 7. 공통 컴포넌트 정의

### 7.1 Navigation Tab

| 속성 | 정의 |
|---|---|
| Component Name | GlobalNavTab |
| 기능 | 최상위 메뉴 이동 |
| 상태 | default, hover, active, disabled |
| Active Style | Blue background, white bold text |

### 7.2 Mega Menu Section

| 속성 | 정의 |
|---|---|
| Component Name | MegaMenuSection |
| 기능 | 중분류와 하위 메뉴 목록 표시 |
| 구성 | title, divider, menuItems |
| 표시 방식 | 4~5 column grid |

### 7.3 Menu Item

| 속성 | 정의 |
|---|---|
| Component Name | MenuItem |
| 기능 | 상세 화면 이동 또는 즐겨찾기 추가 |
| 구성 | bullet, label, subLabel, quickActionIcon |
| Hover | background #EEF5FF |

### 7.4 KPI Card

| 속성 | 정의 |
|---|---|
| Component Name | KpiCard |
| 기능 | 핵심 지표 표시 |
| 구성 | title, value, unit, trend, status |
| 상태 색상 | 정상 green, 주의 orange, 위험 red |

### 7.5 Search Bar

| 속성 | 정의 |
|---|---|
| Component Name | GlobalSearchBar |
| 기능 | 메뉴/화면/태그 통합 검색 |
| Placeholder | 메뉴명, 화면ID, Quick View, tag 검색 |
| 결과 표시 | Dropdown 또는 Search Result 화면 |

### 7.6 Floating Scroll Button

| 속성 | 정의 |
|---|---|
| Component Name | FloatingScrollButton |
| 기능 | 화면 상단/하단 이동 |
| 위치 | 우측 하단 |
| 디자인 | 원형 버튼, 회색/남색 계열 |

---

## 8. 데이터 모델 초안

### 8.1 MenuItem

```typescript
interface MenuItem {
  id: string;
  label: string;
  labelEn?: string;
  category: string;
  section: string;
  parentId?: string;
  path: string[];
  description?: string;
  tags?: string[];
  favorite?: boolean;
  screenType: 'dashboard' | 'list' | 'analysis' | 'master' | 'placeholder';
  enabled: boolean;
}
```

### 8.2 KpiItem

```typescript
interface KpiItem {
  id: string;
  title: string;
  value: number | string;
  unit?: string;
  trend?: 'up' | 'down' | 'flat';
  status?: 'normal' | 'warning' | 'danger';
  targetPath?: string;
}
```

### 8.3 UserFavorite

```typescript
interface UserFavorite {
  userId: string;
  menuId: string;
  groupName?: string;
  sortOrder: number;
  createdAt: string;
}
```

---

## 9. 디자인 토큰

### 9.1 Color Token

| Token | 값 | 용도 |
|---|---|---|
| color.navy.900 | #111A3A | Header 배경 |
| color.navy.800 | #18244A | Global Navigation |
| color.blue.600 | #1976D2 | Active Tab, Primary Button |
| color.blue.100 | #EAF3FF | Hover Background |
| color.gray.50 | #F8FAFC | Page Background |
| color.gray.100 | #F1F5F9 | Section Background |
| color.gray.300 | #CBD5E1 | Divider |
| color.gray.700 | #334155 | Body Text |
| color.red.500 | #EF4444 | 위험 상태 |
| color.orange.500 | #F59E0B | 주의 상태 |
| color.green.500 | #22C55E | 정상 상태 |

### 9.2 Typography Token

| Token | 값 | 용도 |
|---|---|---|
| font.family.base | Noto Sans KR, Pretendard, Arial | 기본 폰트 |
| font.size.xs | 12px | 하위 메뉴 |
| font.size.sm | 13px | 일반 메뉴 |
| font.size.md | 14px | 본문 |
| font.size.lg | 18px | 섹션 타이틀 |
| font.size.xl | 24px | 화면 타이틀 |
| font.weight.regular | 400 | 본문 |
| font.weight.medium | 500 | 메뉴 |
| font.weight.bold | 700 | 타이틀 |

### 9.3 Spacing Token

| Token | 값 |
|---|---:|
| spacing.1 | 4px |
| spacing.2 | 8px |
| spacing.3 | 12px |
| spacing.4 | 16px |
| spacing.6 | 24px |
| spacing.8 | 32px |
| spacing.10 | 40px |

---

## 10. 반응형 기준

| 해상도 | 레이아웃 |
|---|---|
| 1920px 이상 | 5 Column Mega Menu |
| 1440px 이상 | 4 Column Mega Menu |
| 1024px 이상 | 3 Column Mega Menu |
| 768px 이상 | 2 Column Mega Menu |
| 767px 이하 | Mobile Drawer Menu |

### 모바일/태블릿 고려사항

- 최상위 메뉴는 Horizontal Scroll Tab으로 표시합니다.
- Mega Menu는 Accordion 구조로 변경합니다.
- KPI 카드는 1~2열 카드 구조로 재배치합니다.
- 상세 화면의 테이블은 가로 스크롤을 허용합니다.

---

## 11. 사용자 시나리오

### 11.1 생산관리자가 생산지연 원인을 확인하는 흐름

```text
Portal Main
→ 생산 탭 클릭
→ 공정관리 섹션 확인
→ 실적분석 또는 Line Stop 현황 클릭
→ 기간/라인/모델 필터 적용
→ 생산지연 이력 확인
```

### 11.2 품질 담당자가 공정불량 현황을 확인하는 흐름

```text
Portal Main
→ 제조품질 탭 클릭
→ 공정품질 섹션 확인
→ 공정품질 현황 > 공정불량 현황 클릭
→ 라인별/모델별 불량 현황 조회
→ 불량 항목 분석 상세 확인
```

### 11.3 설비 담당자가 PM 대상을 확인하는 흐름

```text
Portal Main
→ 설비 탭 클릭
→ 준비/보전 섹션 확인
→ 예방 보전 > PM 관리 클릭
→ 설비별 PM 예정 목록 확인
```

### 11.4 물류 담당자가 출하 진행률을 확인하는 흐름

```text
Portal Main
→ 물류 탭 클릭
→ 출하실적 섹션 확인
→ 출하 계획대비 진행 현황 클릭
→ 출하 지연 모델 확인
```

### 11.5 기준정보 담당자가 BOM 누락을 확인하는 흐름

```text
Portal Main
→ MRM 탭 클릭
→ 방법 섹션 확인
→ BOM 정보 > 제조BOM 클릭
→ 모델별 BOM 등록 여부 확인
```

---

## 12. AX/AI 확장 고려사항

본 프로토타입은 단순 메뉴 포털을 넘어, 향후 AX 기능을 자연스럽게 얹을 수 있어야 합니다.

### 12.1 AI 추천 영역

Portal Main 또는 각 Dashboard 상단에 다음 영역을 추가할 수 있도록 설계합니다.

| 기능 | 설명 |
|---|---|
| 오늘의 위험 알림 | 생산지연, 품질이상, 설비고장, 출하지연 위험 자동 요약 |
| AI 추천 메뉴 | 사용자 역할/최근 업무 기반 추천 메뉴 표시 |
| 이상감지 요약 | 공정품질, 설비효율, 물류지연 이상 패턴 요약 |
| 자동 리포트 | 일일 생산/품질/물류 요약 생성 |

### 12.2 우선 AX 적용 후보

| 우선순위 | 업무 영역 | 적용 아이디어 |
|---:|---|---|
| 1 | 공정품질 이상감지 | 불량률 급등, 계측 산포 이상 자동 탐지 |
| 2 | Tact Time 실적분석 | 병목공정 탐지, 표준시간 편차 분석 |
| 3 | 설비 가동효율 분석 | 설비 이상징후, PM 우선순위 추천 |
| 4 | 출하 계획대비 진행 현황 | 출하지연 위험 예측 |
| 5 | MRM 기준정보 모니터링 | 마스터 데이터 누락/불일치 자동 검출 |

---

## 13. 권한/역할 기준

| 역할 | 접근 가능 메뉴 | 주요 기능 |
|---|---|---|
| Admin | 전체 | 메뉴/권한/기준정보 관리 |
| 생산관리자 | 생산, 물류 일부, 품질분석 일부 | 생산계획, 실적, 공정관리 조회 |
| 품질관리자 | 제조품질, 품질분석 | 불량, 검사, 품질이슈 관리 |
| 설비관리자 | 설비, MRM 설비 | PM/BM, Spare Parts, 설비정보 관리 |
| 물류관리자 | 물류 | 이동지시, 출하, 물류기기, 인력 관리 |
| 기준정보관리자 | MRM | 인력/설비/자재/방법/시스템 기준정보 관리 |
| Viewer | 제한된 조회 메뉴 | 조회 전용 |

---

## 14. 개발 구현 가이드

### 14.1 권장 Front-end 구조

```text
src/
├─ app/
│  ├─ layout.tsx
│  ├─ page.tsx
│  └─ menu/[category]/page.tsx
├─ components/
│  ├─ Header.tsx
│  ├─ GlobalNavigation.tsx
│  ├─ MegaMenu.tsx
│  ├─ MegaMenuSection.tsx
│  ├─ MenuItem.tsx
│  ├─ KpiCard.tsx
│  ├─ SearchBar.tsx
│  └─ DetailPlaceholder.tsx
├─ data/
│  ├─ menu-data.ts
│  ├─ kpi-sample-data.ts
│  └─ role-policy.ts
├─ styles/
│  └─ tokens.css
└─ types/
   └─ mes.ts
```

### 14.2 초기 개발 범위

1차 프로토타입에서는 다음을 우선 구현합니다.

| 순번 | 구현 항목 | 설명 |
|---:|---|---|
| 1 | Header / Global Navigation | G-MES 4.0 스타일 상단 메뉴 |
| 2 | Mega Menu View | 이미지 기반 다단 메뉴 구조 |
| 3 | Menu Data JSON | 대분류/중분류/하위 메뉴 데이터화 |
| 4 | 통합 검색 | 메뉴명/태그 검색 |
| 5 | MY 즐겨찾기 | LocalStorage 기반 즐겨찾기 |
| 6 | Detail Placeholder | 메뉴 클릭 시 공통 상세 화면 표시 |
| 7 | Dashboard KPI | 샘플 데이터 기반 KPI 카드 |

### 14.3 기술 스택 예시

| 영역 | 권장 기술 |
|---|---|
| Frontend | Next.js 또는 React + Vite |
| Styling | Tailwind CSS |
| State | Zustand 또는 React Context |
| Chart | Recharts 또는 ECharts |
| Table | TanStack Table |
| Mock API | JSON file 또는 MSW |
| Auth Prototype | Role mock data |

---

## 15. Claude Cowork 작업 지침

Claude Cowork는 다음 기준을 반드시 지켜 개발합니다.

### 15.1 핵심 지침

1. 제공된 이미지의 G-MES 4.0 메뉴 구조를 최대한 충실히 반영합니다.
2. 모든 UI 텍스트는 기본적으로 한글을 사용합니다.
3. 메뉴 데이터는 하드코딩하지 말고 `menu-data.ts` 또는 JSON 구조로 분리합니다.
4. 최상위 메뉴 클릭 시 해당 대분류의 Mega Menu가 즉시 변경되어야 합니다.
5. 상세 업무 화면은 실제 데이터가 없더라도 공통 Placeholder 템플릿으로 연결합니다.
6. 검색, 즐겨찾기, 최근 메뉴 기능은 프로토타입 수준으로 동작해야 합니다.
7. UI는 제조 현장 시스템답게 정보 밀도는 높게 유지하되, 가독성을 해치지 않아야 합니다.
8. 임의로 메뉴명을 바꾸지 말고, 불확실한 메뉴명은 `확인필요` 주석을 남깁니다.
9. AX/AI 확장을 위한 `AI Insight Panel` 컴포넌트를 확장 가능 구조로 준비합니다.

### 15.2 확인이 필요한 사항

다음 항목은 개발 전 사용자에게 확인해야 합니다.

| 확인 항목 | 확인 질문 |
|---|---|
| 로고/브랜드 | G-MES 4.0 명칭을 그대로 사용할지, 별도 프로젝트명으로 변경할지 확인 필요 |
| 제조설계 메뉴 | 이미지에 세부 화면이 없어 1차 구현 범위 포함 여부 확인 필요 |
| WorkPlace 메뉴 | 세부 메뉴가 없어 Placeholder 처리 여부 확인 필요 |
| 실제 데이터 연동 | 샘플 데이터 기반인지, API 연동까지 필요한지 확인 필요 |
| 권한 체계 | 역할별 접근 권한을 실제로 구현할지 확인 필요 |
| 디자인 모드 | Light Mode만 구현할지, Dark Mode도 포함할지 확인 필요 |

---

## 16. 수용 기준 Acceptance Criteria

| 구분 | 기준 |
|---|---|
| 메뉴 구조 | 생산, 제조품질, 설비, 물류, 품질분석, MRM 메뉴가 화면에 표시되어야 합니다. |
| 네비게이션 | 최상위 메뉴 클릭 시 Active 상태가 변경되고 해당 메뉴 패널이 표시되어야 합니다. |
| 검색 | 메뉴명 일부 입력 시 관련 메뉴가 검색되어야 합니다. |
| 즐겨찾기 | 메뉴별 즐겨찾기 추가/삭제가 가능해야 합니다. |
| 상세 이동 | 하위 메뉴 클릭 시 공통 상세 화면으로 이동해야 합니다. |
| 반응형 | 1440px 이상에서 4 Column 이상, 768px 이하에서 Accordion 형태로 표시되어야 합니다. |
| 디자인 | Navy Header, Blue Active Tab, White/Light Gray 배경을 유지해야 합니다. |
| 데이터 분리 | 메뉴 데이터는 컴포넌트와 분리된 데이터 파일에서 관리되어야 합니다. |
| 확장성 | KPI, AI Insight, 권한 기능을 추가할 수 있는 구조여야 합니다. |

---

## 17. 최종 화면 컨셉 요약

MES Portal은 제조 현장의 복잡한 업무 흐름을 한 장의 지도처럼 보여주는 시스템입니다.  
사용자는 상단에서 업무 영역을 선택하고, 중앙의 다단 메뉴 패널에서 원하는 기능을 빠르게 찾아 들어갑니다.  
MRM은 기준정보의 뿌리이고, 생산은 실행의 줄기이며, 품질/설비/물류는 현장의 혈류입니다. 품질분석은 그 모든 흐름을 다시 읽어내는 눈입니다.

이 프로토타입의 핵심은 단순히 메뉴를 복제하는 것이 아닙니다.  
실제 MES가 가진 업무 구조를 이해 가능한 화면 언어로 바꾸고, 향후 AX/AI 분석 기능을 얹을 수 있는 제조 운영 포털의 골격을 만드는 것입니다.

---

## 18. 버전 관리

| 버전 | 일자 | 내용 |
|---|---|---|
| v1.0 | 2026-06-08 | 이미지 기반 MES Portal 화면정의서 최초 작성 |
