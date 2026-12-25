import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateImprovementActivityDto, CreateImprovementCaseDto, CreateLineAuditObservationDraftDto, UpdateImprovementActivityDto, UpdateImprovementCaseDto, UpdateLineAuditObservationDraftDto } from './quality-improvement.dto'
type Actor = { id: string; name: string }
const dateValue = (v?: string | null) => v ? new Date(v) : null
const stateCase = ['OPEN','IN_PROGRESS','BLOCKED','TRACKING_COMPLETE','CANCELLED']
const stateActivity = ['OPEN','IN_PROGRESS','BLOCKED','DONE','CANCELLED']
@Injectable()
export class QualityImprovementService {
 constructor(private readonly prisma: PrismaService) {}
 async options() {
  const [workCenters, users, ncrs, documents] = await Promise.all([
   this.prisma.workCenter.findMany({ where:{isActive:true}, select:{id:true,code:true,name:true}, orderBy:{code:'asc'}, take:200 }),
   this.prisma.user.findMany({ where:{status:'ACTIVE'}, select:{id:true,username:true,name:true}, orderBy:{name:'asc'}, take:500 }),
   this.prisma.nonConformanceReport.findMany({ select:{id:true,ncrNumber:true,status:true,description:true}, orderBy:{createdAt:'desc'}, take:100 }),
   this.prisma.document.findMany({ select:{id:true,docNumber:true,title:true,status:true}, orderBy:{updatedAt:'desc'}, take:100 }),
  ]); return {workCenters,users,ncrs,documents}
 }
 async mine(ownerId:string) {
  if (!ownerId || ownerId === 'anonymous') throw new BadRequestException('인증 사용자 정보를 확인할 수 없습니다.')
  const [cases, activities] = await Promise.all([
   this.prisma.qualityImprovementCase.findMany({where:{ownerId},include:{workCenter:{select:{code:true,name:true}},sourceNcr:{select:{ncrNumber:true,status:true}},evidenceDocument:{select:{docNumber:true,title:true,status:true}}},orderBy:[{dueAt:'asc'},{updatedAt:'desc'}],take:500}),
   this.prisma.qualityImprovementActivity.findMany({where:{ownerId},include:{improvementCase:{select:{id:true,caseCode:true,title:true,status:true,ownerId:true}},evidenceDocument:{select:{docNumber:true,title:true,status:true}}},orderBy:[{dueAt:'asc'},{updatedAt:'desc'}],take:500}),
  ])
  return { cases, activities }
 }
 async summary() {
  const asOf = new Date()
  const [caseGroups, activityGroups, overdueCases, overdueActivities] = await Promise.all([
   this.prisma.qualityImprovementCase.groupBy({by:['status'],_count:{_all:true}}),
   this.prisma.qualityImprovementActivity.groupBy({by:['status'],_count:{_all:true}}),
   this.prisma.qualityImprovementCase.count({where:{dueAt:{lt:asOf},status:{notIn:['TRACKING_COMPLETE','CANCELLED']}}}),
   this.prisma.qualityImprovementActivity.count({where:{dueAt:{lt:asOf},status:{notIn:['DONE','CANCELLED']}}}),
  ])
  const toMap=(groups:{status:string;_count:{_all:number}}[])=>Object.fromEntries(groups.map(x=>[x.status,x._count._all]))
  return {asOf:asOf.toISOString(),scope:'INTERNAL_TRACKING_ONLY',cases:{total:caseGroups.reduce((n,x)=>n+x._count._all,0),byStatus:toMap(caseGroups),overdue:overdueCases},activities:{total:activityGroups.reduce((n,x)=>n+x._count._all,0),byStatus:toMap(activityGroups),overdue:overdueActivities}}
 }
 list(filter:{workCenterId?:string;status?:string}) {
  if (filter.status && !stateCase.includes(filter.status)) throw new BadRequestException('지원하지 않는 상태입니다.')
  return this.prisma.qualityImprovementCase.findMany({where:{...(filter.workCenterId?{workCenterId:filter.workCenterId}:{}),...(filter.status?{status:filter.status}:{})},include:{workCenter:{select:{code:true,name:true}},owner:{select:{username:true,name:true}},sourceNcr:{select:{ncrNumber:true,status:true}},evidenceDocument:{select:{docNumber:true,title:true,status:true}}},orderBy:[{updatedAt:'desc'},{caseCode:'asc'}],take:500})
 }
 async caseHistory(id:string) { if(!await this.prisma.qualityImprovementCase.findUnique({where:{id},select:{id:true}})) throw new NotFoundException('개선과제를 찾을 수 없습니다.'); return this.prisma.qualityImprovementHistory.findMany({where:{caseId:id},orderBy:{createdAt:'asc'}}) }
 async activities(id:string) { if(!await this.prisma.qualityImprovementCase.findUnique({where:{id},select:{id:true}})) throw new NotFoundException('개선과제를 찾을 수 없습니다.'); return this.prisma.qualityImprovementActivity.findMany({where:{caseId:id},include:{owner:{select:{username:true,name:true}},evidenceDocument:{select:{docNumber:true,title:true,status:true}}},orderBy:{createdAt:'asc'}}) }
 private async validateRefs(workCenterId:string,ownerId:string,evidenceDocumentId?:string|null,sourceNcrId?:string|null) {
  const [wc,user,doc,ncr]=await Promise.all([this.prisma.workCenter.findUnique({where:{id:workCenterId}}),this.prisma.user.findUnique({where:{id:ownerId}}),evidenceDocumentId?this.prisma.document.findUnique({where:{id:evidenceDocumentId}}):null,sourceNcrId?this.prisma.nonConformanceReport.findUnique({where:{id:sourceNcrId}}):null])
  if(!wc?.isActive) throw new BadRequestException('활성 작업장을 선택하세요.')
  if(!user||user.status!=='ACTIVE') throw new BadRequestException('활성 담당자를 선택하세요.')
  if(evidenceDocumentId&&!doc) throw new BadRequestException('근거 문서를 찾을 수 없습니다.')
  if(sourceNcrId&&!ncr) throw new BadRequestException('참조 NCR을 찾을 수 없습니다.')
 }
 private conflict(e:unknown):never { if((e as {code?:string})?.code==='P2002') throw new ConflictException('중복 코드입니다.'); throw e }
 async create(dto:CreateImprovementCaseDto,actor:Actor) {
  await this.validateRefs(dto.workCenterId,dto.ownerId,dto.evidenceDocumentId,dto.sourceNcrId)
  try{return await this.prisma.$transaction(async tx=>{const owner=await tx.user.findUniqueOrThrow({where:{id:dto.ownerId},select:{name:true}});const row=await tx.qualityImprovementCase.create({data:{caseCode:dto.caseCode.trim(),title:dto.title.trim(),description:dto.description?.trim()||null,workCenterId:dto.workCenterId,ownerId:dto.ownerId,ownerName:owner.name,dueAt:dateValue(dto.dueAt),sourceNcrId:dto.sourceNcrId||null,evidenceDocumentId:dto.evidenceDocumentId||null,createdById:actor.id,createdByName:actor.name,updatedById:actor.id,updatedByName:actor.name}});await tx.qualityImprovementHistory.create({data:{caseId:row.id,action:'CREATE_TRACKING',revision:row.revision,actorId:actor.id,actorName:actor.name,afterJson:row as unknown as Prisma.InputJsonValue}});return row})}catch(e){return this.conflict(e)}
 }
 async update(id:string,dto:UpdateImprovementCaseDto,actor:Actor) {
  if(!dto.title&&!dto.description&&dto.ownerId===undefined&&dto.dueAt===undefined&&dto.evidenceDocumentId===undefined&&dto.status===undefined) throw new BadRequestException('변경할 항목이 없습니다.')
  const before=await this.prisma.qualityImprovementCase.findUnique({where:{id}});if(!before)throw new NotFoundException('개선과제를 찾을 수 없습니다.')
  if(dto.status&&!stateCase.includes(dto.status))throw new BadRequestException('지원하지 않는 상태입니다.')
  if(dto.ownerId!==undefined)await this.validateRefs(before.workCenterId,dto.ownerId,dto.evidenceDocumentId===undefined?before.evidenceDocumentId:dto.evidenceDocumentId)
  if(dto.evidenceDocumentId&&!dto.ownerId)await this.validateRefs(before.workCenterId,before.ownerId,dto.evidenceDocumentId)
  return this.prisma.$transaction(async tx=>{let ownerName=before.ownerName;if(dto.ownerId){ownerName=(await tx.user.findUniqueOrThrow({where:{id:dto.ownerId},select:{name:true}})).name}
   const changed=await tx.qualityImprovementCase.updateMany({where:{id,revision:dto.revision},data:{...(dto.title!==undefined?{title:dto.title.trim()}:{}),...(dto.description!==undefined?{description:dto.description?.trim()||null}:{}),...(dto.ownerId?{ownerId:dto.ownerId,ownerName}:{}),...(dto.dueAt!==undefined?{dueAt:dateValue(dto.dueAt)}:{}),...(dto.evidenceDocumentId!==undefined?{evidenceDocumentId:dto.evidenceDocumentId||null}:{}),...(dto.status?{status:dto.status}:{}),revision:{increment:1},updatedById:actor.id,updatedByName:actor.name}})
   if(!changed.count)throw new ConflictException('다른 사용자가 먼저 수정했습니다. 새로고침 후 확인하세요.')
   const after=await tx.qualityImprovementCase.findUniqueOrThrow({where:{id}});await tx.qualityImprovementHistory.create({data:{caseId:id,action:'UPDATE_TRACKING',revision:after.revision,actorId:actor.id,actorName:actor.name,beforeJson:before as unknown as Prisma.InputJsonValue,afterJson:after as unknown as Prisma.InputJsonValue}});return after
  })
 }
 async addActivity(caseId:string,dto:CreateImprovementActivityDto,actor:Actor) {
  if(!await this.prisma.qualityImprovementCase.findUnique({where:{id:caseId},select:{id:true}}))throw new NotFoundException('개선과제를 찾을 수 없습니다.')
  await this.validateRefs((await this.prisma.qualityImprovementCase.findUniqueOrThrow({where:{id:caseId},select:{workCenterId:true}})).workCenterId,dto.ownerId,dto.evidenceDocumentId)
  try{return await this.prisma.$transaction(async tx=>{const owner=await tx.user.findUniqueOrThrow({where:{id:dto.ownerId},select:{name:true}});const row=await tx.qualityImprovementActivity.create({data:{caseId,activityCode:dto.activityCode.trim(),title:dto.title.trim(),description:dto.description?.trim()||null,ownerId:dto.ownerId,ownerName:owner.name,dueAt:dateValue(dto.dueAt),evidenceDocumentId:dto.evidenceDocumentId||null,createdById:actor.id,createdByName:actor.name,updatedById:actor.id,updatedByName:actor.name}});await tx.qualityImprovementHistory.create({data:{activityId:row.id,action:'CREATE_ACTIVITY',revision:row.revision,actorId:actor.id,actorName:actor.name,afterJson:row as unknown as Prisma.InputJsonValue}});return row})}catch(e){return this.conflict(e)}
 }
 async updateActivity(id:string,dto:UpdateImprovementActivityDto,actor:Actor) {
  const before=await this.prisma.qualityImprovementActivity.findUnique({where:{id}});if(!before)throw new NotFoundException('개선활동을 찾을 수 없습니다.')
  if(!dto.title&&dto.description===undefined&&dto.ownerId===undefined&&dto.dueAt===undefined&&dto.evidenceDocumentId===undefined&&dto.status===undefined)throw new BadRequestException('변경할 항목이 없습니다.')
  if(dto.ownerId!==undefined||dto.evidenceDocumentId) { const parent=await this.prisma.qualityImprovementCase.findUniqueOrThrow({where:{id:before.caseId},select:{workCenterId:true}});await this.validateRefs(parent.workCenterId,dto.ownerId||before.ownerId,dto.evidenceDocumentId===undefined?before.evidenceDocumentId:dto.evidenceDocumentId) }
  if(dto.status&&!stateActivity.includes(dto.status))throw new BadRequestException('지원하지 않는 상태입니다.')
  return this.prisma.$transaction(async tx=>{const ownerName=dto.ownerId?(await tx.user.findUniqueOrThrow({where:{id:dto.ownerId},select:{name:true}})).name:before.ownerName;const changed=await tx.qualityImprovementActivity.updateMany({where:{id,revision:dto.revision},data:{...(dto.title!==undefined?{title:dto.title.trim()}:{}),...(dto.description!==undefined?{description:dto.description?.trim()||null}:{}),...(dto.ownerId?{ownerId:dto.ownerId,ownerName}:{}),...(dto.dueAt!==undefined?{dueAt:dateValue(dto.dueAt)}:{}),...(dto.evidenceDocumentId!==undefined?{evidenceDocumentId:dto.evidenceDocumentId||null}:{}),...(dto.status?{status:dto.status}:{}),revision:{increment:1},updatedById:actor.id,updatedByName:actor.name}});if(!changed.count)throw new ConflictException('다른 사용자가 먼저 수정했습니다. 새로고침 후 확인하세요.');const after=await tx.qualityImprovementActivity.findUniqueOrThrow({where:{id}});await tx.qualityImprovementHistory.create({data:{activityId:id,action:'UPDATE_ACTIVITY',revision:after.revision,actorId:actor.id,actorName:actor.name,beforeJson:before as unknown as Prisma.InputJsonValue,afterJson:after as unknown as Prisma.InputJsonValue}});return after})
 }

 async lineAuditObservations(workCenterId?:string) {
  return this.prisma.lineAuditObservationDraft.findMany({where:workCenterId?{workCenterId}:{},include:{workCenter:{select:{code:true,name:true}},owner:{select:{username:true,name:true}},evidenceDocument:{select:{docNumber:true,title:true,status:true}}},orderBy:[{createdAt:'desc'},{observationCode:'asc'}],take:500})
 }
 async lineAuditObservationHistory(id:string) {
  if(!await this.prisma.lineAuditObservationDraft.findUnique({where:{id},select:{id:true}})) throw new NotFoundException('관찰 초안을 찾을 수 없습니다.')
  return this.prisma.lineAuditObservationHistory.findMany({where:{draftId:id},orderBy:{createdAt:'asc'}})
 }
 private async validateLineObservationRefs(workCenterId:string,ownerId:string,evidenceDocumentId?:string|null) {
  const [wc,owner,doc]=await Promise.all([this.prisma.workCenter.findUnique({where:{id:workCenterId}}),this.prisma.user.findUnique({where:{id:ownerId}}),evidenceDocumentId?this.prisma.document.findUnique({where:{id:evidenceDocumentId}}):null])
  if(!wc?.isActive) throw new BadRequestException('활성 작업장을 선택하세요.')
  if(!owner||owner.status!=='ACTIVE') throw new BadRequestException('활성 담당자를 선택하세요.')
  if(evidenceDocumentId&&!doc) throw new BadRequestException('근거 문서를 찾을 수 없습니다.')
 }
 async createLineAuditObservation(dto:CreateLineAuditObservationDraftDto,actor:Actor) {
  await this.validateLineObservationRefs(dto.workCenterId,dto.ownerId,dto.evidenceDocumentId)
  const creator=await this.prisma.user.findUnique({where:{id:actor.id},select:{id:true,name:true}})
  if(!creator) throw new BadRequestException('인증 사용자를 확인할 수 없습니다.')
  try { return await this.prisma.$transaction(async tx=>{
   const owner=await tx.user.findUniqueOrThrow({where:{id:dto.ownerId},select:{name:true}})
   const row=await tx.lineAuditObservationDraft.create({data:{observationCode:dto.observationCode.trim(),question:dto.question.trim(),observation:dto.observation.trim(),workCenterId:dto.workCenterId,ownerId:dto.ownerId,ownerName:owner.name,evidenceDocumentId:dto.evidenceDocumentId||null,createdById:creator.id,createdByName:creator.name,updatedById:creator.id,updatedByName:creator.name}})
   await tx.lineAuditObservationHistory.create({data:{draftId:row.id,action:'CREATE_DRAFT',revision:row.revision,actorId:creator.id,actorName:creator.name,afterJson:row as unknown as Prisma.InputJsonValue}})
   return row
  }) } catch(e) { return this.conflict(e) }
 }
 async updateLineAuditObservation(id:string,dto:UpdateLineAuditObservationDraftDto,actor:Actor) {
  if(dto.question===undefined&&dto.observation===undefined&&dto.ownerId===undefined&&dto.evidenceDocumentId===undefined) throw new BadRequestException('변경할 항목이 없습니다.')
  const before=await this.prisma.lineAuditObservationDraft.findUnique({where:{id}})
  if(!before) throw new NotFoundException('관찰 초안을 찾을 수 없습니다.')
  await this.validateLineObservationRefs(before.workCenterId,dto.ownerId||before.ownerId,dto.evidenceDocumentId===undefined?before.evidenceDocumentId:dto.evidenceDocumentId)
  return this.prisma.$transaction(async tx=>{
   const ownerName=dto.ownerId?(await tx.user.findUniqueOrThrow({where:{id:dto.ownerId},select:{name:true}})).name:before.ownerName
   const changed=await tx.lineAuditObservationDraft.updateMany({where:{id,revision:dto.revision,status:'DRAFT'},data:{...(dto.question!==undefined?{question:dto.question.trim()}:{}),...(dto.observation!==undefined?{observation:dto.observation.trim()}:{}),...(dto.ownerId?{ownerId:dto.ownerId,ownerName}:{}),...(dto.evidenceDocumentId!==undefined?{evidenceDocumentId:dto.evidenceDocumentId||null}:{}),revision:{increment:1},updatedById:actor.id,updatedByName:actor.name}})
   if(!changed.count) throw new ConflictException('초안이 변경되었거나 편집 가능한 초안이 아닙니다. 새로고침 후 확인하세요.')
   const after=await tx.lineAuditObservationDraft.findUniqueOrThrow({where:{id}})
   await tx.lineAuditObservationHistory.create({data:{draftId:id,action:'UPDATE_DRAFT',revision:after.revision,actorId:actor.id,actorName:actor.name,beforeJson:before as unknown as Prisma.InputJsonValue,afterJson:after as unknown as Prisma.InputJsonValue}})
   return after
  })
 }
}
