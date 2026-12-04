import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AdminMediaController } from './admin-media.controller';
import { LocalStorageService } from './local-storage.service';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { PublicMediaController } from './public-media.controller';
import { S3StorageService } from './s3-storage.service';
import { OBJECT_STORAGE } from './storage.types';

@Module({
  imports: [OrganizationsModule],
  controllers: [MediaController, AdminMediaController, PublicMediaController],
  providers: [
    LocalStorageService,
    S3StorageService,
    {
      provide: OBJECT_STORAGE,
      inject: [ConfigService, LocalStorageService, S3StorageService],
      useFactory: (
        config: ConfigService,
        local: LocalStorageService,
        s3: S3StorageService,
      ) => {
        const driver = (
          config.get<string>('STORAGE_DRIVER') ?? 'local'
        ).toLowerCase();
        if (driver === 's3') {
          if (!s3.isConfigured()) {
            throw new Error(
              'STORAGE_DRIVER=s3 requires S3_BUCKET + S3_ACCESS_KEY_ID + S3_SECRET_ACCESS_KEY (or AWS_* equivalents)',
            );
          }
          return s3;
        }
        return local;
      },
    },
    MediaService,
    TenantGuard,
  ],
  exports: [
    MediaService,
    OBJECT_STORAGE,
    LocalStorageService,
    S3StorageService,
  ],
})
export class StorageModule {}
