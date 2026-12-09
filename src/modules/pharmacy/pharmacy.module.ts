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
import { StoreController } from './store.controller';
import { StoreService } from './store.service';

@Module({
  imports: [ObjectStorageModule],
  controllers: [
    ProductsController,
    ProductImagesController,
    PharmacyController,
    ProductOrdersController,
    VisitProductOrdersController,
    StoreController,
  ],
  providers: [ProductsService, PharmacyService, ProductOrdersService, StoreService],
})
export class PharmacyModule {}
