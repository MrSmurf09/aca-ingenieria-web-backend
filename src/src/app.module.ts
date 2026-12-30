// libraries
import { ClassSerializerInterceptor, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

// modules
import { DatabaseModule } from './infrastructure/database/database.module';
import { UserModule } from './repositories/user/user.module';
import { CommonModule } from './common/common.module';
import { CodeSmsModule } from './repositories/code-sms/code-sms.module';
import { AuthenticationModule } from './core/authentication/authentication.module';
import { CleanupModule } from './core/cleanup/cleanup.module';
import { IdempotencyKeyModule } from './repositories/idempotency-key/idempotency-key.module';
import { HealthModule } from './core/health/health.module';
import { LogModule } from './repositories/log/log.module';
import { LogsErrorModule } from './repositories/logs-error/logs-error.module';
import { ActionModule } from './repositories/action/action.module';
import { WorkspaceModule } from './repositories/workspace/workspace.module';
import { PermissionModule } from './repositories/permission/permission.module';
import { RoleModule } from './repositories/role/role.module';
import { UserPermissionOverrideModule } from './repositories/user-permission-override/user-permission-override.module';
import { PermissionsResolverModule } from './core/permissions-resolver/permissions-resolver.module';
import { PermissionsAdministrationModule } from './core/permissions-administration/permissions-administration.module';
import { MaintenanceModule } from './core/maintenance/maintenance.module';
import { UserAdministrationModule } from './core/user-administration/user-administration.module';
import { AccountActivationModule } from './core/account-activation/account-activation.module';
import { FileFlowModule } from './core/file/file-flow.module';
import { UserAvatarModule } from './core/user-avatar/user-avatar.module';
import { UserIdentityModule } from './repositories/user-identity/user-identity.module';
import { UserMfaModule } from './repositories/user-mfa/user-mfa.module';

import { ResidencyModule } from './core/residency/residency.module';

import { VisitControlModule } from './core/visit-control/visit-control.module';

import { BookingModule } from './core/booking/booking.module';

import { IssueTrackingModule } from './core/issue-tracking/issue-tracking.module';

import { DashboardModule } from './core/dashboard/dashboard.module';
import { LogViewerModule } from './core/log-viewer/log-viewer.module';

// config
import { throttlerOptions } from './common/config/throttler.config';

// services
import { JsonWebTokenService } from './common/service/json-web-token.service';
import { EnvironmentService } from './common/service/environment.service';
import { JwtStrategyService } from './common/strategies/jwt.strategy.service';

// guards
import { MaintenanceGuard } from './core/maintenance/maintenance.guard';

// interceptors
import { AuditInterceptor } from './common/interceptors/audit.interceptor';
import { PasswordChangeRequiredInterceptor } from './common/interceptors/password-change-required.interceptor';

// filters
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';

@Module({
  imports: [
    // Rate limiting (in memory: per container). See common/config/throttler.config.ts.
    ThrottlerModule.forRoot(throttlerOptions),
    // Cron jobs (core/cleanup).
    ScheduleModule.forRoot(),
    DatabaseModule,
    UserModule,
    CommonModule,
    ResidencyModule,
    VisitControlModule,
    BookingModule,
    IssueTrackingModule,
    DashboardModule,
    LogViewerModule,
    CodeSmsModule,
    AuthenticationModule,
    HealthModule,
    CleanupModule,
    IdempotencyKeyModule,
    LogModule,
    LogsErrorModule,
    ActionModule,
    WorkspaceModule,
    PermissionModule,
    RoleModule,
    UserPermissionOverrideModule,
    PermissionsResolverModule,
    PermissionsAdministrationModule,
    MaintenanceModule,
    FileFlowModule,
    UserAvatarModule,
    UserAdministrationModule,
    AccountActivationModule,
    UserIdentityModule,
    UserMfaModule,
  ],
  controllers: [],
  providers: [
    // Before the throttler: a closed API must not spend rate-limit counters.
    { provide: APP_GUARD, useClass: MaintenanceGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: PasswordChangeRequiredInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    // Strips every @Exclude()-marked entity property (e.g. UserEntity.password) from every JSON
    // response, globally — a handler returning the raw entity instead of a response DTO can no
    // longer leak it by accident.
    { provide: APP_INTERCEPTOR, useClass: ClassSerializerInterceptor },
    JsonWebTokenService,
    EnvironmentService,
    JwtStrategyService,
  ],
})
export class AppModule {}
