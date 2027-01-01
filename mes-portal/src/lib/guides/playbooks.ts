import { getAllMenuItems } from '../../data/menu-data'

export type GuideStep = {
  screen: string
  instruction: string
  expected: string
}
export type Playbook = {
  id: string
  title: string
  role: string
  situation: string
  preconditions: string
  steps: GuideStep[]
  exception: string
  decision: string
  completion: string
  evidence: string
  demoNote: string
  limits: string
}

const demoNote = '데모는 합성 예시 조회 전용입니다. 실제 ERP/MES 데이터 저장, 완료 처리, 승인, ACK는 수행하지 않습니다.'

export const PLAYBOOKS: Playbook[] = [
  {
    id: 'MES-P01',
    title: 'ERP 수주에서 생산완료 대사까지',
    role: '생산관리 · 최종공정 담당 · ERP 대사 검토자',
    situation: 'ERP 수주와 MES 작업지시가 연결된 생산이 끝나 최종 실적을 ERP 수신 내역과 대사한다.',
    preconditions: 'ERP 오더·품목·UOM이 존재하고 활성 routing이 확인되어야 한다. MES 완료 이벤트 송신과 ERP 전용 수신 키는 별도 승인된 합성/운영 설정이어야 한다.',
    steps: [
      {screen:'scm-ord-001',instruction:'ERP orderNo, 품목/UOM, 수량과 납기 정보를 확인한다.',expected:'같은 ERP 오더와 단위의 생산 대상임을 확인한다.'},
      {screen:'mes-wo-001',instruction:'연결된 작업지시와 최종 공정의 routing 코드/순서를 대조한다.',expected:'오더가 동일하고 작업지시 수량 한도 및 활성 routing이 일치한다.'},
      {screen:'mes-op-001',instruction:'최종 공정의 양품·불량 실적과 완료 이벤트 ID를 확인한다.',expected:'최종 공정 증거가 포함된 완료 이벤트가 내구성 outbox에 남는다.'}
    ],
    exception: '동일 이벤트 재전송, 폐쇄 오더, 오더/품목/UOM/routing 불일치, 수량 초과 또는 부분실적은 자동 매핑·승인하지 않고 대사 보류와 근거를 확인한다.',
    decision: 'ERP /integrations 화면에서 동일 이벤트 ID의 수신·멱등 처리와 대사 후보를 검토한다. ERP 검토 승인은 재고나 회계 전표를 반영하지 않는다.',
    completion: 'MES outbox와 ERP inbox의 이벤트 증거가 연결되고 검토자·상태·사유가 남는다. ERP 재고와 금융 전표가 변하지 않았음을 확인한다.',
    evidence: '합성 E2E: docs/P9_ERP_운영데이터_안전연계_E2E.md, docs/P11_ERP_다중작업지시_공정증거_E2E.md, docs/P33_누적릴리스후보_ERP_MES_E2E.md; api/test/mes-integration.test.cjs',
    demoNote,
    limits: '실 ERP 오더·키·UOM·업무일과 대사/회계 정책은 운영 승인 및 UAT 대상이다.'
  },
  {
    id: 'MES-P02',
    title: '불합격 검사에서 NCR 재작업 추적',
    role: '품질담당 · 생산기술 · 재작업 작업지시 담당',
    situation: '공정검사에서 불합격 수량이 발견되어 해당 작업지시·LOT·NCR 및 재작업 작업지시를 추적한다.',
    preconditions: '검사 가능한 작업지시/공정과 LOT가 확인되어야 한다. 품질 담당자는 검사/NCR 권한을 가져야 한다.',
    steps: [
      {screen:'mfgq-001',instruction:'작업지시·공정을 선택하고 검사 합격/불합격 수량을 확인한다.',expected:'검사수량은 합격과 불합격의 합이며 작업지시 한도를 넘지 않는다.'},
      {screen:'mfgq-ncr-001',instruction:'같은 작업지시와 발생 공정의 NCR 상태·처분을 검토한다.',expected:'NCR 원문과 불합격 근거가 연결되어 보인다.'},
      {screen:'mfgq-013',instruction:'승인된 REWORK 처분의 NCR에 재작업 작업지시를 연결한다.',expected:'원 작업지시와 다른 유효 작업지시만 연결되고 이력이 남는다.'},
      {screen:'eqp-040',instruction:'LOT 또는 작업지시로 관련 공정·검사 이력을 다시 확인한다.',expected:'검사와 NCR이 같은 생산 흐름을 가리킨다.'}
    ],
    exception: '종결 NCR, 원 작업지시 자기 참조, 중복 연결, 수량 초과 또는 충돌하는 재작업 연결은 거절하고 상태를 재확인한다.',
    decision: '격리·재작업·재검사 방식은 승인된 현장 품질 절차에 따라 담당자가 결정한다.',
    completion: '재작업 작업지시 참조와 검토 이력이 확인되고 NCR 원문은 보존된다.',
    evidence: '합성 API/Chromium: mes-portal/e2e/live-p22-ncr-rework-flow.cjs (synthetic PostgreSQL/API/Chromium); docs/P4_품질_NCR_LOT_현장_E2E.md',
    demoNote,
    limits: 'NCR 연결만으로 LOT 격리, 출하 HOLD, 폐기 또는 재작업 완료가 실행되지 않는다. 출하 HOLD 정책은 별도 승인 대상이다.'
  },
  {
    id: 'MES-P03',
    title: '자재 이동과 반제품 재고 확인',
    role: '자재관리 · 창고담당 · 생산계획',
    situation: '작업 투입 준비와 이동 지시를 확인하고 반제품 재고 표시를 원장 근거와 대조한다.',
    preconditions: '품목/UOM, 창고 위치, LOT 관리 여부와 조회 기간을 확인한다. 원장 담당 시스템을 먼저 확인한다.',
    steps: [
      {screen:'mes-mat-001',instruction:'작업지시의 자재투입 기록과 키팅 상태를 조회한다.',expected:'투입 기록과 실재고 차감은 별개임을 확인한다.'},
      {screen:'log-010',instruction:'이동지시의 출발/도착 위치, 품목/UOM과 처리 상태를 확인한다.',expected:'계획·진행·완료 상태를 구분해 본다.'},
      {screen:'log-060',instruction:'같은 품목과 기간의 재고/WIP를 조회한다.',expected:'품목별 단위와 원장 기준 수량을 대조한다.'},
      {screen:'log-090',instruction:'반제품 재고 통합 표시의 품목·LOT·위치와 출처를 확인한다.',expected:'집계 화면을 원장 대체나 실물 입고 증거로 해석하지 않는다.'}
    ],
    exception: 'UOM/위치/LOT가 다르거나 수량이 맞지 않으면 이동·투입을 중복 입력하지 말고 재고 원장 책임자에게 확인한다.',
    decision: '창고 담당자가 실제 이동 전후의 원장과 실물을 대조한 뒤 업무 절차에 따라 처리한다.',
    completion: '동일 품목/UOM/LOT/위치 기준으로 계획 상태와 원장 근거가 기록된다.',
    evidence: '합성 E2E: docs/P2_재고물류_E2E.md, mes-portal/e2e/live-p20-inventory-mrm-flow.cjs; P20 조회 계약은 ERP/WMS 원장 반영을 뜻하지 않는다.',
    demoNote,
    limits: '자재투입 자동 차감, 반제품 입고, ERP/WMS 재고 SoR와 출하 처리는 이 화면에서 확정하지 않는다.'
  },
  {
    id: 'MES-P04',
    title: '설비 DOWN과 PM 조치 후 복귀 확인',
    role: '설비보전 · 생산반장 · 설비 기준정보 담당',
    situation: '설비 정지 알림을 확인하고 PM 조치 및 복귀 근거를 순서대로 검토한다.',
    preconditions: '설비 코드와 작업장이 활성 상태이며 alert와 정비요청의 설비 식별자가 일치해야 한다.',
    steps: [
      {screen:'eqp-050',instruction:'설비 코드·작업장·활성 상태를 확인한다.',expected:'비활성 작업장 설비를 생산에 사용하지 않는다.'},
      {screen:'mes-alarm-001',instruction:'설비 코드와 실제 관측된 이벤트/알람 시각을 확인한다.',expected:'저장된 alert와 machine event를 구분한다.'},
      {screen:'eqp-002',instruction:'정비요청 상태, 담당자, 시작·완료 근거를 확인한다.',expected:'요청→진행→완료 상태와 이력이 연결된다.'},
      {screen:'prod-031',instruction:'저장된 설비 이벤트를 조회하고 복귀 확인 근거를 대조한다.',expected:'실측 이벤트만 표시하며 누락 성능값을 추정하지 않는다.'}
    ],
    exception: '다른 설비 코드의 알람/PM, 닫힌 요청 재개, 중복 상태 전이 또는 근거 없는 복귀는 보류하고 담당자 확인을 남긴다.',
    decision: '보전 담당자가 안전 확인과 수리를 완료하고 생산반장이 승인된 절차에 따라 생산 재개를 결정한다.',
    completion: '정비 완료와 현재 상태/이벤트가 기록으로 확인된다. UI 조회만으로 PLC 복귀를 주장하지 않는다.',
    evidence: '합성 PostgreSQL/HTTP/Chromium: docs/P14_설비문서AI대시보드_E2E.md, mes-portal/e2e/live-p23-equipment-flow.cjs',
    demoNote,
    limits: 'PLC 연동, 자동 설비 DOWN 감지, 안전/생산 재개 승인은 운영 장치·현업 절차로 별도 UAT가 필요하다.'
  },
  {
    id: 'MES-P05',
    title: '제조설계와 기준정보 변경 확인',
    role: '제조기술 · BOM/공정 관리자 · 품질검토자',
    situation: '생산 대상 품목의 제품·BOM·라우팅·작업표준을 대조해 작업지시가 맞는 기준을 사용하도록 확인한다.',
    preconditions: '품목 코드와 타입, 유효한 BOM 구성품/UOM, 라우팅 공정 및 편집 권한을 확인한다.',
    steps: [
      {screen:'design-001',instruction:'품목 코드·유형·활성 상태를 확인한다.',expected:'원자재·부품·반제품 유형이 실제 값과 일치한다.'},
      {screen:'design-002',instruction:'BOM 구성품, 수량과 단위를 확인한다.',expected:'서로 다른 UOM 수량을 근거 없이 합산하지 않는다.'},
      {screen:'design-003',instruction:'공정 코드와 순서가 연결된 작업지시 routing과 일치하는지 확인한다.',expected:'최종 공정 코드/순서 증거를 식별할 수 있다.'},
      {screen:'design-004',instruction:'작업표준을 확인하고 변경 권한을 검토한다.',expected:'기준 문서와 실제 적용 여부를 분리한다.'}
    ],
    exception: '중복 코드, 잘못된 품목 유형, BOM 단위 혼합, 비관리자 변경 시도 또는 routing 불일치는 저장/진행 전에 차단한다.',
    decision: '제조기술 담당자는 기준정보 변경의 영향과 검토자를 확인한 뒤 승인된 절차로 적용한다.',
    completion: '작업지시가 참조한 품목/BOM/공정 경로와 변경 권한이 확인된다.',
    evidence: '합성 DB/브라우저 E2E: docs/P13_통합E2E_제조설계_MRM_검증.md; 관련 품목·BOM·공정 기준 흐름 확인.',
    demoNote,
    limits: '운영 ERP master 동기화, 공장별 유효일 정책과 현업 변경 승인은 별도 확인 대상이다.'
  },
  {
    id: 'MES-P06',
    title: '계획 예외와 변경 초안 검토',
    role: '생산계획자 · 자원 기준정보 담당 · 계획 승인자',
    situation: '수주/작업지시 계획과 작업달력·자원 기준이 맞지 않아 조정 근거를 기록한다.',
    preconditions: '기준 revision, 작업일/시간대, 자원 연결과 영향을 받는 수주/작업지시를 식별한다.',
    steps: [
      {screen:'mrm-030',instruction:'작업일·시간구간·유효기간 및 연결 자원을 확인한다.',expected:'등록된 calendar/resource 근거만 사용한다.'},
      {screen:'prod-002',instruction:'사용 가능한 자원 기준정보를 조회한다.',expected:'계획시간과 OEE 분모를 임의로 만들지 않는다.'},
      {screen:'prod-003',instruction:'계획 예외와 변경 초안의 소유자·이유·revision을 검토한다.',expected:'초안 상태와 감사 이력이 보인다.'},
      {screen:'prod-004',instruction:'문제목록에서 예외 원인과 조치 상태를 연결한다.',expected:'수주/납기 변경이나 WO 확정은 실행하지 않는다.'}
    ],
    exception: 'stale revision, 중복 예외, calendar 누락/겹침, 닫힌 오더 및 자원/공정 불일치는 재검토 대상으로 보류한다.',
    decision: '계획 승인자는 원인과 조정 영향을 현업 기준으로 검토한다. 초안 적용은 별도 승인 절차를 따른다.',
    completion: '문제·근거·담당·조치 초안과 revision history가 남고 기존 생산계획/작업지시는 그대로다.',
    evidence: '합성 API/DB/Chromium: docs/P29_planning_baseline_coverage.md, docs/P30_plan_exception_control_coverage.md; tests mes-portal/e2e/live-p29-planning-baselines-flow.cjs 및 live-p30-plan-exception-control-flow.cjs.',
    demoNote,
    limits: '자동 최적화, 계획 확정, WO 변경, 납기 변경, capacity default 및 OEE 분모는 현업 정책 승인 전 적용하지 않는다.'
  },
  {
    id: 'MES-P07',
    title: '알람 확인과 ACK 권한 통제',
    role: '알람 담당자 · IAM 권한 관리자 · 교대 책임자',
    situation: '지속되는 alert를 확인하고 현재 계정의 ACK 권한이 있는 경우에만 사용자·시각을 기록한다.',
    preconditions: '현재 DB에서 활성 계정/역할을 재검증한다. alarm:ack 권한은 IAM 승인이 있어야 하며 기본 role에는 자동 부여하지 않는다.',
    steps: [
      {screen:'mes-alarm-001',instruction:'미확인 alert, 원인 대상과 마지막 기록 시각을 확인한다.',expected:'재기동 이후에도 같은 alert 식별자와 이력이 유지된다.'},
      {screen:'sys-role-001',instruction:'IAM 담당자가 별도 승인된 alarm:ack 권한의 부여 범위를 확인한다.',expected:'조회 role과 ACK role을 구분하고 변경자를 남긴다.'},
      {screen:'mes-alarm-001',instruction:'권한이 있는 활성 사용자로 ACK 결과와 이력을 확인한다.',expected:'계정/역할 회수 또는 비활성화 후에는 stale token도 403으로 거절된다.'}
    ],
    exception: '권한 누락·회수, 비활성 사용자, 동시 ACK 경합 또는 DB 오류면 성공으로 표시하지 않고 현재 상태를 다시 읽는다.',
    decision: '교대 책임자는 원인 조치와 현장 복구를 확인한다. 알람 ACK 자체는 설비 복귀·생산 재개 승인이 아니다.',
    completion: 'authorized user와 ACK 시각이 영속 기록되고 미확인 수가 갱신된다.',
    evidence: '합성 PostgreSQL/HTTP/Chromium: docs/P32_alarm_durability.md, mes-portal/e2e/live-p32-alarm-durability-flow.cjs; role-revoke 403 검증 포함.',
    demoNote,
    limits: '운영 role에 alarm:ack을 부여하지 않았다. IAM 역할 분리와 현업 대응 절차 승인 전 production ACK 권한을 활성화하지 않는다.'
  },
  {
    id: 'MES-P08',
    title: '예측 초안과 실제 수주 데이터 분리',
    role: '수요계획자 · 영업지원 · 수요예측 검토자',
    situation: '예측 수치를 볼 때 actual orders와 model snapshot을 구분하고 근거 없는 정확도 점수 표시를 막는다.',
    preconditions: '수요 기간·품목·단위와 실제 주문 source가 확인되어야 한다. 정확도 계산에는 승인된 시점별 snapshot과 공통 actual reconciliation key가 필요하다.',
    steps: [
      {screen:'scm-fc-001',instruction:'현재 예측 화면에서 data source와 deterministic demo label을 확인한다.',expected:'실제 주문과 고정 demo fixture를 혼합하지 않는다.'},
      {screen:'scm-fc-002',instruction:'모델별 snapshot draft와 revision/status를 조회한다.',expected:'수동 초안은 model 실행이나 ERP 동기화 완료가 아니다.'},
      {screen:'scm-ord-001',instruction:'같은 기간의 실제 ERP 수주 source 여부와 품목/UOM을 따로 확인한다.',expected:'실제 source가 없으면 actual/KPI는 미연계로 표시한다.'}
    ],
    exception: 'snapshot 부족, 기간/품목/UOM 불일치, 중복 actual key 또는 분모 0이면 MAPE·등급·bias를 숨기고 검토 보류한다.',
    decision: '수요예측 담당자는 모델 초안과 실제 주문 source를 분리해 검토한다. forecast accuracy 정책은 승인된 대사키 도입 전 사용하지 않는다.',
    completion: '초안 revision과 source 상태가 구분되고 actual source가 없을 때 정확도 지표를 만들지 않는다.',
    evidence: '합성 API/DB/Chromium: docs/P31_demand_forecast_data_integrity.md, mes-portal/e2e/live-p31-demand-forecast-flow.cjs.',
    demoNote,
    limits: '실 ERP 주문 연계·모델 생성·예측 정확도 산식과 공통 대사키는 아직 미확정이다.'
  },
  {
    id: 'MES-P09',
    title: '합성 디바이스 양산 흐름 점검',
    role: '자재담당 · 조립 작업자 · 품질담당',
    situation: '합성 디바이스 작업지시의 기판·하우징 BOM, 조립 실적, 기능 검사와 부적합 원 공정을 확인한다.',
    preconditions: 'SYN-DEVICE 품목·BOM SYN-1·routing과 별도 합성 WO가 필요하다. 실제 그린텍 승인 품목·공정이 아니다.',
    steps: [
      {screen:'mes-mat-001',instruction:'디바이스 WO를 정확히 선택하고 합성 기판 LOT와 실투입 수량을 기록한다.',expected:'다른 제품 WO의 자재와 섞이지 않고 WO·품목·LOT·수량이 일치한다.'},
      {screen:'mes-op-001',instruction:'기판 조립 공정에서 개인 배지·PIN을 확인한 뒤 부분 실적을 보고한다.',expected:'양품·불량 수량과 작업자 증거가 해당 공정에 남는다.'},
      {screen:'mfgq-001',instruction:'같은 WO·공정에 검사 수량과 합격·불합격 수량을 입력한다.',expected:'검사 수량 보존과 수량 초과 차단을 확인한다.'},
      {screen:'mfgq-ncr-001',instruction:'불량 수량의 NCR을 원래 WO·공정에 연결한다.',expected:'부적합 수량·공정·원 WO를 다시 조회할 수 있다.'}
    ],
    exception: '미존재 WO 스캔, 잘못된 수량, 배지·PIN 오류 또는 LOT 불일치 시 저장을 멈추고 입력·원천을 다시 확인한다.',
    decision: '품질 처분과 재작업은 승인된 운영 절차가 확인된 뒤 진행한다. 이 합성 검증은 출하 허가가 아니다.',
    completion: '합성 환경에서 자재·실적·검사·NCR의 WO/공정 연결을 확인한다. 실제 양산 완료는 별도 판정이다.',
    evidence: '로컬 합성 PostgreSQL/Nest/Next/Chromium: docs/GREENTEK_SYNTHETIC_PLAYBOOK.md; mes-portal/e2e/greentek-synthetic-flow.cjs (10/10 전체 시나리오).',
    demoNote,
    limits: '실제 BOM·기능검사 기준, WMS 게이트 UI, QMS 처분, Box/Pallet 포장 계보와 ERP 출하는 미검증이다.'
  },
  {
    id: 'MES-P10',
    title: '합성 액상 카트리지 양산 흐름 점검',
    role: '자재담당 · 카트리지 작업자 · 품질담당',
    situation: '합성 카트리지 작업지시의 용기·액상 BOM, 조립 실적, 누설 검사와 부적합 원 공정을 확인한다.',
    preconditions: 'SYN-CART 품목·BOM SYN-1·routing과 별도 합성 WO가 필요하다. 실제 충전량·누설 판정 기준이 아니다.',
    steps: [
      {screen:'mes-mat-001',instruction:'카트리지 WO를 정확히 선택하고 합성 용기 LOT와 실투입 수량을 기록한다.',expected:'디바이스 WO·품목과 섞이지 않고 입력 수량이 보존된다.'},
      {screen:'mes-op-001',instruction:'카트리지 조립 공정에서 개인 배지·PIN을 확인한 뒤 부분 실적을 보고한다.',expected:'실적과 작업자 증거가 카트리지 공정에만 연결된다.'},
      {screen:'mfgq-001',instruction:'같은 WO·공정에 합격·불합격 수량을 분리해 검사 기록을 남긴다.',expected:'합격 수량 초과 입력이 네트워크 저장 전에 차단된다.'},
      {screen:'mfgq-ncr-001',instruction:'불량 수량의 NCR을 원래 카트리지 WO·공정에 연결한다.',expected:'디바이스 NCR과 구분된 원천 WO·공정이 남는다.'}
    ],
    exception: 'WO·LOT·수량 불일치, 액상 원천 미확인, 검사 기준 부재 시 운영 판정이나 포장 진행으로 간주하지 않는다.',
    decision: '실제 충전·누설·라벨 기준은 품질 승인 자료로 확정한 뒤 현장 UAT를 실시한다.',
    completion: '합성 환경에서 자재·실적·검사·NCR의 카트리지 연결을 확인한다. 실제 충전 적합성은 판정하지 않는다.',
    evidence: '로컬 합성 PostgreSQL/Nest/Next/Chromium: docs/GREENTEK_SYNTHETIC_PLAYBOOK.md; mes-portal/e2e/greentek-synthetic-flow.cjs (10/10 전체 시나리오).',
    demoNote,
    limits: '실제 액상 LOT·충전량·누설 기준, WMS/QMS 운영 계약, Box/Pallet 계보와 출하는 미검증이다.'
  }
]

export function guideMenu(screen: string) {
  return getAllMenuItems().find(item => item.id === screen)
}
