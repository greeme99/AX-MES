# P13 최신 통합 main E2E · 제조설계/MRM 보완

## 테스트 계약
- 과거 portal CI가 P8 backend SHA `ad31d4d1`를 고정하여 P9~P12 이후의 실제 backend를 검증하지 못하는 문제. 같은 PR checkout의 `api/`를 직접 빌드·구동하도록 수정하고 `api/**` 변경 때도 portal 통합 CI 수행. 9번째 live suite design 포함.
- 전체 탐색 164개 route에서 실제 화면 상태(screen ID 및 implemented/placeholder) 검증. 이전 구현된 45개 화면이 Silent placeholder로 퇴행하면 CI 실패. **119개는 미구현 안내, 기능 E2E 성공으로 산정하지 않는다.** 향후 구현 시 해당 route를 실제 E2E/현장 시나리오에 추가.
- 실제 PostgreSQL·Nest·Next 브라우저: 기존 43개 업무 시나리오 + 제조설계/MRM 7개.

## 현장 재현 및 조치
| 케이스 | 재현된 문제 | 보완 |
|---|---|---|
| 반제품/MRP 품목 조회 | UI SEMI/MATERIAL/TOOL enum과 Prisma SEMI_PRODUCT/RAW_MATERIAL/COMPONENT 불일치 | 실제 enum 일치, 데모 품목에도 동일 계약 |
| 부품 등록 | 입력 때 React 내부 컴포넌트 재정의로 첫 글자만 입력 | 안정적인 Field 및 직접 input, 실제 DB 부품 등록 확인 |
| 반제품 작업지시 | WO 생성 목록에서 반제품 누락 | 활성 PRODUCT/SEMI_PRODUCT/COMPONENT 선택 가능 |
| BOM | 서로 다른 EA/g 등의 수량을 총량으로 합산 | 단위별 합계, 동일 단위 안에서만 합산 |
| 작업장·작업자·품목 | Viewer/데모에서 비허용 수정·삭제 버튼 노출 | API 기본 관리자 변경 권한 정책과 UI 일치, 미권한/데모 mutation 비활성 |
| Routing·작업표준 | 기존 연결의 실 API 데이터 표기 확인 | 단계별 공정 코드, 표준시간·작업표준 표시 실제 브라우저 재검증 |

격리 테스트 DB에서만 작업. 실제 ERP/운영 MES 데이터·재고·전표/배포/병합 미변경. 실제 운영 공개 smoke: root HTTP200 / 참조 정적 JS/CSS 15/15 응답. 운영 화면 상호작용, 실제 ERP 서버 연결 및 전표, 119개 미구현 기능은 별도 과제.

## 검증 결과
- 전체 메뉴 탐색 164/164: 구현 화면 45/45, 미구현 안내 119/119, 브라우저/네트워크 오류 0건. 화면 상태는 실제 사용자 표시 영역(main의 visible screen)에서 판별.
- 데모 현장 플레이북 7/7: MES-P01~P05, Guide navigation, Fold layout.
- 실제 격리 PostgreSQL+Nest+Next: 기존 8개 suite 43/43, 제조설계/MRM 7/7, 총 50/50. 실모드 설정 오류 fail-closed 2개 조건에서 providers 및 root HTTP 503 확인.
- Portal demo/auth contract 16/16, demo 및 live production build 통과.
- ERP JWT canonical 보완은 별도 AX-ERP PR #7에 포함되어 있으며, synthetic ERP/MES HTTP 연계 8/8, DB upgrade 2/2, HTTP role 4/4, ERP browser 7/7, ERP pytest 197/197 통과. 운영 연동 및 운영 데이터 검증은 별개다.
