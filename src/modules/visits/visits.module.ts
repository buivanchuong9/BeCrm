import { Module } from '@nestjs/common';
import { ObjectStorageModule } from '../../core/storage/object-storage.module';
import { ClinicRoomsService } from './clinic-rooms.service';
import {
  ClinicRoomsController,
  RoomShiftsController,
  VisitScansController,
  VisitsController,
} from './visits.controller';
import { VisitsService } from './visits.service';

@Module({
  imports: [ObjectStorageModule],
  controllers: [VisitsController, VisitScansController, ClinicRoomsController, RoomShiftsController],
  providers: [VisitsService, ClinicRoomsService],
})
export class VisitsModule {}
