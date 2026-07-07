import {
  Controller, Get, Post, Patch,
  Param, Body, Query, UseInterceptors, UploadedFile, BadRequestException,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { extname } from 'path'
import { ApiTags, ApiOperation } from '@nestjs/swagger'
import { DocumentService } from './document.service'
import { CreateDocumentDto, UpdateDocumentDto, QueryDocumentDto } from './document.dto'

// 업로드 저장소: api/uploads/documents/
const uploadStorage = diskStorage({
  destination: './uploads/documents',
  filename: (
    _req: any,
    file: { originalname: string },
    cb: (error: Error | null, filename: string) => void,
  ) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`
    cb(null, `${unique}${extname(file.originalname)}`)
  },
})

@ApiTags('documents')
@Controller('documents')
export class DocumentController {
  constructor(private readonly svc: DocumentService) {}

  @Get('summary')
  @ApiOperation({ summary: '문서 현황 요약' })
  summary() { return this.svc.summary() }

  @Get()
  @ApiOperation({ summary: '문서 목록' })
  findAll(@Query() q: QueryDocumentDto) { return this.svc.findAll(q) }

  @Get(':id')
  @ApiOperation({ summary: '문서 단건 조회' })
  findOne(@Param('id') id: string) { return this.svc.findOne(id) }

  @Post()
  @ApiOperation({ summary: '문서 등록' })
  create(@Body() dto: CreateDocumentDto) { return this.svc.create(dto) }

  @Post(':id/upload')
  @ApiOperation({ summary: '파일 첨부' })
  @UseInterceptors(FileInterceptor('file', { storage: uploadStorage }))
  upload(
    @Param('id') id: string,
    @UploadedFile() file: any,
  ) {
    if (!file) throw new BadRequestException('파일이 없습니다')
    return this.svc.attachFile(id, file)
  }

  @Patch(':id')
  @ApiOperation({ summary: '문서 수정' })
  update(@Param('id') id: string, @Body() dto: UpdateDocumentDto) {
    return this.svc.update(id, dto)
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: '문서 승인' })
  approve(
    @Param('id') id: string,
    @Body('approvedById') approvedById: string,
  ) { return this.svc.approve(id, approvedById) }

  @Patch(':id/obsolete')
  @ApiOperation({ summary: '문서 폐기 처리' })
  obsolete(@Param('id') id: string) { return this.svc.obsolete(id) }
}
