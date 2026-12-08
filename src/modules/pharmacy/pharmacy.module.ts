import { Module } from '@nestjs/common';
import { ObjectStorageModule } from '../../core/storage/object-storage.module';
import {
  PharmacyController,
  ProductImagesController,
  ProductOrdersController,
  ProductsController,
  VisitProductOrdersController,
} from './pharmacy.controller';
import { PharmacyService } from './pharmacy.service';
import { ProductOrdersService } from './product-orders.service';
import { ProductsService } from './products.service';

@Module({
  imports: [ObjectStorageModule],
  controllers: [
    ProductsController,
    ProductImagesController,
    PharmacyController,
    ProductOrdersController,
    VisitProductOrdersController,
  ],
  providers: [ProductsService, PharmacyService, ProductOrdersService],
})
export class PharmacyModule {}
