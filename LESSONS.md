# LESSONS — AX-MES
<!-- 반복 실수 방지용 교훈 기록 (MES_개발명세서_v2 §12.1) -->

## 2026-07-07 | Phase A (재고/WIP + 알람 영속화 + 감사로그)

- **샌드박스에서 prisma generate 불가** — binaries.prisma.sh 네트워크 차단(403). 신규 모델 추가 시 backend tsc 오류는 로컬 `npx prisma db push && npx prisma generate` 후 해소되는 것이 정상. 오류가 신규 모델 참조에만 국한되는지 `grep -v`로 반드시 분리 검증할 것.
- **nullable 컬럼이 포함된 compound unique는 upsert 불가** — Prisma에서 null은 unique where 매칭 안 됨. `findFirst + create/update` 패턴 사용 (Operation과 동일한 기존 주의사항의 일반화).
- **기존 파일 수정 전 .bak 백업은 수정 '직전'에** — alarm.controller.ts는 수정 후 백업을 소급 생성했음. 순서 준수.
- **샌드박스 마운트에서 rm 불가** (Operation not permitted) — 불필요 파일은 만들지 않는 것이 최선. 백업 여부는 수정 확정 후 결정.
- **메뉴 재활용 우선** — 신규 화면이라도 menu-data에 유사 항목(log-060)이 있으면 라벨 변경+ScreenRouter 등록만으로 3점 세트 완성. MenuCategory 신설(3곳 동시 수정)은 최후 수단.
- **프로젝트 폴더 수작업 이관 시 `.next` 캐시 동반 복사 → ChunkLoadError** — 구 경로 기준 청크 참조가 남아 layout 청크 타임아웃 발생. 이관 후 첫 기동 전 `rm -rf mes-portal/.next` 필수. run_server.command에 자동 정리 단계 반영 (2026-07-07). 브라우저 측 캐시도 Cmd+Shift+R로 갱신.
- **샌드박스는 마운트 폴더 파일 삭제 불가** — 캐시 정리 등 삭제 작업은 로컬 스크립트에 위임할 것.
- **KPI 전부 0 = 에러가 아니라 날짜 불일치일 수 있음** — kpi.service는 오늘 기준(gte today) 집계인데 seed-sample CSV는 6월 스냅샷 → 시드에 날짜 시프트(ANCHOR 2026-06-22 → 오늘) 적용으로 해결. 시프트 끄기: `SEED_DATE_SHIFT=0` (2026-07-07).
- **스키마 변경 후 로컬 nest --watch는 자동 회복 불가** — prisma generate 전까지 TS 오류로 구버전 코드가 계속 서빙됨 (API는 살아있어 착각 유발). 스키마 변경 시 반드시 run_server.command 재실행.
