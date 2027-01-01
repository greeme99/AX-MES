// AX-MES 사용자 가이드 데이터 (STD-UI-10): E2E 시나리오 · Playbook · 사용설명서.
// 2027-01-01 개발 환경 실제 화면에서 따라 해 확인한 내용만 적는다. 확인하지 않은 것은 '미확인'으로 둔다.
import type { PbBook } from '@/components/PlaybookBoard'
import { PLAYBOOKS, guideMenu } from '@/lib/guides/playbooks'

export type ScreenRef = { label: string; href: string }

/** 메뉴 ID → 실제 화면 링크 */
export const screen = (id: string): ScreenRef => {
  const m = guideMenu(id)
  return { label: m?.label ?? id, href: m?.path ?? '/' }
}

export type E2eScenario = {
  id: string
  division: string
  title: string
  path: ScreenRef[]
  steps: string[]
  expected: string
  actual: string
  status: '통과' | '수정됨' | '미확인'
}

export const E2E_SCENARIOS: E2eScenario[] = [
  {
    id: 'E2E-01',
    division: '생산실행',
    title: '작업지시 생성 → 지시 → 착수 → 실적 → 공정 완료',
    path: [screen('mes-wo-001'), screen('mes-op-wc-001'), screen('mes-op-001')],
    steps: [
      '작업지시 관리에서 품목 PRD-E2E-001, 수량 10으로 작업지시를 만든다.',
      '목록에서 지시, 진행중 순서로 상태를 바꾼다.',
      '작업자 관리에서 작업자의 임시 배지 PIN을 발급한다.',
      '공정실적 입력에서 WO 번호를 조회하고 1공정을 착수한다.',
      '실적입력에서 배지 사번과 PIN을 넣고(첫 사용은 개인 PIN으로 변경) 양품 9, 불량 1을 보고한 뒤 공정을 완료한다.',
      '미완료 공정이 남은 상태로 작업지시를 완료해 본다.',
    ],
    expected: 'Routing의 4개 공정이 생성되고 실적이 저장된다. 미완료 공정이 있으면 완료를 막고 사유를 알린다.',
    actual: 'WO-20270101-0001 4개 공정 생성, 양품 9·불량 1 저장. 완료 시도는 "미완료 공정이 3개 있습니다" 안내. 수정: 작업지시 조회 500(미적용 DB 마이그레이션), 완료 거부 사유가 화면에 안 보이던 문제, 배지 PIN이 틀리면 로그아웃되던 문제.',
    status: '수정됨',
  },
  {
    id: 'E2E-02',
    division: '제조품질',
    title: '공정검사 → NCR 등록 → 종결',
    path: [screen('mfgq-001'), screen('mfgq-ncr-001')],
    steps: [
      '공정검사에서 작업지시를 고르고 검사 등록을 누른다.',
      '공정 #10, 검사수량 10, 합격수량 8과 비고를 넣고 판정 등록한다.',
      'NCR / 부적합 관리에서 같은 작업지시로 불량 2, 처리 방향 재작업인 NCR을 등록한다.',
      '종결을 눌러 최종 처리 방향과 메모를 남기고 확정한다.',
    ],
    expected: '불합격 수량과 합격률이 계산되어 저장되고, NCR이 개설에서 종결로 바뀐다.',
    actual: '합격률 80%, 조건부합격 저장. NCR-20270101-0001 등록 후 종결.',
    status: '통과',
  },
  {
    id: 'E2E-03',
    division: '자재·추적',
    title: '자재투입 → LOT 계보 추적',
    path: [screen('mes-mat-001'), screen('eqp-040')],
    steps: [
      '자재투입 관리에서 작업지시를 고르고 자재 CMP-E2E-001, 수량 20, 자재 LOT를 등록한다.',
      'LOT 계보 추적에서 WO 번호 또는 LOT를 검색해 선택한다.',
      '투입 자재, NCR 이력, 공정별 작업자·실적·검사를 확인한다.',
    ],
    expected: '투입 자재 LOT와 작업자가 계보에 함께 보인다.',
    actual: '수정 후 자재 1건과 보고 작업자, NCR, 검사 이력 표시. 수정: 계보에 투입 자재와 배지 보고 작업자가 빠지던 문제.',
    status: '수정됨',
  },
  {
    id: 'E2E-04',
    division: '설비·보전',
    title: '설비 비가동 → 알람 → PM → 복귀',
    path: [screen('mes-mc-001'), screen('mes-alarm-001'), screen('mes-pm-001')],
    steps: [
      '설비 현황판에서 MC-SMT-01을 비가동으로 바꾸고 사유를 적는다.',
      '알람 & 예외 현황에서 설비 다운 알람을 확인한다.',
      '유지보수 관리에서 PM을 등록하고 작업 시작, 완료 처리(조치 내용·다운타임)를 한다.',
      '설비 현황판에서 설비를 대기로 되돌린다.',
    ],
    expected: '현황판이 실제 상태를 보여 주고, 위험 알람과 PM 다운타임이 남는다.',
    actual: '위험 알람 생성, PM-20270101-7404 완료(다운타임 15분), 설비 대기 복귀. 수정: 현황판이 모든 설비를 대기로 표시하던 문제.',
    status: '수정됨',
  },
  {
    id: 'E2E-05',
    division: '기준정보',
    title: 'BOM · 공정 기준정보 조회',
    path: [screen('design-002'), screen('design-003')],
    steps: [
      'BOM 설계에서 PRD-E2E-001 v2를 선택해 구성 자재와 소요량을 확인한다.',
      '공정 기준정보에서 같은 품목의 Routing을 선택해 공정 순서와 작업장, 검사 공정을 확인한다.',
    ],
    expected: '작업지시에 생성되는 공정과 Routing이 같다.',
    actual: 'BOM 구성 2개, Routing 4공정(SMT→ASSY→TEST→PACK) 확인. 조회만 시험했다.',
    status: '통과',
  },
  {
    id: 'E2E-06',
    division: '수주·계획',
    title: 'ERP 수주 수신',
    path: [screen('scm-ord-001')],
    steps: ['수주 현황을 연다.', 'ERP에서 등록한 수주가 보이는지 확인한다.'],
    expected: 'ERP 수주가 MES에 표시된다.',
    actual: '수주 0건. ERP 연계 설정이 없어 수신을 확인하지 못했다.',
    status: '미확인',
  },
]

type Step = { text: string; note?: string }
const verified = (
  id: string,
  question: string,
  path: ScreenRef[],
  prep: { label: string; value: string }[],
  steps: Step[],
  check: string,
  meaning: string,
  decision: string,
  tips: string[],
) => ({
  id,
  question,
  path,
  prep,
  steps,
  check,
  more: [
    { label: '의미', value: meaning },
    { label: '의사결정', value: decision },
    { label: '현장 착안점', value: tips },
  ],
})

const VERIFIED_BOOK: PbBook = {
  id: 'mes-verified',
  code: 'Playbook-01',
  title: '현장에서 바로 따라 하는 3가지',
  summary: '실제 화면에서 확인한 생산·품질·설비 대응 순서입니다.',
  audience: '생산반장, 품질 담당자, 설비보전 담당자',
  chapters: [
    {
      id: 'make',
      title: '1. 급한 수주분을 만들 때',
      intro: '작업지시를 만들어 실적이 남는 데까지 갑니다.',
      cases: [
        verified(
          'MES-V01',
          '급한 주문이 들어왔는데, 작업지시를 만들어 첫 공정 실적까지 남기려면?',
          [screen('mes-wo-001'), screen('mes-op-wc-001'), screen('mes-op-001')],
          [
            { label: '테스트 데이터', value: '품목 PRD-E2E-001(Routing 있음), 작업자 EMP-E2E-001' },
            { label: '시작 상태', value: '품목에 활성 Routing이 있고 작업자가 등록되어 있다.' },
          ],
          [
            { text: '작업지시 생성에서 품목, 수량, 계획 기간, LOT를 넣는다.', note: '목록에 계획 상태로 보인다.' },
            { text: '지시, 진행중 순서로 상태를 바꾼다.', note: '확인 창에서 한 번 더 누른다.' },
            { text: '작업자가 처음이면 작업자 관리에서 임시 배지 PIN을 발급한다.' },
            { text: '공정실적 입력에서 WO 번호를 스캔하고 1공정 진행중을 누른다.', note: 'Routing의 공정 카드가 순서대로 보인다.' },
            { text: '실적입력에서 배지·PIN, 양품·불량 수량을 넣어 보고한다.', note: '카드의 양품·불량이 바뀐다.' },
          ],
          '1공정 카드의 양품·불량이 보고한 수량과 같고, LOT 계보에 작업자가 보인다.',
          '작업지시 상태와 공정 실적은 따로 관리됩니다. 지시만으로는 실적이 남지 않습니다.',
          '남은 공정이 있으면 작업지시를 완료할 수 없습니다. 모든 공정을 완료한 뒤 작업지시를 완료합니다.',
          ['배지 PIN은 본인만 알아야 합니다. 5회 틀리면 15분 잠깁니다.', '새 작업지시는 우선순위 순서로 정렬되어 목록 아래쪽에 있을 수 있습니다.'],
        ),
      ],
    },
    {
      id: 'quality',
      title: '2. 공정 불량이 나왔을 때',
      intro: '검사 기록과 NCR을 남기고 영향 범위를 확인합니다.',
      cases: [
        verified(
          'MES-V02',
          '검사에서 불량이 나왔다. 어떤 자재와 작업이 걸려 있는지 어떻게 확인하나?',
          [screen('mfgq-001'), screen('mfgq-ncr-001'), screen('eqp-040')],
          [
            { label: '테스트 데이터', value: '진행 중 작업지시, 자재투입 기록 1건' },
            { label: '시작 상태', value: '검사할 작업지시가 진행중이다.' },
          ],
          [
            { text: '공정검사에서 작업지시를 고르고 검사 등록으로 검사수량·합격수량을 남긴다.', note: '합격률과 판정이 자동 계산된다.' },
            { text: 'NCR 등록에서 작업지시, 불량 유형, 처리 방향, 수량, 설명을 넣는다.', note: '상태가 개설이 된다.' },
            { text: 'LOT 계보 추적에서 WO 번호로 검색해 선택한다.', note: '투입 자재, NCR, 공정별 작업자가 보인다.' },
            { text: '조치가 끝나면 NCR을 종결하고 메모를 남긴다.', note: '상태가 종결이 된다.' },
          ],
          '계보 한 화면에서 자재 LOT, 작업자, 검사, NCR이 함께 보인다.',
          '불량 한 건을 자재와 작업까지 거슬러 올라가야 같은 LOT의 다른 생산분을 찾을 수 있습니다.',
          '재작업·폐기·특채 중 무엇으로 할지는 품질 담당자가 절차에 따라 정합니다.',
          ['자재투입에서 LOT를 빠뜨리면 계보에 "LOT 미등록"으로 남습니다.', '자재투입은 재고를 차감하지 않습니다. 입출고는 따로 처리합니다.'],
        ),
      ],
    },
    {
      id: 'equip',
      title: '3. 설비가 멈췄을 때',
      intro: '상태를 남기고 보전 작업을 거쳐 복귀시킵니다.',
      cases: [
        verified(
          'MES-V03',
          '설비가 멈췄다. 알람을 확인하고 수리 기록을 남긴 뒤 복귀시키려면?',
          [screen('mes-mc-001'), screen('mes-alarm-001'), screen('mes-pm-001')],
          [
            { label: '테스트 데이터', value: '설비 MC-SMT-01' },
            { label: '시작 상태', value: '설비에 진행 중인 공정이 없다.' },
          ],
          [
            { text: '설비 현황판에서 상태 변경 → 비가동, 사유를 적는다.', note: '카드가 비가동이 된다.' },
            { text: '알람 & 예외 현황에서 설비 다운 알람을 확인한다.', note: '위험 알람 1건이 늘어난다.' },
            { text: 'PM 등록에서 설비, 유형, 우선순위, 제목, 증상을 넣는다.', note: '요청됨 상태가 된다.' },
            { text: '작업 시작 후 완료 처리에 조치 내용과 다운타임을 넣는다.', note: '평균 다운타임에 반영된다.' },
            { text: '설비 현황판에서 대기 또는 가동중으로 되돌린다.' },
          ],
          '설비가 대기(또는 가동중)이고, PM이 완료이며 다운타임이 남아 있다.',
          '설비 상태와 PM 요청은 서로 자동으로 바뀌지 않습니다. 둘 다 처리해야 합니다.',
          '반복 고장이면 예방 PM 주기를 조정할지 검토합니다.',
          ['PM을 완료해도 설비 상태는 그대로이므로 현황판에서 따로 복귀시킵니다.'],
        ),
      ],
    },
  ],
}

const REFERENCE_CHAPTERS = [
  { id: 'make', title: '1. 생산과 품질', intro: '수주에서 생산완료 대사까지, 불합격에서 재작업까지 따라 갑니다.', ids: ['MES-P01', 'MES-P02'] },
  { id: 'stock', title: '2. 자재와 설비', intro: '자재 이동·재공 확인과 설비 DOWN·PM 복귀를 확인합니다.', ids: ['MES-P03', 'MES-P04'] },
  { id: 'master', title: '3. 기준정보와 계획', intro: '제조설계 변경, 계획 예외, 예측 초안을 검토합니다.', ids: ['MES-P05', 'MES-P06', 'MES-P08'] },
  { id: 'control', title: '4. 알람과 권한 통제', intro: '알람 확인과 ACK 권한을 확인합니다.', ids: ['MES-P07'] },
  { id: 'synthetic', title: '5. 합성 양산 흐름 점검', intro: '합성 데이터로 양산 흐름을 끝까지 점검합니다.', ids: ['MES-P09', 'MES-P10'] },
]

const toCase = (p: (typeof PLAYBOOKS)[number]) => ({
  id: p.id,
  question: p.title,
  path: [...new Set(p.steps.map(s => s.screen))].map(screen),
  prep: [{ label: '역할', value: p.role }, { label: '상황', value: p.situation }, { label: '선행 조건', value: p.preconditions }],
  steps: p.steps.map(s => ({ text: `[${screen(s.screen).label}] ${s.instruction}`, note: s.expected })),
  check: p.completion,
  more: [
    { label: '예외 발생 시', value: p.exception },
    { label: '현장 대응', value: p.decision },
    { label: '합성 E2E 근거', value: p.evidence },
    { label: '운영 확인 필요', value: `${p.demoNote} ${p.limits}` },
  ],
})

const REFERENCE_BOOK: PbBook = {
  id: 'mes-field',
  code: 'Playbook-02',
  title: '업무별 참고 사례',
  summary: '역할·선행조건 → 실제 메뉴 → 예외 대응 → 완료 기준 순서의 기존 사례입니다. 이번 화면 검증 대상은 아닙니다.',
  audience: '생산·품질·자재·설비 담당자와 교대 책임자',
  chapters: [
    ...REFERENCE_CHAPTERS.map(c => ({ ...c, cases: PLAYBOOKS.filter(p => c.ids.includes(p.id)).map(toCase) })),
    { id: 'etc', title: '기타 사례', intro: '', cases: PLAYBOOKS.filter(p => !REFERENCE_CHAPTERS.some(c => c.ids.includes(p.id))).map(toCase) },
  ].filter(c => c.cases.length),
}

export const PLAYBOOK_BOOKS: PbBook[] = [VERIFIED_BOOK, REFERENCE_BOOK]

export type ManualTopic = {
  id: string
  title: string
  purpose: string
  path: ScreenRef[]
  steps: string[]
  terms: { term: string; meaning: string }[]
  knowledge: string[]
}

export const MANUAL_TOPICS: ManualTopic[] = [
  {
    id: 'man-wo', title: '작업지시 관리', purpose: '무엇을 얼마나 언제 만들지 지시하고 상태를 관리한다.', path: [screen('mes-wo-001')],
    steps: ['상태 탭(전체·계획·지시·진행중·보류·완료·취소)으로 거른다.', '작업지시 생성에서 품목, 계획수량, 우선순위, 계획 기간, LOT를 넣는다. LOT를 비우면 자동 생성된다.', '행의 버튼으로 다음 상태를 선택하고 확인한다.'],
    terms: [{ term: '계획 → 지시 → 진행중 → 완료', meaning: '작업지시의 기본 상태 순서. 보류·취소가 따로 있다.' }, { term: '우선순위', meaning: '1이 가장 높다.' }],
    knowledge: ['활성 Routing이 있는 품목은 공정이 자동으로 만들어진다.', '미완료 공정이 있으면 완료할 수 없고 화면에 사유가 표시된다.'],
  },
  {
    id: 'man-op', title: '공정실적 입력', purpose: '현장에서 공정을 착수·완료하고 양품·불량을 보고한다.', path: [screen('mes-op-001')],
    steps: ['WO 번호를 스캔하고 Enter를 누르거나 목록에서 고른다.', '공정 카드의 진행중으로 착수한다.', '실적입력에서 배지 사번·PIN, 양품·불량 수량, 불량 원인을 넣어 보고한다.', '끝나면 완료를 누른다.'],
    terms: [{ term: '배지 PIN', meaning: '실적 보고자를 확인하는 개인 번호.' }, { term: '공정 코드 확인', meaning: '스캔한 공정이 이 작업지시의 공정인지 대조한다. 실적은 바뀌지 않는다.' }],
    knowledge: ['임시 PIN을 받은 작업자는 첫 사용 때 개인 PIN으로 바꿔야 한다.', 'PIN을 5회 틀리면 15분 잠긴다.'],
  },
  {
    id: 'man-operator', title: '작업자 관리', purpose: '작업자와 보유 스킬을 관리하고 배지 PIN을 발급한다.', path: [screen('mes-op-wc-001')],
    steps: ['사번·이름·부서로 검색해 행을 선택한다.', '오른쪽 상세에서 임시 배지 PIN(숫자 6~12자리)을 발급한다.'],
    terms: [{ term: '임시 PIN', meaning: '첫 사용 때 바꾸는 발급용 PIN.' }],
    knowledge: ['PIN을 잊으면 같은 자리에서 다시 발급한다.'],
  },
  {
    id: 'man-inspect', title: '공정검사', purpose: '공정별 검사 결과와 판정을 남긴다.', path: [screen('mfgq-001')],
    steps: ['작업지시를 고르면 검사 등록 버튼이 켜진다.', '검사 공정, 검사 유형, 검사수량, 합격수량을 넣는다.', '판정을 확인(필요하면 수정)하고 판정 등록한다.'],
    terms: [{ term: '조건부합격', meaning: '일부 불합격이 있으나 조건을 붙여 통과시키는 판정.' }],
    knowledge: ['수량을 넣으면 불합격 수와 합격률이 계산된다.'],
  },
  {
    id: 'man-ncr', title: 'NCR / 부적합 관리', purpose: '부적합을 기록하고 처리 방향을 정해 종결한다.', path: [screen('mfgq-ncr-001')],
    steps: ['NCR 등록에서 작업지시, 발생 공정(선택), 불량 유형, 처리 방향, 수량, 설명을 넣는다.', '조치 후 종결에서 최종 처리 방향과 메모를 남긴다.'],
    terms: [{ term: 'NCR', meaning: '부적합 보고서.' }, { term: '처리 방향', meaning: '재작업·폐기·특채 사용·반품.' }],
    knowledge: ['보고자는 로그인 계정으로 자동 기록된다.'],
  },
  {
    id: 'man-material', title: '자재투입 관리', purpose: '작업지시에 투입한 자재와 LOT를 남긴다.', path: [screen('mes-mat-001')],
    steps: ['작업지시를 고르고 자재 추가를 누른다.', '자재 품목, 계획량, 실투입량, 자재 LOT를 넣고 등록한다.'],
    terms: [{ term: 'Full-kitting', meaning: '계획한 자재가 모두 투입된 비율.' }],
    knowledge: ['투입 기록은 재고를 차감하지 않는다.'],
  },
  {
    id: 'man-trace', title: 'LOT 계보 추적', purpose: 'LOT 하나의 자재, 공정, 작업자, 검사, 부적합을 한 화면에서 본다.', path: [screen('eqp-040')],
    steps: ['LOT 번호나 WO 번호로 검색해 결과를 선택한다.', '위에서부터 기본 정보, NCR 이력, 투입 자재, 공정 계보를 확인한다.'],
    terms: [{ term: '계보', meaning: '무엇으로 누가 어떤 순서로 만들었는지의 기록.' }],
    knowledge: ['작업자는 작업 시간 기록이 없으면 실적을 보고한 배지의 주인으로 표시한다.'],
  },
  {
    id: 'man-machine', title: '설비 현황판', purpose: '설비의 현재 상태를 보고 바꾼다.', path: [screen('mes-mc-001')],
    steps: ['설비 카드의 상태 변경을 누른다.', '바꿀 상태와 사유를 넣고 확인한다.'],
    terms: [{ term: '가동중·대기·비가동·PM·셋업', meaning: '설비 상태. 허용된 전환만 선택할 수 있다.' }],
    knowledge: ['비가동으로 바꾸면 위험 알람이 생긴다.'],
  },
  {
    id: 'man-alarm', title: '알람 & 예외 현황', purpose: '설비·작업지시·품질·KPI 경보를 확인한다.', path: [screen('mes-alarm-001')],
    steps: ['위험·경고·정보와 분류로 거른다.', '확인을 눌러 ACK 처리한다. 권한이 필요하다.'],
    terms: [{ term: 'ACK', meaning: '경보를 확인했다는 처리.' }],
    knowledge: ['목록은 10초마다 새로 고친다.'],
  },
  {
    id: 'man-pm', title: '유지보수 관리 (PM)', purpose: '설비 보전 요청부터 완료까지 기록한다.', path: [screen('mes-pm-001')],
    steps: ['PM 등록에서 설비, 유형, 우선순위, 제목, 증상을 넣는다.', '작업 시작을 누른다.', '완료 처리에 조치 내용, 다운타임(분), 사용 부품을 넣고 확정한다.'],
    terms: [{ term: '사후 수리·예방 PM·정기 점검·예지 보전', meaning: '보전 유형.' }],
    knowledge: ['PM 완료는 설비 상태를 바꾸지 않는다.'],
  },
  {
    id: 'man-master', title: 'BOM 설계 · 공정 기준정보', purpose: '품목의 구성 자재와 공정 순서를 확인한다.', path: [screen('design-002'), screen('design-003')],
    steps: ['목록에서 품목을 선택한다.', 'BOM은 소요량·스크랩율, Routing은 공정 순서·작업장·검사 여부를 본다.'],
    terms: [{ term: 'BOM', meaning: '제품을 만드는 자재 구성.' }, { term: 'Routing', meaning: '공정 순서.' }],
    knowledge: ['작업지시의 공정은 활성 Routing에서 만들어진다.'],
  },
]
