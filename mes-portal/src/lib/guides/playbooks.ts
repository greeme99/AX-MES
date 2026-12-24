import { getAllMenuItems } from '../../data/menu-data'
export type GuideStep = { screen: string; instruction: string; expected: string }
export type Playbook = { id: string; title: string; role: string; situation: string; steps: GuideStep[]; decision: string; limits: string }
export const PLAYBOOKS: Playbook[] = [
 {id:'MES-P01',title:'긴급 수주 납기 위험 확인',role:'생산관리 · 영업지원',situation:'고객 납기가 지났지만 작업지시는 아직 진행 중이다. 계획 대비 진척을 확인한다.',
 steps:[
 {screen:'scm-ord-001',instruction:'ERP-2026-001 검색 후 상세를 연다.',expected:'계획 500 EA, 완료 320 EA, 진행률 64%, 납기 초과 표시'},
 {screen:'mes-wo-001',instruction:'연결 작업지시 WO-2026-001을 조회한다.',expected:'진행중 WO, 4개 연결 공정'},
 {screen:'design-003',instruction:'PA-1000의 공정 경로를 확인한다.',expected:'부품 실장 → 리플로우 → AOI 검사 → 기능 검사'}],
 decision:'잔여 180 EA와 납기 위험을 확인해 생산관리와 영업이 우선순위 및 변경 납기를 협의한다.',limits:'실제 납기 변경과 ERP 동기화는 데모에서 불가.'},
 {id:'MES-P02',title:'공정 불량 발생 및 LOT 추적',role:'품질 · 생산기술',situation:'전자제어모듈의 공정검사에 불합격이 발견되었다. 동일 작업지시와 NCR 및 이력을 확인한다.',
 steps:[
 {screen:'mfgq-001',instruction:'WO-2026-001과 불합격 필터를 선택한다.',expected:'검사 80 EA 중 합격 72 EA, 불합격 8 EA'},
 {screen:'mfgq-ncr-001',instruction:'NCR-001 상세를 확인한다.',expected:'공정 불량 8 EA, 재작업 진행 상태'},
 {screen:'eqp-040',instruction:'LOT-DEMO-001 또는 WO-2026-001로 검색하고 결과를 연다.',expected:'공정 4개 및 해당 불합격 검사 기록'}],
 decision:'품질 담당자가 부적합품 격리·원인 검토·재작업 검증을 판단한다. LOT 추적 화면만으로 출하 중지나 해제가 실행되었다고 판단하지 않는다.',limits:'자재→완제품 전체 계보, 격리/출하 차단, 실적 등록은 연동 UAT 필요.'},
 {id:'MES-P03',title:'자재 부족과 키팅 준비 상태',role:'자재관리 · 생산계획',situation:'작업 예정 수량에 비해 커패시터 가용 수량이 부족하다.',
 steps:[
 {screen:'mes-mat-001',instruction:'WO-2026-001의 자재투입과 키팅 현황을 확인한다.',expected:'2개 샘플 자재 중 1개 키팅 완료, 건수 기준 50%'},
 {screen:'log-060',instruction:'재고 탭에서 부족 품목만 표시한다.',expected:'MT-2001, 보유 5,000 EA, 할당 10,000 EA, 가용 -5,000 EA'},
 {screen:'log-010',instruction:'MV-003 이동지시의 상태를 확인한다.',expected:'입고 지시 10,000 EA, 이동 중'}],
 decision:'실물 입고 완료와 할당 해소를 확인한 뒤 생산계획을 확정한다. 입고 지시는 현재 가용재고와 구분한다.',limits:'데모 자재투입은 교육용 현황이며 실제 BOM 소요량 산출 또는 입고처리 결과가 아님.'},
 {id:'MES-P04',title:'리플로우 설비 다운 대응',role:'설비보전 · 생산반장',situation:'리플로우 오븐이 정지하여 조치 우선순위를 판단해야 한다.',
 steps:[
 {screen:'mes-mc-001',instruction:'MCH-C01 설비 상태를 확인한다.',expected:'DOWN, 점검 중'},
 {screen:'mes-alarm-001',instruction:'위험도 CRITICAL만 조회한다.',expected:'MCH-C01 설비 다운 알람'},
 {screen:'eqp-002',instruction:'PM-001 정비 요청을 확인한다.',expected:'리플로우 오븐 온도 제어 불량, 진행중'}],
 decision:'정지 원인과 안전 확인, 보전 담당자 조치, 복구 승인 후 생산 재개를 별도 기록한다.',limits:'데모에서 알람 확인 처리 및 설비 상태 변경은 불가.'},
 {id:'MES-P05',title:'부분 출하 잔량 점검',role:'물류 · 출하관리',situation:'출하 예정 수량 중 일부만 출고되어 잔량 확인이 필요하다.',
 steps:[{screen:'log-030',instruction:'출하계획 목록에서 SH-003을 조회한다.',expected:'계획 100 EA, 출하 60 EA, 진행률 60%'},
 {screen:'log-040',instruction:'출하실적에서 SH-003과 모델별 집계를 비교한다.',expected:'미출하 40 EA, PA-3000 출하율 60%'}],
 decision:'잔량 40 EA의 준비 상태와 고객 납기를 확인한 뒤 후속 출하를 조정한다.',limits:'출하 확정·ERP 전송·LOT 출하 차단은 실제 연동 UAT 필요.'},
]
export function guideMenu(screen: string) { return getAllMenuItems().find(x=>x.id===screen) }
