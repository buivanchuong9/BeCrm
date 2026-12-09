import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { StoreOrderRequest } from './pharmacy.dto';
import { StoreService } from './store.service';

@ApiTags('store')
@ApiBearerAuth()
@Portal('user')
@Controller({ path: 'store', version: '1' })
export class StoreController {
  constructor(private readonly store: StoreService) {}

  @Get('products')
  @ApiOperation({ summary: '[v2.9.11 NEW] Sản phẩm đang bán, không kèm số tồn kho' })
  products(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.store.products(principal);
  }

  @Post('orders')
  @RequireIdempotencyKey()
  // A basket is placed by hand; this only stops a script.
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.11 NEW] Bệnh nhân đặt mua, không cần lượt khám' })
  order(@CurrentUser() principal: AuthenticatedPrincipal, @Body() dto: StoreOrderRequest) {
    return this.store.order(principal, dto);
  }

  @Get('orders')
  @ApiOperation({ summary: '[v2.9.11 NEW] Đơn đặt online của chính mình, mới nhất trước' })
  orders(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.store.myOrders(principal);
  }
}
