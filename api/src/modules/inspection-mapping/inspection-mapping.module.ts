import{Module}from'@nestjs/common'
import{InspectionMappingController}from'./inspection-mapping.controller'
import{InspectionMappingService}from'./inspection-mapping.service'
@Module({controllers:[InspectionMappingController],providers:[InspectionMappingService]})
export class InspectionMappingModule{}
