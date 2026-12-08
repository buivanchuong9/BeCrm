import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { Public } from '../../core/security/public.decorator';
import { PharmacyService } from './pharmacy.service';
import {
  CounterRequest,
  CreateOrderRequest,
  OrderActionRequest,
  PharmacyScanRequest,
  ProductRequest,
  SaleRequest,
  SuggestionsRequest,
  UpdateProductRequest,
} from './pharmacy.dto';
import { ProductOrdersService } from './product-orders.service';
import { MAX_PRODUCT_IMAGE_BYTES, ProductsService } from './products.service';

type Principal = AuthenticatedPrincipal;

@ApiTags('pharmacy')
@ApiBearerAuth()
@Portal('admin')
@Controller({ path: 'products', version: '1' })
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Mọi sản phẩm của phòng khám, kể cả ngừng bán' })
  list(@CurrentUser() principal: Principal) {
    return this.products.list(principal);
  }

  @Post()
  @RequireIdempotencyKey()
  @ApiOperation({ summary: 'Thêm sản phẩm' })
  create(@CurrentUser() principal: Principal, @Body() dto: ProductRequest) {
    return this.products.create(principal, dto);
  }

  @Patch(':id')
  @RequireIdempotencyKey()
  @ApiOperation({ summary: 'Sửa sản phẩm hoặc ngừng bán' })
  update(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductRequest,
  ) {
    return this.products.update(principal, id, dto);
  }

  // No Idempotency-Key requirement: sending the same picture again only replaces it.
  @Post(':id/image')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tải ảnh sản phẩm (jpg, png, webp), tối đa 5 MB' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fileSize: MAX_PRODUCT_IMAGE_BYTES, fields: 0, parts: 2 },
    }),
  )
  image(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    return this.products.setImage(principal, id, file);
  }
}

@ApiTags('pharmacy')
@Controller({ path: 'public/product-images', version: '1' })
export class ProductImagesController {
  constructor(private readonly products: ProductsService) {}

  /** An `img` tag sends no token. The names are random and a name never changes content. */
  @Public()
  // A product list loads many pictures at once.
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @Get(':fileName')
  @ApiOperation({ summary: 'Ảnh sản phẩm, không cần đăng nhập' })
  async read(@Param('fileName') fileName: string, @Res() res: Response) {
    const bytes = await this.products.readImage(fileName);
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Content-Length', String(bytes.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(bytes);
  }
}

@ApiTags('pharmacy')
@ApiBearerAuth()
@Portal('admin')
@Controller({ path: 'pharmacy', version: '1' })
export class PharmacyController {
  constructor(private readonly pharmacy: PharmacyService) {}

  @Get('counter')
  @ApiOperation({ summary: 'Nơi mua tại phòng khám' })
  counter(@CurrentUser() principal: Principal) {
    return this.pharmacy.counter(principal);
  }

  @Put('counter')
  @RequireIdempotencyKey()
  @ApiOperation({ summary: 'Khai nơi mua' })
  saveCounter(@CurrentUser() principal: Principal, @Body() dto: CounterRequest) {
    return this.pharmacy.saveCounter(principal, dto);
  }

  @Get('visits')
  @ApiOperation({ summary: 'Phiếu đã ký chờ gợi ý và các phiếu gần đây' })
  visits(@CurrentUser() principal: Principal) {
    return this.pharmacy.list(principal);
  }

  @Post('visit-scans')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Quét QR để mở phiếu phía nhà thuốc, không đổi dữ liệu' })
  scan(@CurrentUser() principal: Principal, @Body() dto: PharmacyScanRequest) {
    return this.pharmacy.scan(principal, dto.code);
  }

  @Put('visits/:appointmentId/suggestions')
  @RequireIdempotencyKey()
  @ApiOperation({ summary: 'Thay toàn bộ sản phẩm gợi ý của phiếu' })
  suggest(
    @CurrentUser() principal: Principal,
    @Param('appointmentId', ParseUUIDPipe) id: string,
    @Body() dto: SuggestionsRequest,
  ) {
    return this.pharmacy.suggest(principal, id, dto);
  }

  @Post('visits/:appointmentId/sales')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey()
  @ApiOperation({ summary: 'Ghi nhận bán tại quầy' })
  sell(
    @CurrentUser() principal: Principal,
    @Param('appointmentId', ParseUUIDPipe) id: string,
    @Body() dto: SaleRequest,
  ) {
    return this.pharmacy.sell(principal, id, dto);
  }
}

@ApiTags('pharmacy')
@ApiBearerAuth()
@Controller({ path: 'product-orders', version: '1' })
export class ProductOrdersController {
  constructor(private readonly orders: ProductOrdersService) {}

  @Get()
  @Portal('admin')
  @ApiOperation({ summary: 'Đơn đang mở và các đơn đã kết thúc gần đây' })
  list(@CurrentUser() principal: Principal) {
    return this.orders.list(principal);
  }

  @Post(':id/actions')
  @Portal('user', 'admin')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey()
  @ApiOperation({ summary: 'Xác nhận, chuẩn bị xong, giao hoặc hủy đơn' })
  act(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderActionRequest,
  ) {
    return this.orders.act(principal, id, dto);
  }
}

@ApiTags('pharmacy')
@ApiBearerAuth()
@Portal('user')
@Controller({ path: 'visits', version: '1' })
export class VisitProductOrdersController {
  constructor(private readonly orders: ProductOrdersService) {}

  @Post(':appointmentId/product-orders')
  @RequireIdempotencyKey()
  @ApiOperation({ summary: 'Bệnh nhân đặt mua sản phẩm được gợi ý' })
  order(
    @CurrentUser() principal: Principal,
    @Param('appointmentId', ParseUUIDPipe) id: string,
    @Body() dto: CreateOrderRequest,
  ) {
    return this.orders.order(principal, id, dto);
  }
}
