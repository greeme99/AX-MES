<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 지금까지 조사한 내용중 MES 관련 내용만 누락없이 종합적으로 정리해줘

지금까지 조사한 MES 내용을 기준으로, **실무 구현 관점에서 빠짐없이** 한 번에 정리하면 아래와 같습니다. 핵심은 MES를 “생산현황 조회 시스템”이 아니라 **ERP 계획을 현장 실행으로 번역하고, 실적·품질·설비·추적성을 실시간으로 폐루프 관리하는 실행 플랫폼**으로 보는 것입니다. MES는 일반적으로 생산지시 실행, 자원 배정, 실적 수집, 품질, 자재, 설비, genealogy/traceability, KPI 분석을 통합하며, SAP MES도 주문·LOT·시리얼 단위 생산, 생산이벤트 기반 라우팅 변경, traceability, 비정상 발생 시 non-conformance 프로세스 연계를 핵심 기능으로 제시합니다.[^1][^2][^3]

## 1) MES의 본질

MES는 ERP와 설비/작업자 사이의 중간 실행 계층입니다. ERP가 “무엇을 언제 얼마나 만들어야 하는가”를 정하면, MES는 “어떤 설비와 작업자가 어떤 순서로 어떻게 만들고, 실적과 품질을 어떻게 회수할 것인가”를 관리합니다.[^4][^2][^1]
이 구조는 공장 전체 가시성과 추적성을 높이기 위해 설계되며, 다공장/다라인 환경에서는 멀티사이트 운영과 표준 배포가 중요합니다.[^5][^6]
실무적으로 MES는 현장 데이터의 단일 기준점이 되어야 하고, 생산현황, 품질, 설비, 자재, 작업자 정보를 하나의 이벤트 흐름으로 묶어야 합니다.[^7][^4]

## 2) MES 핵심 기능

MES의 핵심 기능은 다음 8개로 정리할 수 있습니다.[^2][^8][^1]

- 생산지시/오더 실행 관리.
- 작업지시 분해와 디스패칭.
- 실적 수집(양품, 불량, 재작업, 시간).
- 설비 상태, 다운타임, 알람 관리.
- 품질검사, 부적합, 재작업, CAPA 연계.
- 자재투입, LOT/Serial, WIP 추적.
- Genealogy/Traceability 관리.
- OEE, throughput, WIP, OTD, 불량률, 다운타임 KPI 분석.

여기에 인력 스킬, 교대, 전자서명, 배치/레시피, 공정조건, 협력사 품질, 출하 이력, 문서 배포까지 더하면 엔터프라이즈형 MES가 됩니다.[^9][^3][^4]

## 3) 업무 흐름

MES의 대표적인 업무 흐름은 **계획 수신 → 기준정보 검증 → 작업지시 생성 → 자원 배정 → 릴리즈 → 현장실행 → 실적회수 → 품질확인 → 완료/출하 → 재계획**입니다.[^10][^11][^12]
세부적으로는 ERP/MRP 오더가 들어오고, MES가 공정별 작업지시로 분해한 뒤 자재, 설비, 작업자, 검사조건을 붙여 릴리즈합니다.[^13][^14]
작업이 시작되면 시작/종료, 수량, 불량, 중단, 재작업, 검사결과가 이벤트로 기록되고, 이상이 생기면 Hold, 재작업, 폐기, 재계획으로 분기됩니다.[^15][^13]
현실적인 운영에서는 “정상 플로우”보다 “예외 플로우”가 더 중요하며, 자재부족, 설비고장, 작업자 미배정, 품질 Hold, 긴급오더 삽입을 모두 다뤄야 합니다.[^14][^10]

## 4) 기준정보 체계

MES 구현의 성공은 기준정보가 좌우합니다. 최소한 품목, BOM, Routing, 공정버전, 작업장, 설비, 작업자, 스킬, 검사기준, 생산캘린더, 교대조, 대체자원, 라우팅 조건이 필요합니다.[^8][^2][^14]
기준정보는 “마스터”로 고정하고, 실행데이터는 그 마스터를 참조하는 구조가 좋습니다.[^16][^5]
특히 MES에서는 공정버전, 설비대체, 자재대체, 검사기준 버전, 고객사별 사양 차이를 반영할 수 있어야 합니다.[^17][^5]
기준정보의 코드체계가 불안하면 나중에 추적성과 KPI 계산이 무너집니다.[^18][^19]

## 5) 데이터 모델

MES 데이터 모델은 보통 **Master Data, Planning Data, Execution Data, Quality Data, Equipment Data, Traceability Data**로 나눕니다.[^19][^20][^18]
핵심 엔티티는 `Item, BOM, Routing, WorkCenter, Machine, Operator, Skill, OperatorSkill, ProcessParam, InspectionPlan, ProductionPlan, WorkOrder, Operation, DispatchQueue, ProductionReport, MaterialIssue, LaborReport, TimeLog, InspectionResult, NCR, Rework, MachineStatus, DowntimeEvent, AlarmEvent, OEEFact, Lot, Genealogy, TraceLink`입니다.[^20][^21][^22][^18]
각 엔티티는 상태값, 타임스탬프, 사용자, 설비, LOT/Serial 참조, 변경이력, 승인흐름을 가져야 합니다.[^22][^20]
실무형 데이터 모델은 “한 번 입력하면 여러 화면에서 재사용”할 수 있도록 사실 테이블과 차원 테이블을 분리하는 것이 좋습니다.[^7][^19]

## 6) 상태 전이

MES는 상태전이형 시스템입니다. 작업지시와 공정, 설비, 다운타임, 품질 이벤트 모두 상태를 가져야 합니다.[^12][^10]
예를 들면 WorkOrder는 `Draft → Planned → Released → InProgress → PartialComplete → Completed → Closed`가 적합합니다.
Operation은 `Created → Assigned → Ready → Started → Paused → Finished → Closed`로 두는 것이 일반적입니다.
MachineStatus는 `Idle → Running → Stopped → Maintenance → Error`, DowntimeEvent는 `Open → Acknowledged → Resolved → Closed`처럼 설계하면 운영과 분석이 쉬워집니다.[^23][^24]

## 7) 실적 수집 모델

실적 수집은 MES의 중심입니다. 생산실적에는 작업지시, 공정, 설비, 작업자, LOT/Serial, 시작/종료, 양품, 불량, 재작업, 스크랩 사유가 반드시 들어가야 합니다.[^20][^22]
자재투입은 어떤 LOT가 어떤 공정에 어떤 수량으로 투입되었는지를 남겨야 하고, 이 데이터가 genealogy의 원천이 됩니다.[^21][^20]
검사결과는 검사기준, 측정값, 단위, 허용범위, 합/불, 검사자, 시각이 필요합니다.[^20]
실적은 “행위 로그”가 아니라 이후 OEE, 재고, 품질, 추적성, 납기 분석의 원천 데이터가 됩니다.[^24][^23]

## 8) 실시간 모니터링

실시간 모니터링은 설비 상태, 생산 진행, 다운타임, 품질, WIP, 알람을 즉시 보여주는 기능입니다.[^25][^26][^4]
현대 MES는 MQTT, WebSocket, publish-subscribe 구조를 많이 사용하고, 설비 데이터를 빠르게 전달해 대시보드를 갱신합니다.[^4][^5]
실시간 화면에는 OEE, 가동률, 목표 대비 실적, 현재 설비 상태, 최근 다운타임 사유, 품질 합격률, 교대별 진행률이 핵심입니다.[^27][^28][^25]
대시보드는 “예쁜 차트”보다 “즉시 조치 가능한 정보”를 보여줘야 합니다.[^25][^4]

## 9) OEE와 KPI

OEE는 가용성, 성능, 품질의 곱으로 계산합니다.[^23][^25]
가용성은 Planned Time 대비 Run Time, 성능은 실제 처리량 대비 이상 사이클, 품질은 양품 비율입니다.[^23]
MES에서는 OEE를 설비 단위, 라인 단위, 교대 단위, 품목 단위로 분해해서 봐야 병목이 보입니다.[^24][^23]
대표 KPI는 OEE, throughput, cycle time, downtime, scrap rate, WIP, OTD, first pass yield, changeover time입니다.[^29][^25]

## 10) BPMN 설계 포인트

MES BPMN은 “계획”과 “실행”을 분리하되, 릴리즈 이후에는 현장 제어를 MES가 책임지는 구조가 좋습니다.[^10][^14]
스윔레인은 ERP/APS, 생산관리, 창고, 품질, 설비, 작업자, MES 시스템으로 분리하는 것이 명확합니다.[^13][^10]
정상흐름보다 예외흐름을 더 상세히 그려야 합니다. 자재부족, 설비고장, 품질 Hold, 공정스킵, 재작업, 긴급오더, 재계획은 반드시 별도 게이트로 설계해야 합니다.[^14][^10]
이 구조가 있어야 작업지시, 실적수집, 재계획이 하나의 폐루프로 연결됩니다.[^12][^13]

## 11) 아키텍처와 기술

MES 아키텍처는 모듈러 + 이벤트 기반 + API 중심이 적합합니다.[^5][^7]
프론트는 React/Next.js 또는 Angular, 백엔드는 Spring Boot 또는 NestJS, DB는 PostgreSQL, 시계열은 InfluxDB, 브로커는 Kafka/RabbitMQ, 설비 연동은 OPC UA/MQTT 조합이 실무적입니다.[^6][^7][^5]
멀티사이트나 고가용성이 필요하면 컨테이너 기반 배포와 DevOps, 엣지 게이트웨이, 중앙 통합이 중요합니다.[^6][^5]
권한은 RBAC에 공장/라인/설비 범위 기반 ABAC를 더하는 것이 좋습니다.[^7][^5]

## 12) API 설계

MES 실시간 대시보드 API는 REST + WebSocket 조합이 가장 안정적입니다.[^30][^31]
REST는 요약/조회, WebSocket은 상태 변화 이벤트를 맡게 하면 화면이 단순해집니다.[^26][^30]
핵심 REST API는 `overview, line status, machine status, oee, downtime, production, wip, quality, alerts, trend`입니다.
핵심 WebSocket 이벤트는 `machine-status, production-report, downtime-event, alarm-event, quality-event, wip-update, oee-update, shift-close`입니다.[^31][^30]
모든 응답에는 `traceId, timestamp, siteId, lineId, machineId`를 포함하는 것이 좋습니다.[^30]

## 13) 대시보드 화면 설계

대시보드는 크게 **공장 요약, 라인 상세, 설비 상세, 다운타임 로그, 품질, 교대 비교**로 나뉩니다.[^28][^4][^25]
상단에는 OEE, 가용성, 성능, 품질, 목표 대비 실적 카드가 오고, 중간에는 생산진행과 설비상태, 하단에는 다운타임과 트렌드가 배치되는 구조가 읽기 좋습니다.[^27][^25]
라인 TV용 화면은 큰 글자, 강한 색상 대비, 최소 클릭 구조가 중요하고, 관리자용 화면은 필터와 드릴다운이 중요합니다.[^32][^4]
색상 규칙은 녹색/노란색/적색을 사용해 현재 상태를 즉시 판단할 수 있어야 합니다.[^32][^25]

## 14) 구현 사례

실제 사례를 보면 MES는 대개 ERP 연동, 실시간 데이터 수집, genealogy, OEE 대시보드, 모바일/터치 UI, 멀티사이트 배포를 중심으로 구현됩니다.[^1][^4][^6]
Primatronic 사례는 ERP와 MES 사이에 위치한 MES가 생산오더를 내려보내고, 실행 데이터를 다시 올리는 구조와 MQTT + WebSocket 기반 실시간 아키텍처를 보여줍니다.[^4]
Critical Manufacturing은 멀티사이트와 컨테이너 배포, 표준화 롤아웃, API 확장성을 강조합니다.[^5][^7]
AVEVA는 모델드리븐 MES와 Web API, Quickflow, 워크태스크 위젯으로 커스터마이징 가능한 개발 방식을 제공합니다.[^9][^30]

## 15) 바이브 코딩 개발 순서

바이브 코딩으로 MES를 만들 때는 화면부터 만들지 말고, 먼저 **기준정보 → 상태전이 → 이벤트 스키마 → API 계약 → 화면** 순으로 가야 합니다.[^9][^30]
첫 MVP는 기준정보, 작업지시, 실적수집, 설비상태, 다운타임, 품질, OEE 대시보드면 충분합니다.[^25][^4]
그 다음 자재투입, genealogy, 알람, 재작업, 교대집계, 멀티라인 비교, 모바일 승인, 전자서명으로 확장합니다.[^3][^1]
MES는 데이터가 쌓일수록 가치가 커지는 시스템이므로, 처음부터 이력과 추적성 설계를 탄탄히 해야 합니다.[^22][^20]

## 16) 실무적으로 꼭 잡아야 할 것

가장 중요한 것은 “현재 생산량”이 아니라 “왜 그 상태가 되었는가”를 추적할 수 있는 구조입니다.[^20][^23]
따라서 실시간 상태, 이벤트 로그, 공정 계보, 품질 결과, 설비 다운타임, 작업지시 이력, 기준정보 버전 관리가 모두 연결되어야 합니다.[^21][^22][^20]
이 연결이 되면 MES는 단순 모니터링을 넘어 재계획, 품질개선, 납기관리, 설비보전, 원가분석까지 확장됩니다.[^1][^4]
즉 MES의 핵심은 “보는 시스템”이 아니라 “움직이는 시스템”입니다.[^2][^7]

원하시면 다음 단계로 **MES 전체 통합 ERD, BPMN, API 명세, 화면 목록을 한 번에 묶은 실무 설계서** 형태로 정리해드리겠습니다.
<span style="display:none">[^33][^34][^35][^36]</span>

<div align="center">⁂</div>

[^1]: https://www.sap.com/products/scm/execution-mes/features.html

[^2]: https://www.gevernova.com/software/blog/manufacturing-execution-systems-mes-comprehensive-guide

[^3]: https://www.siemens.com/en-us/solutions/manufacturing-execution-system-mes/

[^4]: https://www.primatronic.eu/case-studies/mes-production-monitoring

[^5]: https://www.criticalmanufacturing.com/blog/mes-architecture-for-easy-multisite-deployments/

[^6]: https://www.hcltech.com/case-study/next-gen-manufacturing-mes-application-thrives-on-openshift

[^7]: https://developer.criticalmanufacturing.com/11.2/reference/api-host/Cmf.Foundation.html

[^8]: https://tractian.com/en/glossary/mes-manufacturing-execution-system

[^9]: https://docs.aveva.com/bundle/model-driven-mes-7.0/page/1562760.html

[^10]: https://www.munschek.com/en/blog/article/mes-implementation-developing-the-relevant-business-processes/

[^11]: https://www.linkedin.com/pulse/production-order-management-mes-kunal-wagh-5oyzf

[^12]: https://www.mesmatters.com/post/mes-basics-production-scheduling

[^13]: https://www.scribd.com/document/889227727/Manufacturing-Execution-System-MES-Process-Flow-v1-0

[^14]: https://trex.com.tr/en/mes-guide/work-order-management-in-mes-systems

[^15]: https://www.sydle.com/blog/mes-system-what-is-it-and-what-are-the-benefits-for-factories-670fce7ca0993746ae273d98

[^16]: https://pinpointinfo.com/blog/mes-architecture-101-the-backbone-of-modern-manufacturing

[^17]: https://abacusgroup.io/case-study/implementation-of-an-mes-system-for-production-automation/

[^18]: https://www.emerald.com/jmtm/article/16/8/909/231826/Data-model-design-for-manufacturing-execution

[^19]: https://www.sciencedirect.com/science/article/pii/S0166361520305340

[^20]: https://mits-smartfactory.com/features/traceability-genealogy

[^21]: https://www.ibaset.com/how-genealogy-and-serialization-is-eased-in-digital-manufacturing/

[^22]: https://docs.aveva.com/bundle/manufacturing-execution-system/page/194713.html

[^23]: https://10in6.com/solutions/manufacturing-execution-system/oee-tracking/

[^24]: https://www.symestic.com/en-us/blog/mes/mes-use-cases

[^25]: https://cast-hub.com/manufacturing-digital-signage/oee-production-boards/

[^26]: https://simplico.net/2026/03/09/building-a-real-time-oee-tracking-system-for-manufacturing-plants/

[^27]: https://dribbble.com/shots/26868350-Industrial-OEE-Production-Dashboard

[^28]: https://dribbble.com/shots/26631771-Cloud-MES-Dashboard-Real-Time-Production-Monitoring

[^29]: https://leandatapoint.com/blog/best-manufacturing-kpi-tracking-tools

[^30]: https://docs.aveva.com/bundle/mes-web-api-v3/page/topic1.html

[^31]: https://docs.recall.ai/docs/real-time-websocket-endpoints

[^32]: https://sajjadactive.framer.website/projects/mes-dashboard

[^33]: https://racemes.azurewebsites.net/documentation

[^34]: https://ingenios.io/case-studies/factory-digitalization

[^35]: https://www.messai.io/manual

[^36]: https://www.yuvalhalperin.com/apimanagementdashboard

