'use client'
// AX-MES 사용자 가이드 전체 화면.
import { GuideScreen } from '@/components/GuideScreen'
import { playbookApi } from '@/lib/api-client'
import { E2E_SCENARIOS, MANUAL_TOPICS, PLAYBOOK_BOOKS } from '@/lib/guides/guide'

const scenarios = E2E_SCENARIOS.map(s => ({ ...s, links: s.path }))
const manual = MANUAL_TOPICS.map(t => ({ ...t, links: t.path }))

export default function GuidePage() {
  return <GuideScreen brand="AX-MES" badge="MES HQ" mainName="ax-mes-main" scenarios={scenarios} books={PLAYBOOK_BOOKS}
    manual={manual} store={playbookApi} note="실측 결과는 2027-01-01 개발 환경 기준이며 운영 환경 검증은 별도입니다." />
}
