// libraries
import { Body, Controller, Get, Headers, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { MfaFlowService } from './mfa-flow.service';

// decorator
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// guards
import { MfaEnabledGuard } from './mfa-enabled.guard';

// documentation
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';

// interface
import { MfaRecoveryCodesResponse, MfaSetupResponse, MfaStatusResponse } from './mfa.interface';

// dto
import { MfaCodeDto } from './dto/mfa.dto';
import { CredentialAuthDto } from '../../common/dto/global.dto';

// strategies
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// constant
import { THROTTLE } from '../../common/constants/global/throttle.constants';
import * as CONSTANTS_GLOBAL_HEADERS from '../../common/constants/global/headers.json';
import * as CONSTANTS_ENDPOINTS_MFA from './constants/mfa.endpoints.json';
import * as CONSTANTS_AUDIT_MFA from './constants/mfa.audit.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_MFA.CONTROLLER_PATH;

// None of these routes carries @AllowPendingPasswordChange: an account with a temporary password cannot enroll until it
// has chosen its own. The account always comes from the token. The whole controller answers 404 while MFA_ENABLED is off.
@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
@UseGuards(MfaEnabledGuard, AuthGuard('jwt'))
@ApiBearerAuth('access-token')
export class MfaController {
  constructor(private readonly mfaFlowService: MfaFlowService) {}

  @Get(CONSTANTS_ENDPOINTS_MFA.STATUS)
  @ApiSwaggerResponse(API_OPERATION.STATUS, API_ERRORS.STATUS)
  @ApiOkResponse({ type: MfaStatusResponse })
  status(@CurrentUser() user: AuthenticatedUser): Promise<MfaStatusResponse> {
    return this.mfaFlowService.status(user.id);
  }

  // Needs the current password (credential-auth header), not only the token. The answer carries the secret: it is not kept
  // by the idempotency store, a replay answers null.
  @Post(CONSTANTS_ENDPOINTS_MFA.SETUP)
  @Idempotent({ redact: ['secret', 'otpauthUri'] })
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({ action: CONSTANTS_AUDIT_MFA.MFA_SETUP, module: CONSTANTS_AUDIT_MFA.MODULE })
  @ApiSwaggerResponse(API_OPERATION.SETUP, API_ERRORS.SETUP)
  @ApiCreatedResponse({ type: MfaSetupResponse })
  setup(
    @CurrentUser() user: AuthenticatedUser,
    @Headers() credentialDto: CredentialAuthDto
  ): Promise<MfaSetupResponse> {
    return this.mfaFlowService.setup(
      user,
      credentialDto[CONSTANTS_GLOBAL_HEADERS.credentialAuth] as string | undefined
    );
  }

  @Post(CONSTANTS_ENDPOINTS_MFA.CONFIRM)
  @Idempotent({ redact: ['recoveryCodes'] })
  @Throttle(THROTTLE.AUTH)
  @Audit({ action: CONSTANTS_AUDIT_MFA.MFA_CONFIRM, module: CONSTANTS_AUDIT_MFA.MODULE })
  @ApiSwaggerResponse(API_OPERATION.CONFIRM, API_ERRORS.CONFIRM)
  @ApiCreatedResponse({ type: MfaRecoveryCodesResponse })
  confirm(@CurrentUser() user: AuthenticatedUser, @Body() mfaCodeDto: MfaCodeDto): Promise<MfaRecoveryCodesResponse> {
    return this.mfaFlowService.confirm(user.id, mfaCodeDto.code);
  }

  @Post(CONSTANTS_ENDPOINTS_MFA.DISABLE)
  @Idempotent()
  @Throttle(THROTTLE.AUTH)
  @Audit({ action: CONSTANTS_AUDIT_MFA.MFA_DISABLE, module: CONSTANTS_AUDIT_MFA.MODULE })
  @ApiSwaggerResponse(API_OPERATION.DISABLE, API_ERRORS.DISABLE)
  @ApiCreatedResponse({ type: Boolean })
  disable(
    @CurrentUser() user: AuthenticatedUser,
    @Body() mfaCodeDto: MfaCodeDto,
    @Headers() credentialDto: CredentialAuthDto
  ): Promise<boolean> {
    return this.mfaFlowService.disable(
      user,
      credentialDto[CONSTANTS_GLOBAL_HEADERS.credentialAuth] as string | undefined,
      mfaCodeDto.code
    );
  }

  @Post(CONSTANTS_ENDPOINTS_MFA.RECOVERY_CODES)
  @Idempotent({ redact: ['recoveryCodes'] })
  @Throttle(THROTTLE.AUTH)
  @Audit({ action: CONSTANTS_AUDIT_MFA.MFA_RECOVERY_REGENERATE, module: CONSTANTS_AUDIT_MFA.MODULE })
  @ApiSwaggerResponse(API_OPERATION.RECOVERY_CODES, API_ERRORS.RECOVERY_CODES)
  @ApiCreatedResponse({ type: MfaRecoveryCodesResponse })
  regenerateRecoveryCodes(
    @CurrentUser() user: AuthenticatedUser,
    @Body() mfaCodeDto: MfaCodeDto,
    @Headers() credentialDto: CredentialAuthDto
  ): Promise<MfaRecoveryCodesResponse> {
    return this.mfaFlowService.regenerateRecoveryCodes(
      user,
      credentialDto[CONSTANTS_GLOBAL_HEADERS.credentialAuth] as string | undefined,
      mfaCodeDto.code
    );
  }
}
