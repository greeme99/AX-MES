# 벤치마킹 Batch 개발계획 대비 진척률

기준: 첫 파일럿 `P01 / SMT 1라인 / 커넥터 모델 A`, 공유 터치 PC와 키보드형 스캐너. 범위가 확정된 항목은 Batch 1–8의 8개다. Batch 8은 로컬 코드·계약 검증까지 진행했고 합성 PostgreSQL/Chromium E2E 및 CI는 아직 통과로 계산하지 않는다. MES 전체 메뉴·운영 전환율의 분모가 아니다.

| Batch | 확정 항목 | 구현 | 합성 E2E 근거 | 운영 실데이터·장치 검증 |
| --- | --- | --- | --- | --- |
| 1 | POP WO 정확 스캔 | 완료 | [검증](BENCHMARK_BATCH1_POP_SCAN_E2E.md) | 미검증 |
| 2 | 자재투입 WO 정확 스캔 | 완료 | [검증](BENCHMARK_BATCH2_MATERIAL_WO_SCAN_E2E.md) | 미검증 |
| 3 | WO 내 공정 코드 대조 | 완료 | [검증](BENCHMARK_BATCH3_OPERATION_CODE_E2E.md) | 미검증 |
| 4 | 현재 자재 LOT 역조회 | 완료 | [검증](BENCHMARK_BATCH4_MATERIAL_LOT_TRACE_E2E.md) | 미검증 |
| 5 | 현재 유효 BOM 참고 대조 | 완료 | [검증](BENCHMARK_BATCH5_BOM_REFERENCE_E2E.md) | 미검증 |
| 6 | POP 설비 상태 기록 증거 | 완료 | [검증](BENCHMARK_BATCH6_MACHINE_STATE_E2E.md) | 미검증 |
| 7 | 검사 WO 정확 스캔 | 완료 | [합성 E2E](BENCHMARK_BATCH7_QUALITY_WO_SCAN_E2E.md) · [Portal CI 30/30](https://github.com/greeme99/AX-MES/actions/runs/52271855164) | 미검증 |
| 8 | 검사 공정 코드 스캔·대조 | 구현 | [검증 시나리오](BENCHMARK_BATCH8_QUALITY_OPERATION_CODE_E2E.md), 로컬 실행 결과 대기 | 미검증 |

**계산 기준:** 구현률 = 코드·화면이 있는 항목 수 ÷ 8. 합성 E2E 통과율 = 해당 항목의 PR CI가 성공한 수 ÷ 8. 현재 로컬 구현 **8/8**, 합성 E2E 확인 **7/8**이다. Batch 8은 로컬 TypeScript 검사와 데모 계약 19/19만 통과했으며 합성 DB/Chromium 결과를 기다린다. Batch 1–7의 과거 PR 상태 문구는 당시 기록이고 현재 main 상태는 별도로 확인한다.

**전체 MES 개발계획 진척률: 산정 보류.** 기존 164개 메뉴는 경로·별칭·실제 기능·운영 연계가 서로 다른 지표이고, 이후 Batch의 확정 항목·수용 기준과 운영 데이터 접근 범위가 정해지지 않았다. 따라서 이 표를 제품 전체 완료율로 사용하지 않는다. 실제 스캐너, PLC 상태, BOM 버전 스냅샷, 불변 자재 LOT genealogy, QMS 판정 및 ERP/WMS 출하 연결은 각각 별도 계약과 현장 검증이 필요하다.
