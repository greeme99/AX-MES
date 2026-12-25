import { Module } from '@nestjs/common'
import { CodeMasterController } from './code-master.controller'
import { CodeMasterService } from './code-master.service'
@Module({ controllers: [CodeMasterController], providers: [CodeMasterService] })
export class CodeMasterModule {}
