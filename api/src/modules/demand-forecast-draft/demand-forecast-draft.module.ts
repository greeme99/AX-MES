import {Module} from '@nestjs/common'
import {DemandForecastDraftController} from './demand-forecast-draft.controller'
import {DemandForecastDraftService} from './demand-forecast-draft.service'
@Module({controllers:[DemandForecastDraftController],providers:[DemandForecastDraftService]})
export class DemandForecastDraftModule{}
